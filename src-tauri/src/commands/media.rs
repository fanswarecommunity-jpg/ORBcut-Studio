use serde::Serialize;
use tokio::process::Command;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemCapabilities {
    pub runtime: String,
    pub ffmpeg_available: bool,
    pub ffmpeg_version: String,
    pub sqlite_ready: bool,
    pub gemini_configured: bool,
}

#[tauri::command]
pub async fn get_system_capabilities() -> Result<SystemCapabilities, String> {
    let ff = Command::new("ffmpeg").arg("-version").output().await;
    let (ffmpeg_available, ffmpeg_version) = match ff {
        Ok(out) if out.status.success() => {
            let line = String::from_utf8_lossy(&out.stdout)
                .lines()
                .next()
                .unwrap_or("ffmpeg ready")
                .to_string();
            (true, line)
        }
        _ => (false, "FFmpeg not found on PATH".to_string()),
    };

    let gemini_configured = super::credentials::has_gemini_api_key().unwrap_or(false);

    Ok(SystemCapabilities {
        runtime: "tauri-native".to_string(),
        ffmpeg_available,
        ffmpeg_version,
        sqlite_ready: true,
        gemini_configured,
    })
}

#[tauri::command]
pub async fn probe_media_native(file_path: String) -> Result<serde_json::Value, String> {
    let output = Command::new("ffprobe")
        .args([
            "-v",
            "quiet",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            &file_path,
        ])
        .output()
        .await
        .map_err(|e| format!("Failed to invoke ffprobe: {}", e))?;

    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).to_string());
    }

    serde_json::from_slice(&output.stdout).map_err(|e| e.to_string())
}
