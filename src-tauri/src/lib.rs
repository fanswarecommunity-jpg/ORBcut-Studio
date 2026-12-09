pub mod commands;
pub mod db;

use commands::export::ExportState;
use std::sync::Arc;
use tauri::Manager;
use tokio::sync::Mutex;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve Tauri app data dir");
            std::fs::create_dir_all(&app_data_dir)?;
            let db_path = app_data_dir.join("orbcut.db");
            db::sqlite::init_db(&db_path).map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
            let media_dir = app_data_dir.join("media");
            std::fs::create_dir_all(&media_dir)?;
            app.manage(commands::media::MediaLibraryState { media_dir });
            app.manage(db::sqlite::DbState { db_path });
            app.manage(Arc::new(Mutex::new(ExportState::default())));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::media::get_system_capabilities,
            commands::media::probe_media_native,
            commands::media::import_media_native,
            commands::media::import_media_from_path,
            commands::media::list_media_assets,
            commands::media::delete_media_asset,
            commands::project::save_project_sqlite,
            commands::project::load_project_sqlite,
            commands::project::list_projects_sqlite,
            commands::project::delete_project_sqlite,
            commands::export::start_export_ffmpeg,
            commands::export::get_export_status,
            commands::export::cancel_export_ffmpeg,
            commands::credentials::save_gemini_api_key,
            commands::credentials::has_gemini_api_key,
            commands::credentials::delete_gemini_api_key
        ])
        .run(tauri::generate_context!())
        .expect("error while running ORBCut Studio");
}
