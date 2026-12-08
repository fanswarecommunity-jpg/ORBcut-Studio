use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tauri::State;
use tokio::process::Command;
use tokio::sync::Mutex;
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
    pub error: Option<String>,
}

#[tauri::command]
pub async fn start_export_ffmpeg(
    state: State<'_, Arc<Mutex<ExportState>>>,
    ffmpeg_args: Vec<String>,
    output_path: String,
    total_duration_sec: f64,
) -> Result<ExportJobStatus, String> {
    let job_id = format!("exp_{}", Uuid::new_v4().simple());
    let initial = ExportJobStatus {
        job_id: job_id.clone(),
        state: "running".to_string(),
        progress: 0,
        current_time_sec: 0.0,
        total_duration_sec: total_duration_sec.max(0.5),
        output_path: Some(output_path),
        error: None,
    };

    let mut child = Command::new("ffmpeg")
        .args(&ffmpeg_args)
        .spawn()
        .map_err(|e| format!("Failed to launch FFmpeg: {}", e))?;

    let pid = child.id();
    {
        let mut guard = state.lock().await;
        guard.jobs.insert(job_id.clone(), initial.clone());
        if let Some(p) = pid {
            guard.pids.insert(job_id.clone(), p);
        }
    }

    let state_arc = Arc::clone(&state);
    let jid = job_id.clone();
    tokio::spawn(async move {
        let status = child.wait().await;
        let mut guard = state_arc.lock().await;
        guard.pids.remove(&jid);
        if let Some(job) = guard.jobs.get_mut(&jid) {
            if job.state == "cancelled" {
                return;
            }
            match status {
                Ok(exit) if exit.success() => {
                    job.state = "completed".to_string();
                    job.progress = 100;
                }
                Ok(exit) => {
                    job.state = "failed".to_string();
                    job.error = Some(format!("FFmpeg exited with status {}", exit));
                }
                Err(err) => {
                    job.state = "failed".to_string();
                    job.error = Some(err.to_string());
                }
            }
        }
    });

    Ok(initial)
}

#[tauri::command]
pub async fn get_export_status(
    state: State<'_, Arc<Mutex<ExportState>>>,
    job_id: String,
) -> Result<ExportJobStatus, String> {
    let guard = state.lock().await;
    guard
        .jobs
        .get(&job_id)
        .cloned()
        .ok_or_else(|| "Export job not found".to_string())
}

#[tauri::command]
pub async fn cancel_export_ffmpeg(
    state: State<'_, Arc<Mutex<ExportState>>>,
    job_id: String,
) -> Result<(), String> {
    let mut guard = state.lock().await;
    if let Some(job) = guard.jobs.get_mut(&job_id) {
        job.state = "cancelled".to_string();
    }
    if let Some(pid) = guard.pids.remove(&job_id) {
        #[cfg(unix)]
        {
            let _ = std::process::Command::new("kill")
                .args(["-TERM", &pid.to_string()])
                .status();
        }
        #[cfg(windows)]
        {
            let _ = std::process::Command::new("taskkill")
                .args(["/PID", &pid.to_string(), "/F"])
                .status();
        }
    }
    Ok(())
}
