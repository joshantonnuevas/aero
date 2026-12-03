//! Tauri commands exposed to the React frontend.

use crate::db::{self, HistoryEntry, Playlist, PlaylistEntry, Track};
use crate::library;
use crate::lyrics::{self, Lyrics};
use crate::spotify::{self, TokenSet};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;

pub struct AppState {
    pub db: Arc<Mutex<Connection>>,
    pub art_dir: PathBuf,
    pub covers_dir: PathBuf,
    pub data_dir: PathBuf,
}

impl AppState {
    fn conn(&self) -> Result<MutexGuard<'_, Connection>, String> {
        self.db.lock().map_err(|_| "Database is busy, please try again.".to_string())
    }
}

type Res<T> = Result<T, String>;

fn e<E: std::fmt::Display>(err: E) -> String {
    err.to_string()
}

/// Lets the asset protocol serve files from these directories (non-recursive).
pub fn allow_dirs<I: IntoIterator<Item = PathBuf>>(app: &AppHandle, dirs: I) {
    let scope = app.asset_protocol_scope();
    for d in dirs {
        let _ = scope.allow_directory(&d, false);
    }
}

pub fn allow_library_on_startup(app: &AppHandle, conn: &Connection) {
    let dirs: BTreeSet<PathBuf> = conn
        .prepare("SELECT path FROM tracks")
        .and_then(|mut s| {
            s.query_map([], |r| r.get::<_, String>(0))
                .map(|rows| rows.filter_map(Result::ok).filter_map(|p| Path::new(&p).parent().map(|x| x.to_path_buf())).collect())
        })
        .unwrap_or_default();
    allow_dirs(app, dirs);
}

// ---------------------------------------------------------------- app

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    version: String,
    data_dir: String,
    tauri_version: String,
    redirect_uri: String,
    supported_formats: Vec<String>,
    /// This PC's name, which is also how the Spotify desktop app names itself in Spotify Connect.
    computer_name: String,
}

#[tauri::command(async)]
pub fn app_info(app: AppHandle, state: State<AppState>) -> AppInfo {
    AppInfo {
        version: app.package_info().version.to_string(),
        data_dir: state.data_dir.to_string_lossy().into_owned(),
        tauri_version: tauri::VERSION.to_string(),
        redirect_uri: spotify::REDIRECT_URI.to_string(),
        supported_formats: library::SUPPORTED.iter().map(|s| s.to_string()).collect(),
        computer_name: std::env::var("COMPUTERNAME").or_else(|_| std::env::var("HOSTNAME")).unwrap_or_default(),
    }
}

// ---------------------------------------------------------------- library

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct ImportSummary {
    added: usize,
    updated: usize,
    failed: usize,
    removed: usize,
    errors: Vec<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Progress {
    done: usize,
    total: usize,
    current: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    path: String,
    added_at: i64,
    track_count: i64,
}

#[tauri::command(async)]
pub fn library_list(state: State<AppState>) -> Res<Vec<Track>> {
    db::list_tracks(&*state.conn()?).map_err(e)
}

fn import_paths(app: &AppHandle, db: &Arc<Mutex<Connection>>, art_dir: &Path, files: Vec<PathBuf>) -> ImportSummary {
    let mut summary = ImportSummary::default();
    let total = files.len();
    let mut batch = Vec::with_capacity(32);
    let flush = |batch: &mut Vec<db::NewTrack>, summary: &mut ImportSummary| {
        if batch.is_empty() {
            return;
        }
        if let Ok(mut conn) = db.lock() {
            if let Ok(tx) = conn.transaction() {
                for t in batch.iter() {
                    match db::upsert_track(&tx, t) {
                        Ok(true) => summary.added += 1,
                        Ok(false) => summary.updated += 1,
                        Err(err) => {
                            summary.failed += 1;
                            summary.errors.push(format!("{}: {err}", t.path));
                        }
                    }
                }
                let _ = tx.commit();
            }
        }
        batch.clear();
    };
    allow_dirs(app, files.iter().filter_map(|f| f.parent().map(|p| p.to_path_buf())).collect::<BTreeSet<_>>());
    for (i, f) in files.iter().enumerate() {
        match library::read_track(f, art_dir) {
            Ok(t) => batch.push(t),
            Err(err) => {
                summary.failed += 1;
                if summary.errors.len() < 50 {
                    summary.errors.push(format!("{}: {err}", f.display()));
                }
            }
        }
        if batch.len() >= 32 {
            flush(&mut batch, &mut summary);
        }
        if i % 5 == 0 || i + 1 == total {
            let _ = app.emit(
                "library://progress",
                Progress { done: i + 1, total, current: f.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default() },
            );
        }
    }
    flush(&mut batch, &mut summary);
    summary
}

#[tauri::command]
pub async fn library_import_files(app: AppHandle, state: State<'_, AppState>, paths: Vec<String>) -> Res<ImportSummary> {
    let db = state.db.clone();
    let art = state.art_dir.clone();
    let files: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).filter(|p| p.is_file() && library::is_supported(p)).collect();
    tauri::async_runtime::spawn_blocking(move || import_paths(&app, &db, &art, files))
        .await
        .map_err(e)
}

