use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf};
use tauri::{AppHandle, Manager};
use tokio::process::Command;
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaAsset {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub media_type: String,
    pub file_path: String,
    pub stream_url: String,
    pub duration: f64,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub fps: Option<f64>,
    pub codec: Option<String>,
    pub audio_codec: Option<String>,
    pub channels: Option<u32>,
    pub file_size: Option<u64>,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemCapabilities {
    pub runtime: String,
    pub ffmpeg_available: bool,
    pub ffmpeg_version: String,
    pub sqlite_ready: bool,
    pub gemini_configured: bool,
}

fn media_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("media");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

async fn asset_from_path(path: PathBuf) -> Result<MediaAsset, String> {
    let metadata = fs::metadata(&path).map_err(|e| e.to_string())?;
    let output = Command::new("ffprobe")
        .args(["-v","quiet","-print_format","json","-show_format","-show_streams"])
        .arg(&path).output().await.map_err(|e| format!("ffprobe unavailable: {e}"))?;
    if !output.status.success() { return Err(String::from_utf8_lossy(&output.stderr).to_string()); }
    let probe: serde_json::Value = serde_json::from_slice(&output.stdout).map_err(|e| e.to_string())?;
    let streams = probe["streams"].as_array().cloned().unwrap_or_default();
    let video = streams.iter().find(|s| s["codec_type"] == "video");
    let audio = streams.iter().find(|s| s["codec_type"] == "audio");
    let ext = path.extension().and_then(|v| v.to_str()).unwrap_or("").to_lowercase();
    let media_type = if ["png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff"].contains(&ext.as_str()) {
        "image"
    } else if audio.is_some() && video.is_none() {
        "audio"
    } else if video.is_some() {
        "video"
    } else {
        return Err(format!("Unsupported media format: .{ext}"));
    };
    let duration = probe["format"]["duration"].as_str().and_then(|v| v.parse().ok()).unwrap_or(5.0);
    let codec = video.and_then(|v| v["codec_name"].as_str()).map(str::to_string);
    let audio_codec = audio.and_then(|v| v["codec_name"].as_str()).map(str::to_string);
    let fps = video.and_then(|v| v["r_frame_rate"].as_str()).and_then(|v| {
        let mut p=v.split('/'); let a:f64=p.next()?.parse().ok()?; let b:f64=p.next()?.parse().ok()?; if b == 0.0 {None} else {Some(a/b)}
    });
    Ok(MediaAsset {
        id: path.file_stem().and_then(|v| v.to_str()).unwrap_or("media").to_string(),
        name: path.file_name().and_then(|v| v.to_str()).unwrap_or("Media").to_string(),
        media_type: media_type.to_string(), file_path: path.to_string_lossy().to_string(),
        stream_url: path.to_string_lossy().to_string(), duration,
        width: video.and_then(|v| v["width"].as_u64()).map(|v| v as u32),
        height: video.and_then(|v| v["height"].as_u64()).map(|v| v as u32),
        fps, codec, audio_codec, channels: audio.and_then(|v| v["channels"].as_u64()).map(|v| v as u32),
        file_size: Some(metadata.len()), created_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub async fn import_media_files(app: AppHandle, paths: Vec<String>) -> Result<Vec<MediaAsset>, String> {
    let dir = media_dir(&app)?;
    let mut imported = Vec::new();
    for source in paths {
        let src = PathBuf::from(&source);
        if !src.is_file() { continue; }
        let ext = src.extension().and_then(|v| v.to_str()).unwrap_or("media");
        let target = dir.join(format!("{}.{}", Uuid::new_v4().simple(), ext));
        fs::copy(&src, &target).map_err(|e| format!("Could not import {}: {e}", src.display()))?;
        imported.push(asset_from_path(target).await?);
    }
    Ok(imported)
}

#[tauri::command]
pub async fn list_media_assets(app: AppHandle) -> Result<Vec<MediaAsset>, String> {
    let dir = media_dir(&app)?;
    let mut assets = Vec::new();
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();
        if path.is_file() {
            if let Ok(asset) = asset_from_path(path).await { assets.push(asset); }
        }
    }
    Ok(assets)
}

#[tauri::command]
pub fn delete_media_asset(app: AppHandle, id: String) -> Result<(), String> {
    let dir = media_dir(&app)?;
    let found = fs::read_dir(&dir).map_err(|e| e.to_string())?.filter_map(Result::ok)
        .find(|e| e.path().file_stem().and_then(|v| v.to_str()) == Some(id.as_str()));
    if let Some(entry) = found { fs::remove_file(entry.path()).map_err(|e| e.to_string())?; }
    Ok(())
}

#[tauri::command]
pub async fn get_system_capabilities() -> Result<SystemCapabilities, String> {
    let ff = Command::new("ffmpeg").arg("-version").output().await;
    let (ffmpeg_available, ffmpeg_version) = match ff {
        Ok(out) if out.status.success() => (true, String::from_utf8_lossy(&out.stdout).lines().next().unwrap_or("FFmpeg ready").to_string()),
        _ => (false, "FFmpeg not found on PATH".to_string()),
    };
    let gemini_configured = super::credentials::has_gemini_api_key().unwrap_or(false);
    Ok(SystemCapabilities { runtime:"tauri-native".into(), ffmpeg_available, ffmpeg_version, sqlite_ready:true, gemini_configured })
}

#[tauri::command]
pub async fn probe_media_native(file_path: String) -> Result<serde_json::Value, String> {
    let output = Command::new("ffprobe").args(["-v","quiet","-print_format","json","-show_format","-show_streams"]).arg(&file_path)
        .output().await.map_err(|e| format!("Failed to invoke ffprobe: {e}"))?;
    if !output.status.success() { return Err(String::from_utf8_lossy(&output.stderr).to_string()); }
    serde_json::from_slice(&output.stdout).map_err(|e| e.to_string())
}
