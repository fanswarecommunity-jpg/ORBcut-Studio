use crate::db::sqlite::{self, DbState, ProjectSummary};
use chrono::Utc;
use serde_json::Value;
use tauri::State;

#[tauri::command]
pub fn save_project_sqlite(db: State<DbState>, project: Value) -> Result<Value, String> {
    let id = project
        .get("id")
        .and_then(|v| v.as_str())
        .ok_or("Missing project id")?;
    let name = project
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("Untitled");
    let created_at = project
        .get("createdAt")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let updated_at = Utc::now().to_rfc3339();
    let width = project
        .pointer("/settings/width")
        .and_then(|v| v.as_i64())
        .unwrap_or(1280);
    let height = project
        .pointer("/settings/height")
        .and_then(|v| v.as_i64())
        .unwrap_or(720);
    let clip_list = project.get("clips").and_then(|v| v.as_array());
    let clips = clip_list.map(|a| a.len() as i64).unwrap_or(0);
    let duration = clip_list
        .map(|items| items.iter().filter_map(|clip| {
            let start = clip.get("startTime")?.as_f64()?;
            let length = clip.get("duration")?.as_f64()?;
            Some((start + length).max(0.0))
        }).fold(0.0_f64, f64::max))
        .unwrap_or(0.0);

    let data_json = serde_json::to_string(&project).map_err(|e| e.to_string())?;
    sqlite::upsert_project(
        &db.db_path,
        id,
        name,
        created_at,
        &updated_at,
        width,
        height,
        duration,
        clips,
        &data_json,
    )?;

    Ok(serde_json::json!({ "updatedAt": updated_at }))
}

#[tauri::command]
pub fn load_project_sqlite(db: State<DbState>, id: String) -> Result<Value, String> {
    let raw = sqlite::load_project_json(&db.db_path, &id)?;
    serde_json::from_str(&raw).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_projects_sqlite(db: State<DbState>) -> Result<Vec<ProjectSummary>, String> {
    sqlite::list_projects(&db.db_path)
}

#[tauri::command]
pub fn delete_project_sqlite(db: State<DbState>, id: String) -> Result<(), String> {
    sqlite::delete_project(&db.db_path, &id)
}
