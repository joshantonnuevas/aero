//! SQLite storage: schema, migrations and row mapping.

use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use std::path::Path;

pub const SCHEMA_VERSION: i64 = 1;

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let conn = Connection::open(path)?;
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA synchronous = NORMAL;
         PRAGMA foreign_keys = ON;",
    )?;
    migrate(&conn)?;
    Ok(conn)
}

pub fn open_in_memory() -> rusqlite::Result<Connection> {
    let conn = Connection::open_in_memory()?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")?;
    migrate(&conn)?;
    Ok(conn)
}

fn migrate(conn: &Connection) -> rusqlite::Result<()> {
    let version: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    if version < 1 {
        conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS tracks (
                id           INTEGER PRIMARY KEY AUTOINCREMENT,
                path         TEXT NOT NULL UNIQUE,
                title        TEXT NOT NULL,
                artist       TEXT NOT NULL DEFAULT 'Unknown Artist',
                album        TEXT NOT NULL DEFAULT 'Unknown Album',
                album_artist TEXT,
                genre        TEXT,
                year         INTEGER,
                track_no     INTEGER,
                disc_no      INTEGER,
                duration     REAL NOT NULL DEFAULT 0,
                artwork      TEXT,
                format       TEXT NOT NULL,
                bitrate      INTEGER,
                sample_rate  INTEGER,
                file_size    INTEGER NOT NULL DEFAULT 0,
                liked        INTEGER NOT NULL DEFAULT 0,
                liked_at     INTEGER,
                play_count   INTEGER NOT NULL DEFAULT 0,
                last_played  INTEGER,
                added_at     INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
            CREATE INDEX IF NOT EXISTS idx_tracks_album  ON tracks(album);

            CREATE TABLE IF NOT EXISTS library_folders (
                path     TEXT PRIMARY KEY,
                added_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS playlists (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                name        TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                artwork     TEXT,
                created_at  INTEGER NOT NULL,
                updated_at  INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS playlist_tracks (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
                track_id    INTEGER NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
                position    INTEGER NOT NULL,
                added_at    INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_pt_playlist ON playlist_tracks(playlist_id, position);

            CREATE TABLE IF NOT EXISTS history (
                id        INTEGER PRIMARY KEY AUTOINCREMENT,
                source    TEXT NOT NULL,
                track_id  INTEGER,
                uri       TEXT,
                title     TEXT NOT NULL,
                artist    TEXT NOT NULL,
                album     TEXT,
                artwork   TEXT,
                duration  REAL,
                played_at INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_history_time ON history(played_at DESC);

            CREATE TABLE IF NOT EXISTS settings (
                key   TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS eq_presets (
                name  TEXT PRIMARY KEY,
                gains TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS search_history (
                query       TEXT PRIMARY KEY,
                searched_at INTEGER NOT NULL
            );
            "#,
        )?;
        conn.execute(&format!("PRAGMA user_version = {SCHEMA_VERSION}"), [])?;
    }
    Ok(())
}

pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

// ---------------------------------------------------------------- tracks

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Track {
    pub id: i64,
    pub path: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub album_artist: Option<String>,
    pub genre: Option<String>,
    pub year: Option<i64>,
    pub track_no: Option<i64>,
    pub disc_no: Option<i64>,
    pub duration: f64,
    pub artwork: Option<String>,
    pub format: String,
    pub bitrate: Option<i64>,
    pub sample_rate: Option<i64>,
    pub file_size: i64,
    pub liked: bool,
    pub liked_at: Option<i64>,
    pub play_count: i64,
    pub last_played: Option<i64>,
    pub added_at: i64,
}

pub const TRACK_COLS: &str = "id, path, title, artist, album, album_artist, genre, year, track_no, disc_no, duration, artwork, format, bitrate, sample_rate, file_size, liked, liked_at, play_count, last_played, added_at";

pub fn track_from_row(r: &Row) -> rusqlite::Result<Track> {
    Ok(Track {
        id: r.get(0)?,
        path: r.get(1)?,
        title: r.get(2)?,
        artist: r.get(3)?,
        album: r.get(4)?,
        album_artist: r.get(5)?,
        genre: r.get(6)?,
        year: r.get(7)?,
        track_no: r.get(8)?,
        disc_no: r.get(9)?,
        duration: r.get(10)?,
        artwork: r.get(11)?,
        format: r.get(12)?,
        bitrate: r.get(13)?,
        sample_rate: r.get(14)?,
        file_size: r.get(15)?,
        liked: r.get::<_, i64>(16)? != 0,
        liked_at: r.get(17)?,
        play_count: r.get(18)?,
        last_played: r.get(19)?,
        added_at: r.get(20)?,
    })
}

/// Metadata extracted from a file, ready to upsert.
#[derive(Debug, Clone, Default)]
pub struct NewTrack {
    pub path: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub album_artist: Option<String>,
    pub genre: Option<String>,
    pub year: Option<i64>,
    pub track_no: Option<i64>,
    pub disc_no: Option<i64>,
    pub duration: f64,
    pub artwork: Option<String>,
    pub format: String,
    pub bitrate: Option<i64>,
    pub sample_rate: Option<i64>,
    pub file_size: i64,
}

/// Inserts or refreshes a track's metadata. Returns true when the row is new.
pub fn upsert_track(conn: &Connection, t: &NewTrack) -> rusqlite::Result<bool> {
    let existing: Option<i64> = conn
        .query_row("SELECT id FROM tracks WHERE path = ?1", [&t.path], |r| r.get(0))
        .optional()?;
    conn.execute(
        "INSERT INTO tracks (path, title, artist, album, album_artist, genre, year, track_no, disc_no,
                             duration, artwork, format, bitrate, sample_rate, file_size, added_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
         ON CONFLICT(path) DO UPDATE SET
            title = excluded.title, artist = excluded.artist, album = excluded.album,
            album_artist = excluded.album_artist, genre = excluded.genre, year = excluded.year,
            track_no = excluded.track_no, disc_no = excluded.disc_no, duration = excluded.duration,
            artwork = excluded.artwork, format = excluded.format, bitrate = excluded.bitrate,
            sample_rate = excluded.sample_rate, file_size = excluded.file_size",
        params![
            t.path, t.title, t.artist, t.album, t.album_artist, t.genre, t.year, t.track_no,
            t.disc_no, t.duration, t.artwork, t.format, t.bitrate, t.sample_rate, t.file_size,
            now_ms()
        ],
    )?;
    Ok(existing.is_none())
}

pub fn list_tracks(conn: &Connection) -> rusqlite::Result<Vec<Track>> {
    let mut stmt = conn.prepare(&format!(
        "SELECT {TRACK_COLS} FROM tracks ORDER BY artist COLLATE NOCASE, album COLLATE NOCASE, disc_no, track_no, title COLLATE NOCASE"
    ))?;
    let rows = stmt.query_map([], track_from_row)?;
    rows.collect()
}

pub fn get_track(conn: &Connection, id: i64) -> rusqlite::Result<Option<Track>> {
    conn.query_row(
        &format!("SELECT {TRACK_COLS} FROM tracks WHERE id = ?1"),
        [id],
        track_from_row,
    )
    .optional()
}

// ---------------------------------------------------------------- playlists

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Playlist {
    pub id: i64,
    pub name: String,
    pub description: String,
    pub artwork: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
    pub track_count: i64,
    pub duration: f64,
    /// Up to four distinct album covers, for a mosaic when no custom artwork is set.
    pub mosaic: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaylistEntry {
    pub entry_id: i64,
    pub position: i64,
    pub added_at: i64,
    pub track: Track,
}

pub fn list_playlists(conn: &Connection) -> rusqlite::Result<Vec<Playlist>> {
    let mut stmt = conn.prepare(
        "SELECT p.id, p.name, p.description, p.artwork, p.created_at, p.updated_at,
                COUNT(pt.id), COALESCE(SUM(t.duration), 0)
         FROM playlists p
         LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
         LEFT JOIN tracks t ON t.id = pt.track_id
         GROUP BY p.id ORDER BY p.created_at ASC",
    )?;
    let mut list: Vec<Playlist> = stmt
        .query_map([], |r| {
            Ok(Playlist {
                id: r.get(0)?,
                name: r.get(1)?,
                description: r.get(2)?,
                artwork: r.get(3)?,
                created_at: r.get(4)?,
                updated_at: r.get(5)?,
                track_count: r.get(6)?,
                duration: r.get(7)?,
                mosaic: vec![],
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    let mut art = conn.prepare(
        "SELECT t.artwork FROM playlist_tracks pt JOIN tracks t ON t.id = pt.track_id
         WHERE pt.playlist_id = ?1 AND t.artwork IS NOT NULL
         GROUP BY t.artwork ORDER BY MIN(pt.position) LIMIT 4",
    )?;
    for p in list.iter_mut() {
        p.mosaic = art
            .query_map([p.id], |r| r.get::<_, String>(0))?
            .collect::<rusqlite::Result<_>>()?;
    }
    Ok(list)
}

pub fn playlist_entries(conn: &Connection, playlist_id: i64) -> rusqlite::Result<Vec<PlaylistEntry>> {
    let cols = TRACK_COLS
        .split(", ")
        .map(|c| format!("t.{c}"))
        .collect::<Vec<_>>()
        .join(", ");
    let mut stmt = conn.prepare(&format!(
        "SELECT {cols}, pt.id, pt.position, pt.added_at FROM playlist_tracks pt
         JOIN tracks t ON t.id = pt.track_id
         WHERE pt.playlist_id = ?1 ORDER BY pt.position ASC"
    ))?;
    let rows = stmt.query_map([playlist_id], |r| {
        Ok(PlaylistEntry {
            track: track_from_row(r)?,
            entry_id: r.get(21)?,
            position: r.get(22)?,
            added_at: r.get(23)?,
        })
    })?;
    rows.collect()
}

pub fn add_to_playlist(conn: &Connection, playlist_id: i64, track_ids: &[i64]) -> rusqlite::Result<usize> {
    let start: i64 = conn.query_row(
        "SELECT COALESCE(MAX(position) + 1, 0) FROM playlist_tracks WHERE playlist_id = ?1",
        [playlist_id],
        |r| r.get(0),
    )?;
    let now = now_ms();
    let mut stmt = conn.prepare(
        "INSERT INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?1, ?2, ?3, ?4)",
    )?;
    for (i, id) in track_ids.iter().enumerate() {
        stmt.execute(params![playlist_id, id, start + i as i64, now])?;
    }
    touch_playlist(conn, playlist_id)?;
    Ok(track_ids.len())
}

pub fn remove_entries(conn: &Connection, playlist_id: i64, entry_ids: &[i64]) -> rusqlite::Result<()> {
    let mut stmt = conn.prepare("DELETE FROM playlist_tracks WHERE playlist_id = ?1 AND id = ?2")?;
    for id in entry_ids {
        stmt.execute(params![playlist_id, id])?;
    }
    renumber(conn, playlist_id)?;
    touch_playlist(conn, playlist_id)
}

/// Applies a full ordering of entry ids. Unknown ids are ignored; missing ids keep their relative order at the end.
pub fn reorder_entries(conn: &Connection, playlist_id: i64, ordered: &[i64]) -> rusqlite::Result<()> {
    let mut stmt = conn.prepare("UPDATE playlist_tracks SET position = ?1 WHERE playlist_id = ?2 AND id = ?3")?;
    let offset = ordered.len() as i64;
    // Push everything after the ordered block first, then write the new positions.
    conn.execute(
        "UPDATE playlist_tracks SET position = position + ?1 + 1000000 WHERE playlist_id = ?2",
        params![offset, playlist_id],
    )?;
    for (i, id) in ordered.iter().enumerate() {
        stmt.execute(params![i as i64, playlist_id, id])?;
    }
    renumber(conn, playlist_id)?;
    touch_playlist(conn, playlist_id)
}

fn renumber(conn: &Connection, playlist_id: i64) -> rusqlite::Result<()> {
    let ids: Vec<i64> = conn
        .prepare("SELECT id FROM playlist_tracks WHERE playlist_id = ?1 ORDER BY position ASC, id ASC")?
        .query_map([playlist_id], |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    let mut stmt = conn.prepare("UPDATE playlist_tracks SET position = ?1 WHERE id = ?2")?;
    for (i, id) in ids.iter().enumerate() {
        stmt.execute(params![i as i64, id])?;
    }
    Ok(())
}

fn touch_playlist(conn: &Connection, playlist_id: i64) -> rusqlite::Result<()> {
    conn.execute("UPDATE playlists SET updated_at = ?1 WHERE id = ?2", params![now_ms(), playlist_id])?;
    Ok(())
}

// ---------------------------------------------------------------- history

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryEntry {
    #[serde(default)]
    pub id: i64,
    pub source: String,
    pub track_id: Option<i64>,
    pub uri: Option<String>,
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    pub artwork: Option<String>,
    pub duration: Option<f64>,
    #[serde(default)]
    pub played_at: i64,
}

pub fn record_play(conn: &Connection, e: &HistoryEntry) -> rusqlite::Result<()> {
    let now = now_ms();
    conn.execute(
        "INSERT INTO history (source, track_id, uri, title, artist, album, artwork, duration, played_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![e.source, e.track_id, e.uri, e.title, e.artist, e.album, e.artwork, e.duration, now],
    )?;
    if let Some(id) = e.track_id {
        conn.execute(
            "UPDATE tracks SET play_count = play_count + 1, last_played = ?1 WHERE id = ?2",
            params![now, id],
        )?;
    }
    // Keep history bounded.
    conn.execute(
        "DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY played_at DESC LIMIT 2000)",
        [],
    )?;
    Ok(())
}

pub fn list_history(conn: &Connection, limit: i64) -> rusqlite::Result<Vec<HistoryEntry>> {
    let mut stmt = conn.prepare(
        "SELECT id, source, track_id, uri, title, artist, album, artwork, duration, played_at
         FROM history ORDER BY played_at DESC LIMIT ?1",
    )?;
    let rows = stmt.query_map([limit], |r| {
        Ok(HistoryEntry {
            id: r.get(0)?,
            source: r.get(1)?,
            track_id: r.get(2)?,
            uri: r.get(3)?,
            title: r.get(4)?,
            artist: r.get(5)?,
            album: r.get(6)?,
            artwork: r.get(7)?,
            duration: r.get(8)?,
            played_at: r.get(9)?,
        })
    })?;
    rows.collect()
}

// ---------------------------------------------------------------- settings

pub fn get_setting(conn: &Connection, key: &str) -> rusqlite::Result<Option<String>> {
    conn.query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| r.get(0))
        .optional()
}

pub fn set_setting(conn: &Connection, key: &str, value: &str) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(())
}

pub fn delete_setting(conn: &Connection, key: &str) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM settings WHERE key = ?1", [key])?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn track(path: &str, title: &str) -> NewTrack {
        NewTrack {
            path: path.into(),
            title: title.into(),
            artist: "Artist".into(),
            album: "Album".into(),
            format: "mp3".into(),
            duration: 180.0,
            ..Default::default()
        }
    }

    #[test]
    fn upsert_is_idempotent() {
        let c = open_in_memory().unwrap();
        assert!(upsert_track(&c, &track("/a.mp3", "A")).unwrap());
        assert!(!upsert_track(&c, &track("/a.mp3", "A2")).unwrap());
        let all = list_tracks(&c).unwrap();
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].title, "A2");
    }

    #[test]
    fn playlist_add_remove_reorder() {
        let c = open_in_memory().unwrap();
        for (p, t) in [("/a.mp3", "A"), ("/b.mp3", "B"), ("/c.mp3", "C")] {
            upsert_track(&c, &track(p, t)).unwrap();
        }
        c.execute(
            "INSERT INTO playlists (name, created_at, updated_at) VALUES ('Mix', 0, 0)",
            [],
        )
        .unwrap();
        add_to_playlist(&c, 1, &[1, 2, 3]).unwrap();
        let e = playlist_entries(&c, 1).unwrap();
        let ids: Vec<i64> = e.iter().map(|x| x.entry_id).collect();
        reorder_entries(&c, 1, &[ids[2], ids[0], ids[1]]).unwrap();
        let titles: Vec<String> = playlist_entries(&c, 1).unwrap().into_iter().map(|x| x.track.title).collect();
        assert_eq!(titles, vec!["C", "A", "B"]);
        remove_entries(&c, 1, &[ids[0]]).unwrap();
        let after = playlist_entries(&c, 1).unwrap();
        assert_eq!(after.len(), 2);
        assert_eq!(after.iter().map(|x| x.position).collect::<Vec<_>>(), vec![0, 1]);
        let pls = list_playlists(&c).unwrap();
        assert_eq!(pls[0].track_count, 2);
    }

    #[test]
    fn deleting_track_cascades_to_playlists() {
        let c = open_in_memory().unwrap();
        upsert_track(&c, &track("/a.mp3", "A")).unwrap();
        c.execute("INSERT INTO playlists (name, created_at, updated_at) VALUES ('Mix', 0, 0)", []).unwrap();
        add_to_playlist(&c, 1, &[1]).unwrap();
        c.execute("DELETE FROM tracks WHERE id = 1", []).unwrap();
        assert!(playlist_entries(&c, 1).unwrap().is_empty());
    }

    #[test]
    fn history_updates_play_count() {
        let c = open_in_memory().unwrap();
        upsert_track(&c, &track("/a.mp3", "A")).unwrap();
        record_play(
            &c,
            &HistoryEntry {
                id: 0,
                source: "local".into(),
                track_id: Some(1),
                uri: None,
                title: "A".into(),
                artist: "Artist".into(),
                album: None,
                artwork: None,
                duration: None,
                played_at: 0,
            },
        )
        .unwrap();
        assert_eq!(get_track(&c, 1).unwrap().unwrap().play_count, 1);
        assert_eq!(list_history(&c, 10).unwrap().len(), 1);
    }
}