#[tauri::command]
pub async fn library_import_folder(app: AppHandle, state: State<'_, AppState>, path: String) -> Res<ImportSummary> {
    let dir = PathBuf::from(&path);
    if !dir.is_dir() {
        return Err(format!("{path} is not a folder."));
    }
    state
        .conn()?
        .execute(
            "INSERT OR IGNORE INTO library_folders (path, added_at) VALUES (?1, ?2)",
            params![path, db::now_ms()],
        )
        .map_err(e)?;
    let db = state.db.clone();
    let art = state.art_dir.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let files = library::discover(&dir);
        import_paths(&app, &db, &art, files)
    })
    .await
    .map_err(e)
}

/// Re-reads every watched folder, imports new files and drops tracks whose files are gone.
#[tauri::command]
pub async fn library_rescan(app: AppHandle, state: State<'_, AppState>) -> Res<ImportSummary> {
    let db = state.db.clone();
    let art = state.art_dir.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let (folders, paths): (Vec<String>, Vec<(i64, String)>) = {
            let conn = db.lock().map_err(e)?;
            let folders = conn
                .prepare("SELECT path FROM library_folders")
                .map_err(e)?
                .query_map([], |r| r.get(0))
                .map_err(e)?
                .filter_map(Result::ok)
                .collect();
            let paths = conn
                .prepare("SELECT id, path FROM tracks")
                .map_err(e)?
                .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
                .map_err(e)?
                .filter_map(Result::ok)
                .collect();
            (folders, paths)
        };
        let missing: Vec<i64> = paths.iter().filter(|(_, p)| !Path::new(p).exists()).map(|(id, _)| *id).collect();
        {
            let conn = db.lock().map_err(e)?;
            for id in &missing {
                let _ = conn.execute("DELETE FROM tracks WHERE id = ?1", [id]);
            }
        }
        let mut files = Vec::new();
        for f in folders {
            files.extend(library::discover(Path::new(&f)));
        }
        let mut s = import_paths(&app, &db, &art, files);
        s.removed = missing.len();
        Ok(s)
    })
    .await
    .map_err(e)?
}

#[tauri::command(async)]
pub fn library_folders(state: State<AppState>) -> Res<Vec<Folder>> {
    let conn = state.conn()?;
    let mut stmt = conn
        .prepare("SELECT path, added_at FROM library_folders ORDER BY path COLLATE NOCASE")
        .map_err(e)?;
    let folders: Vec<(String, i64)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
        .map_err(e)?
        .filter_map(Result::ok)
        .collect();
    let paths: Vec<String> = conn
        .prepare("SELECT path FROM tracks")
        .map_err(e)?
        .query_map([], |r| r.get(0))
        .map_err(e)?
        .filter_map(Result::ok)
        .collect();
    Ok(folders
        .into_iter()
        .map(|(path, added_at)| {
            let root = Path::new(&path);
            let track_count = paths.iter().filter(|p| Path::new(p).starts_with(root)).count() as i64;
            Folder { path, added_at, track_count }
        })
        .collect())
}

#[tauri::command(async)]
pub fn library_remove_folder(state: State<AppState>, path: String, remove_tracks: bool) -> Res<usize> {
    let conn = state.conn()?;
    conn.execute("DELETE FROM library_folders WHERE path = ?1", [&path]).map_err(e)?;
    if !remove_tracks {
        return Ok(0);
    }
    let root = PathBuf::from(&path);
    let ids: Vec<i64> = conn
        .prepare("SELECT id, path FROM tracks")
        .map_err(e)?
        .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))
        .map_err(e)?
        .filter_map(Result::ok)
        .filter(|(_, p)| Path::new(p).starts_with(&root))
        .map(|(id, _)| id)
        .collect();
    for id in &ids {
        conn.execute("DELETE FROM tracks WHERE id = ?1", [id]).map_err(e)?;
    }
    Ok(ids.len())
}

