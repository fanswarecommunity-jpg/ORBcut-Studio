use serde_json::{json, Value};
use std::path::PathBuf;
use tauri::State;
use tokio::process::Command;
use uuid::Uuid;

pub struct MediaLibraryState { pub media_dir: PathBuf }

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SystemCapabilities {
    pub runtime: String, pub ffmpeg_available: bool, pub ffmpeg_version: String,
    pub sqlite_ready: bool, pub gemini_configured: bool,
}

#[tauri::command]
pub async fn get_system_capabilities() -> Result<SystemCapabilities, String> {
    let ff = Command::new("ffmpeg").arg("-version").output().await;
    let (ffmpeg_available, ffmpeg_version) = match ff {
        Ok(out) if out.status.success() => (true, String::from_utf8_lossy(&out.stdout).lines().next().unwrap_or("ffmpeg ready").to_string()),
        _ => (false, "FFmpeg not found on PATH".to_string()),
    };
    let gemini_configured = super::credentials::has_gemini_api_key().unwrap_or(false);
    Ok(SystemCapabilities { runtime: "tauri-native".into(), ffmpeg_available, ffmpeg_version, sqlite_ready: true, gemini_configured })
}

fn parse_fps(value: &str) -> Option<f64> {
    let mut parts = value.split('/');
    let n = parts.next()?.parse::<f64>().ok()?;
    let d = parts.next().unwrap_or("1").parse::<f64>().ok()?;
    if d == 0.0 { None } else { Some(n / d) }
}

async fn probe_asset(path: &PathBuf, id: &str, name: &str) -> Result<Value, String> {
    let output = Command::new("ffprobe")
        .args(["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams"])
        .arg(path).output().await.map_err(|e| format!("FFprobe could not start: {e}"))?;
    if !output.status.success() { return Err(String::from_utf8_lossy(&output.stderr).to_string()); }
    let probe: Value = serde_json::from_slice(&output.stdout).map_err(|e| e.to_string())?;
    let streams = probe.get("streams").and_then(Value::as_array).cloned().unwrap_or_default();
    let video = streams.iter().find(|s| s["codec_type"] == "video");
    let audio = streams.iter().find(|s| s["codec_type"] == "audio");
    let duration = probe.pointer("/format/duration").and_then(Value::as_str).and_then(|s| s.parse::<f64>().ok()).unwrap_or(0.0);
    let ext = PathBuf::from(name).extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
    let is_image = ["png","jpg","jpeg","webp","gif","bmp","tiff"].contains(&ext.as_str());
    let kind = if is_image { "image" } else if video.is_some() { "video" }
        else if audio.is_some() { "audio" } else { return Err(format!("Unsupported media type: .{ext}")); };
    let metadata = std::fs::metadata(path).map_err(|e| e.to_string())?;
    Ok(json!({
        "id": id, "name": name, "type": kind, "filePath": path.to_string_lossy(),
        "streamUrl": "", "duration": if kind == "image" { 5.0 } else { duration },
        "width": video.and_then(|v| v["width"].as_u64()), "height": video.and_then(|v| v["height"].as_u64()),
        "fps": video.and_then(|v| v["r_frame_rate"].as_str()).and_then(parse_fps),
        "codec": video.and_then(|v| v["codec_name"].as_str()), "audioCodec": audio.and_then(|v| v["codec_name"].as_str()),
        "channels": audio.and_then(|v| v["channels"].as_u64()), "fileSize": metadata.len(),
        "isSample": false, "createdAt": chrono::Utc::now().to_rfc3339()
    }))
}

