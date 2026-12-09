use serde::{Deserialize, Serialize};
use std::{collections::HashMap, process::Stdio, sync::Arc};
use tokio::{io::{AsyncBufReadExt, BufReader}, process::Command, sync::Mutex};
use uuid::Uuid;

#[derive(Default)]
pub struct ExportState {
    pub jobs: HashMap<String, ExportJobStatus>,
    pub pids: HashMap<String, u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportJobStatus {
    pub job_id: String,
    pub state: String,
    pub progress: u8,
    pub current_time_sec: f64,
    pub total_duration_sec: f64,
    pub output_path: Option<String>,
    pub output_url: Option<String>,
    pub error: Option<String>,
}

#[tauri::command]
pub async fn start_export_ffmpeg(
    state: State<'_, Arc<Mutex<ExportState>>>,
    ffmpeg_args: Vec<String>,
    output_path: String,
    total_duration_sec: f64,
) -> Result<ExportJobStatus, String> {
    if ffmpeg_args.is_empty() || output_path.trim().is_empty() {
        return Err("Invalid export configuration.".into());
    }
    let job_id = format!("exp_{}", Uuid::new_v4().simple());
    let initial = ExportJobStatus {
        job_id: job_id.clone(), state: "running".into(), progress: 0,
        current_time_sec: 0.0, total_duration_sec: total_duration_sec.max(0.5),
        output_path: Some(output_path.clone()), output_url: None, error: None,
    };
    let mut child = Command::new("ffmpeg").args(&ffmpeg_args)
        .stdout(Stdio::piped()).stderr(Stdio::null()).kill_on_drop(true).spawn()
        .map_err(|e| format!("Could not start FFmpeg. Install FFmpeg and add it to PATH: {e}"))?;
    let pid = child.id();
    let stdout = child.stdout.take().ok_or("Could not read FFmpeg progress")?;
    {
        let mut guard = state.lock().await;
        guard.jobs.insert(job_id.clone(), initial.clone());
        if let Some(p) = pid { guard.pids.insert(job_id.clone(), p); }
    }
    let state_arc = Arc::clone(&state.inner());
    let jid = job_id.clone();
    tokio::spawn(async move {
        let mut lines = BufReader::new(stdout).lines();
        while let Ok(Some(line)) = lines.next_line().await {
            if let Some(value) = line.strip_prefix("out_time_ms=") {
                if let Ok(micros) = value.parse::<f64>() {
                    let sec = micros / 1_000_000.0;
                    let mut guard = state_arc.lock().await;
                    if let Some(job) = guard.jobs.get_mut(&jid) {
                        job.current_time_sec = sec;
                        job.progress = ((sec / job.total_duration_sec * 100.0).round() as i32).clamp(0,99) as u8;
                    }
                }
            }
        }
        let status = child.wait().await;
        let mut guard = state_arc.lock().await;
        guard.pids.remove(&jid);
        if let Some(job) = guard.jobs.get_mut(&jid) {
            if job.state == "cancelled" { return; }
            match status {
                Ok(exit) if exit.success() => {
                    job.state = "completed".into(); job.progress = 100;
                    job.current_time_sec = job.total_duration_sec;
                    job.output_url = job.output_path.clone();
                }
                Ok(exit) => { job.state = "failed".into(); job.error = Some(format!("FFmpeg exited with status {exit}")); }
                Err(err) => { job.state = "failed".into(); job.error = Some(err.to_string()); }
            }
        }
    });
    Ok(initial)
}

#[tauri::command]
pub async fn get_export_status(state: State<'_, Arc<Mutex<ExportState>>>, job_id: String) -> Result<ExportJobStatus, String> {
    state.lock().await.jobs.get(&job_id).cloned().ok_or_else(|| "Export job not found".into())
}

#[tauri::command]
pub async fn cancel_export_ffmpeg(state: State<'_, Arc<Mutex<ExportState>>>, job_id: String) -> Result<(), String> {
    let mut guard = state.lock().await;
    if let Some(job) = guard.jobs.get_mut(&job_id) { job.state = "cancelled".into(); }
    if let Some(pid) = guard.pids.remove(&job_id) {
        #[cfg(unix)] { let _ = std::process::Command::new("kill").args(["-TERM", &pid.to_string()]).status(); }
        #[cfg(windows)] { let _ = std::process::Command::new("taskkill").args(["/PID", &pid.to_string(), "/F"]).status(); }
    }
    Ok(())
}