#[tauri::command(async)]
pub fn library_remove_tracks(state: State<AppState>, ids: Vec<i64>) -> Res<usize> {
    let conn = state.conn()?;
    let mut n = 0;
    for id in ids {
        n += conn.execute("DELETE FROM tracks WHERE id = ?1", [id]).map_err(e)?;
    }
    Ok(n)
}

#[tauri::command(async)]
pub fn library_set_liked(state: State<AppState>, id: i64, liked: bool) -> Res<Track> {
    let conn = state.conn()?;
    conn.execute(
        "UPDATE tracks SET liked = ?1, liked_at = CASE WHEN ?1 = 1 THEN ?2 ELSE NULL END WHERE id = ?3",
        params![liked as i64, db::now_ms(), id],
    )
    .map_err(e)?;
    db::get_track(&conn, id).map_err(e)?.ok_or_else(|| "Track not found".into())
}

// ---------------------------------------------------------------- playlists

#[tauri::command(async)]
pub fn playlists_list(state: State<AppState>) -> Res<Vec<Playlist>> {
    db::list_playlists(&*state.conn()?).map_err(e)
}

#[tauri::command(async)]
pub fn playlist_create(state: State<AppState>, name: String, description: Option<String>) -> Res<i64> {
    let conn = state.conn()?;
    let name = name.trim();
    let name = if name.is_empty() { "New Playlist" } else { name };
    let now = db::now_ms();
    conn.execute(
        "INSERT INTO playlists (name, description, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)",
        params![name, description.unwrap_or_default(), now],
    )
    .map_err(e)?;
    Ok(conn.last_insert_rowid())
}

#[tauri::command(async)]
pub fn playlist_update(state: State<AppState>, id: i64, name: String, description: String) -> Res<()> {
    let name = name.trim();
    if name.is_empty() {
        return Err("Playlist name can't be empty.".into());
    }
    state
        .conn()?
        .execute(
            "UPDATE playlists SET name = ?1, description = ?2, updated_at = ?3 WHERE id = ?4",
            params![name, description.trim(), db::now_ms(), id],
        )
        .map_err(e)?;
    Ok(())
}

#[tauri::command(async)]
pub fn playlist_delete(state: State<AppState>, id: i64) -> Res<()> {
    state.conn()?.execute("DELETE FROM playlists WHERE id = ?1", [id]).map_err(e)?;
    Ok(())
}

/// Copies a user-chosen image into AERØ's covers folder; `None` clears custom art.
#[tauri::command(async)]
pub fn playlist_set_artwork(state: State<AppState>, id: i64, source: Option<String>) -> Res<Option<String>> {
    let stored = match source {
        Some(src) => {
            let p = PathBuf::from(&src);
            let ext = p.extension().and_then(|x| x.to_str()).unwrap_or("").to_ascii_lowercase();
            if !["png", "jpg", "jpeg", "webp", "gif"].contains(&ext.as_str()) {
                return Err("Choose a PNG, JPG, WEBP or GIF image.".into());
            }
            let data = std::fs::read(&p).map_err(e)?;
            if data.len() > 15 * 1024 * 1024 {
                return Err("That image is larger than 15 MB.".into());
            }
            library::cache_image(&state.covers_dir, &data, if ext == "jpeg" { "jpg" } else { &ext })
        }
        None => None,
    };
    state
        .conn()?
        .execute(
            "UPDATE playlists SET artwork = ?1, updated_at = ?2 WHERE id = ?3",
            params![stored, db::now_ms(), id],
        )
        .map_err(e)?;
    Ok(stored)
}

#[tauri::command(async)]
pub fn playlist_entries(state: State<AppState>, id: i64) -> Res<Vec<PlaylistEntry>> {
    db::playlist_entries(&*state.conn()?, id).map_err(e)
}

#[tauri::command(async)]
pub fn playlist_add(state: State<AppState>, id: i64, track_ids: Vec<i64>) -> Res<usize> {
    db::add_to_playlist(&*state.conn()?, id, &track_ids).map_err(e)
}

#[tauri::command(async)]
pub fn playlist_remove(state: State<AppState>, id: i64, entry_ids: Vec<i64>) -> Res<()> {
    db::remove_entries(&*state.conn()?, id, &entry_ids).map_err(e)
}