#[tauri::command]
pub async fn import_media_native(library: State<'_, MediaLibraryState>, file_name: String, bytes: Vec<u8>) -> Result<Value, String> {
    if bytes.is_empty() { return Err("The selected file is empty.".into()); }
    if bytes.len() > 2_000_000_000 { return Err("Files larger than 2 GB are not supported by this importer.".into()); }
    let safe_name = PathBuf::from(&file_name).file_name().and_then(|s| s.to_str()).filter(|s| !s.is_empty()).ok_or("Invalid file name")?.to_string();
    // Keep the PathBuf alive while `ext` borrows from it (fixes Rust E0716 on all platforms).
    let safe_path = PathBuf::from(&safe_name);
    let ext = safe_path.extension().and_then(|s| s.to_str()).unwrap_or("");
    if ext.is_empty() { return Err("The selected file has no extension.".into()); }
    let id = Uuid::new_v4().simple().to_string();
    let media_path = library.media_dir.join(format!("{id}.{ext}"));
    std::fs::write(&media_path, bytes).map_err(|e| format!("Could not copy media into the library: {e}"))?;
    let mut asset = match probe_asset(&media_path, &id, &safe_name).await {
        Ok(v) => v, Err(e) => { let _ = std::fs::remove_file(&media_path); return Err(e); }
    };
    asset["filePath"] = json!(media_path.to_string_lossy().to_string());
    let sidecar = library.media_dir.join(format!("{id}.json"));
    if let Err(e) = std::fs::write(&sidecar, serde_json::to_vec_pretty(&asset).map_err(|e| e.to_string())?) {
        let _ = std::fs::remove_file(&media_path); return Err(format!("Could not save media metadata: {e}"));
    }
    Ok(asset)
}

#[tauri::command]
pub async fn import_media_from_path(
    library: State<'_, MediaLibraryState>,
    file_path: String,
) -> Result<Value, String> {
    let source = PathBuf::from(&file_path);
    if !source.is_file() { return Err("The selected media file does not exist.".into()); }
    let safe_name = source.file_name().and_then(|s| s.to_str()).ok_or("Invalid file name")?.to_string();
    let ext = source.extension().and_then(|s| s.to_str()).ok_or("The selected file has no extension")?;
    let id = Uuid::new_v4().simple().to_string();
    let media_path = library.media_dir.join(format!("{id}.{ext}"));
    std::fs::copy(&source, &media_path).map_err(|e| format!("Could not copy media into the library: {e}"))?;
    let mut asset = match probe_asset(&media_path, &id, &safe_name).await {
        Ok(v) => v,
        Err(e) => { let _ = std::fs::remove_file(&media_path); return Err(e); }
    };
    asset["filePath"] = json!(media_path.to_string_lossy().to_string());
    let sidecar = library.media_dir.join(format!("{id}.json"));
    if let Err(e) = std::fs::write(&sidecar, serde_json::to_vec_pretty(&asset).map_err(|e| e.to_string())?) {
        let _ = std::fs::remove_file(&media_path);
        return Err(format!("Could not save media metadata: {e}"));
    }
    Ok(asset)
}

#[tauri::command]
pub async fn list_media_assets(library: State<'_, MediaLibraryState>) -> Result<Vec<Value>, String> {
    let mut assets = Vec::new();
    for entry in std::fs::read_dir(&library.media_dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        if entry.path().extension().and_then(|s| s.to_str()) != Some("json") { continue; }
        let raw = std::fs::read(entry.path()).map_err(|e| e.to_string())?;
        if let Ok(mut asset) = serde_json::from_slice::<Value>(&raw) {
            if asset["filePath"].as_str().map(|p| PathBuf::from(p).exists()).unwrap_or(false) {
                asset["streamUrl"] = json!(""); assets.push(asset);
            }
        }
    }
    assets.sort_by(|a,b| b["createdAt"].as_str().cmp(&a["createdAt"].as_str()));
    Ok(assets)
}

#[tauri::command]
pub fn delete_media_asset(library: State<'_, MediaLibraryState>, id: String) -> Result<(), String> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err("Invalid media id".into());
    }
    let sidecar = library.media_dir.join(format!("{id}.json"));
    if !sidecar.exists() { return Err("Media asset was not found".into()); }
    let asset: Value = serde_json::from_slice(&std::fs::read(&sidecar).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    if let Some(path) = asset["filePath"].as_str() {
        let library_root = library.media_dir.canonicalize().map_err(|e| e.to_string())?;
        if let Ok(media_file) = PathBuf::from(path).canonicalize() {
            if media_file.starts_with(&library_root) {
                let _ = std::fs::remove_file(media_file);
            }
        }
    }
    std::fs::remove_file(sidecar).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn probe_media_native(file_path: String) -> Result<Value, String> {
    let output = Command::new("ffprobe").args(["-v","quiet","-print_format","json","-show_format","-show_streams"])
        .arg(&file_path).output().await.map_err(|e| format!("Failed to invoke ffprobe: {e}"))?;
    if !output.status.success() { return Err(String::from_utf8_lossy(&output.stderr).to_string()); }
    serde_json::from_slice(&output.stdout).map_err(|e| e.to_string())
}
