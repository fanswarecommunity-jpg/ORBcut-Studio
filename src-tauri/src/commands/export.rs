use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::process::Stdio;
use std::sync::Arc;
use tauri::State;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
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
    if ffmpeg_args.is_empty() || total_duration_sec <= 0.0 {
        return Err("Invalid export arguments or duration.".into());
    }
    let job_id = format!("exp_{}", Uuid::new_v4().simple());
    let initial = ExportJobStatus {
        job_id: job_id.clone(), state: "running".into(), progress: 0,
        current_time_sec: 0.0, total_duration_sec: total_duration_sec.max(0.5),
        output_path: Some(output_path), error: None,
    };
    let mut child = Command::new("ffmpeg")
        .args(&ffmpeg_args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to launch FFmpeg. Install FFmpeg and ensure it is on PATH: {e}"))?;
    let pid = child.id();
    {
        let mut guard = state.lock().await;
        guard.jobs.insert(job_id.clone(), initial.clone());
        if let Some(pid) = pid { guard.pids.insert(job_id.clone(), pid); }
    }

    let stderr = child.stderr.take();
    let stderr_task = tokio::spawn(async move {
        let mut output = Vec::new();
        if let Some(mut stream) = stderr {
            let _ = stream.read_to_end(&mut output).await;
        }
        String::from_utf8_lossy(&output).trim().to_string()
    });
    let state_arc = Arc::clone(&state);
    let jid = job_id.clone();
    let cleanup_output_path = initial.output_path.clone();
    tokio::spawn(async move {
        if let Some(stdout) = child.stdout.take() {
            let mut lines = BufReader::new(stdout).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let parsed = line.strip_prefix("out_time_ms=")
                    .or_else(|| line.strip_prefix("out_time_us="))
                    .and_then(|value| value.parse::<f64>().ok());
                if let Some(micros) = parsed {
                    let current = (micros / 1_000_000.0).max(0.0);
                    let mut guard = state_arc.lock().await;
                    if let Some(job) = guard.jobs.get_mut(&jid) {
                        if job.state == "cancelled" { break; }
                        job.current_time_sec = current.min(job.total_duration_sec);
                        job.progress = ((job.current_time_sec / job.total_duration_sec) * 100.0)
                            .round().clamp(0.0, 99.0) as u8;
                    }
                }
            }
        }
        let status = child.wait().await;
        let stderr_output = stderr_task.await.unwrap_or_default();
        let was_cancelled = {
            let mut guard = state_arc.lock().await;
            guard.pids.remove(&jid);
            if let Some(job) = guard.jobs.get_mut(&jid) {
                if job.state == "cancelled" {
                    true
                } else {
                    match status {
                        Ok(exit) if exit.success() => {
                            job.state = "completed".into();
                            job.progress = 100;
                            job.current_time_sec = job.total_duration_sec;
                        }
                        Ok(exit) => {
                            job.state = "failed".into();
                            job.error = Some(if stderr_output.is_empty() {
                                format!("FFmpeg exited with status {exit}. Check that the selected media is accessible and the requested codecs are installed.")
                            } else {
                                format!("FFmpeg exited with status {exit}: {}", stderr_output.chars().rev().take(2400).collect::<String>().chars().rev().collect::<String>())
                            });
                        }
                        Err(err) => { job.state = "failed".into(); job.error = Some(err.to_string()); }
                    }
                    false
                }
            } else {
                false
            }
        };
        if was_cancelled {
            if let Some(path) = cleanup_output_path {
                let _ = std::fs::remove_file(path);
            }
        }
    });
    Ok(initial)
}

#[tauri::command]
pub async fn get_export_status(
    state: State<'_, Arc<Mutex<ExportState>>>, job_id: String,
) -> Result<ExportJobStatus, String> {
    state.lock().await.jobs.get(&job_id).cloned()
        .ok_or_else(|| "Export job not found".to_string())
}

#[tauri::command]
pub async fn cancel_export_ffmpeg(
    state: State<'_, Arc<Mutex<ExportState>>>, job_id: String,
) -> Result<(), String> {
    let mut guard = state.lock().await;
    if let Some(job) = guard.jobs.get_mut(&job_id) {
        if job.state == "running" { job.state = "cancelled".into(); }
    }
    if let Some(pid) = guard.pids.remove(&job_id) {
        #[cfg(unix)]
        { let _ = std::process::Command::new("kill").args(["-TERM", &pid.to_string()]).status(); }
        #[cfg(windows)]
        { let _ = std::process::Command::new("taskkill").args(["/PID", &pid.to_string(), "/F"]).status(); }
    }
    Ok(())
}