#[tauri::command(async)]
pub fn playlist_reorder(state: State<AppState>, id: i64, entry_ids: Vec<i64>) -> Res<()> {
    let mut conn = state.conn()?;
    let tx = conn.transaction().map_err(e)?;
    db::reorder_entries(&tx, id, &entry_ids).map_err(e)?;
    tx.commit().map_err(e)
}

// ---------------------------------------------------------------- history

#[tauri::command(async)]
pub fn history_record(state: State<AppState>, entry: HistoryEntry) -> Res<()> {
    db::record_play(&*state.conn()?, &entry).map_err(e)
}

#[tauri::command(async)]
pub fn history_list(state: State<AppState>, limit: Option<i64>) -> Res<Vec<HistoryEntry>> {
    db::list_history(&*state.conn()?, limit.unwrap_or(200)).map_err(e)
}

#[tauri::command(async)]
pub fn history_clear(state: State<AppState>) -> Res<()> {
    state.conn()?.execute("DELETE FROM history", []).map_err(e)?;
    Ok(())
}

// ---------------------------------------------------------------- settings

#[tauri::command(async)]
pub fn settings_get_all(state: State<AppState>) -> Res<HashMap<String, serde_json::Value>> {
    let conn = state.conn()?;
    let mut stmt = conn.prepare("SELECT key, value FROM settings WHERE key NOT LIKE 'secret.%'").map_err(e)?;
    let rows = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
        .map_err(e)?;
    Ok(rows
        .filter_map(Result::ok)
        .filter_map(|(k, v)| serde_json::from_str(&v).ok().map(|v| (k, v)))
        .collect())
}

#[tauri::command(async)]
pub fn settings_set(state: State<AppState>, key: String, value: serde_json::Value) -> Res<()> {
    if key.starts_with("secret.") {
        return Err("Reserved key".into());
    }
    db::set_setting(&*state.conn()?, &key, &value.to_string()).map_err(e)
}

#[derive(Serialize, Deserialize)]
pub struct EqPreset {
    name: String,
    gains: Vec<f64>,
}

#[tauri::command(async)]
pub fn eq_presets_list(state: State<AppState>) -> Res<Vec<EqPreset>> {
    let conn = state.conn()?;
    let mut stmt = conn.prepare("SELECT name, gains FROM eq_presets ORDER BY name COLLATE NOCASE").map_err(e)?;
    let rows = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
        .map_err(e)?;
    Ok(rows
        .filter_map(Result::ok)
        .filter_map(|(name, g)| serde_json::from_str(&g).ok().map(|gains| EqPreset { name, gains }))
        .collect())
}

#[tauri::command(async)]
pub fn eq_preset_save(state: State<AppState>, name: String, gains: Vec<f64>) -> Res<()> {
    let name = name.trim();
    if name.is_empty() {
        return Err("Preset name can't be empty.".into());
    }
    state
        .conn()?
        .execute(
            "INSERT INTO eq_presets (name, gains) VALUES (?1, ?2) ON CONFLICT(name) DO UPDATE SET gains = excluded.gains",
            params![name, serde_json::to_string(&gains).map_err(e)?],
        )
        .map_err(e)?;
    Ok(())
}

#[tauri::command(async)]
pub fn eq_preset_delete(state: State<AppState>, name: String) -> Res<()> {
    state.conn()?.execute("DELETE FROM eq_presets WHERE name = ?1", [name]).map_err(e)?;
    Ok(())
}

// ---------------------------------------------------------------- search history

#[tauri::command(async)]
pub fn search_history_list(state: State<AppState>) -> Res<Vec<String>> {
    let conn = state.conn()?;
    let mut stmt = conn
        .prepare("SELECT query FROM search_history ORDER BY searched_at DESC LIMIT 20")
        .map_err(e)?;
    let rows = stmt.query_map([], |r| r.get(0)).map_err(e)?;
    Ok(rows.filter_map(Result::ok).collect())
}

#[tauri::command(async)]
pub fn search_history_add(state: State<AppState>, query: String) -> Res<()> {
    let q = query.trim();
    if q.len() < 2 {
        return Ok(());
    }
    let conn = state.conn()?;
    conn.execute(
        "INSERT INTO search_history (query, searched_at) VALUES (?1, ?2)
         ON CONFLICT(query) DO UPDATE SET searched_at = excluded.searched_at",
        params![q, db::now_ms()],
    )
    .map_err(e)?;
    conn.execute(
        "DELETE FROM search_history WHERE query NOT IN (SELECT query FROM search_history ORDER BY searched_at DESC LIMIT 50)",
        [],
    )
    .map_err(e)?;
    Ok(())
}

