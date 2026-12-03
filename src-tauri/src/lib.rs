//! AERØ backend: library, database, Spotify auth and lyrics.

mod commands;
pub mod db;
pub mod library;
pub mod lyrics;
pub mod spotify;

use commands::AppState;
use std::sync::{Arc, Mutex};
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--autostart"]),
        ))
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let art_dir = data_dir.join("artwork");
            let covers_dir = data_dir.join("covers");
            std::fs::create_dir_all(&art_dir)?;
            std::fs::create_dir_all(&covers_dir)?;
            let conn = db::open(&data_dir.join("aero.db"))?;
            commands::allow_library_on_startup(app.handle(), &conn);
            let scope = app.asset_protocol_scope();
            let _ = scope.allow_directory(&art_dir, true);
            let _ = scope.allow_directory(&covers_dir, true);
            app.manage(AppState {
                db: Arc::new(Mutex::new(conn)),
                art_dir,
                covers_dir,
                data_dir,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_info,
            commands::library_list,
            commands::library_import_files,
            commands::library_import_folder,
            commands::library_rescan,
            commands::library_folders,
            commands::library_remove_folder,
            commands::library_remove_tracks,
            commands::library_set_liked,
            commands::playlists_list,
            commands::playlist_create,
            commands::playlist_update,
            commands::playlist_delete,
            commands::playlist_set_artwork,
            commands::playlist_entries,
            commands::playlist_add,
            commands::playlist_remove,
            commands::playlist_reorder,
            commands::history_record,
            commands::history_list,
            commands::history_clear,
            commands::settings_get_all,
            commands::settings_set,
            commands::eq_presets_list,
            commands::eq_preset_save,
            commands::eq_preset_delete,
            commands::search_history_list,
            commands::search_history_add,
            commands::search_history_remove,
            commands::search_history_clear,
            commands::spotify_session,
            commands::spotify_login,
            commands::spotify_refresh,
            commands::spotify_logout,
            commands::spotify_open_desktop,
            commands::lyrics_fetch,
        ])
        .run(tauri::generate_context!())
        .expect("error while running AERØ");
}