#[tauri::command(async)]
pub fn search_history_remove(state: State<AppState>, query: String) -> Res<()> {
    state.conn()?.execute("DELETE FROM search_history WHERE query = ?1", [query]).map_err(e)?;
    Ok(())
}

#[tauri::command(async)]
pub fn search_history_clear(state: State<AppState>) -> Res<()> {
    state.conn()?.execute("DELETE FROM search_history", []).map_err(e)?;
    Ok(())
}

// ---------------------------------------------------------------- spotify

const TOKENS_KEY: &str = "secret.spotify.tokens";
const CLIENT_KEY: &str = "secret.spotify.client_id";

fn save_tokens(state: &AppState, client_id: &str, t: &TokenSet) -> Res<()> {
    let conn = state.conn()?;
    db::set_setting(&conn, TOKENS_KEY, &serde_json::to_string(t).map_err(e)?).map_err(e)?;
    db::set_setting(&conn, CLIENT_KEY, client_id).map_err(e)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpotifySession {
    client_id: Option<String>,
    tokens: Option<TokenSet>,
}

#[tauri::command(async)]
pub fn spotify_session(state: State<AppState>) -> Res<SpotifySession> {
    let conn = state.conn()?;
    let client_id = db::get_setting(&conn, CLIENT_KEY).map_err(e)?;
    let tokens = db::get_setting(&conn, TOKENS_KEY)
        .map_err(e)?
        .and_then(|s| serde_json::from_str(&s).ok());
    Ok(SpotifySession { client_id, tokens })
}

#[tauri::command]
pub async fn spotify_login(app: AppHandle, state: State<'_, AppState>, client_id: String) -> Res<TokenSet> {
    let client_id = client_id.trim().to_string();
    if client_id.len() < 16 || !client_id.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err("That doesn't look like a Spotify Client ID (32 letters and numbers).".into());
    }
    let listener = spotify::bind_listener().await?;
    let (verifier, challenge) = spotify::pkce_pair();
    let (st, _) = spotify::pkce_pair();
    let url = spotify::authorize_url(&client_id, &challenge, &st);
    app.opener().open_url(url, None::<&str>).map_err(|err| format!("Couldn't open your browser: {err}"))?;
    let code = spotify::wait_with_timeout(listener, &st).await?;
    let tokens = spotify::exchange_code(&client_id, &code, &verifier).await?;
    save_tokens(&state, &client_id, &tokens)?;
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
    Ok(tokens)
}

#[tauri::command]
pub async fn spotify_refresh(state: State<'_, AppState>) -> Res<TokenSet> {
    let (client_id, old) = {
        let conn = state.conn()?;
        let cid = db::get_setting(&conn, CLIENT_KEY).map_err(e)?.ok_or("Spotify isn't connected.")?;
        let t: TokenSet = db::get_setting(&conn, TOKENS_KEY)
            .map_err(e)?
            .and_then(|s| serde_json::from_str(&s).ok())
            .ok_or("Spotify isn't connected.")?;
        (cid, t)
    };
    let tokens = spotify::refresh(&client_id, &old.refresh_token).await?;
    save_tokens(&state, &client_id, &tokens)?;
    Ok(tokens)
}

/// Starts (or focuses) the Spotify desktop app so it shows up as a Connect device on this PC.
#[tauri::command(async)]
pub fn spotify_open_desktop(app: AppHandle) -> Res<()> {
    app.opener()
        .open_url("spotify:", None::<&str>)
        .map_err(|_| "Couldn't start Spotify on this PC. Is the Spotify desktop app installed?".to_string())
}

#[tauri::command(async)]
pub fn spotify_logout(state: State<AppState>) -> Res<()> {
    let conn = state.conn()?;
    db::delete_setting(&conn, TOKENS_KEY).map_err(e)
}

// ---------------------------------------------------------------- lyrics

#[tauri::command]
pub async fn lyrics_fetch(title: String, artist: String, album: Option<String>, duration: Option<f64>) -> Res<Option<Lyrics>> {
    lyrics::fetch(&title, &artist, album.as_deref(), duration).await
}
