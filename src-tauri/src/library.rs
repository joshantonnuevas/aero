//! Local music library: file discovery, tag reading and artwork caching.

use crate::db::NewTrack;
use lofty::file::TaggedFile;
use lofty::picture::{MimeType, PictureType};
use lofty::prelude::*;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

/// Extensions the Windows WebView (Chromium) can decode natively.
pub const SUPPORTED: &[&str] = &["mp3", "wav", "flac", "aac", "m4a", "ogg", "oga", "opus", "webm", "weba", "mp4"];

const FOLDER_ART: &[&str] = &["cover", "folder", "front", "album", "albumart", "artwork"];
const IMAGE_EXT: &[&str] = &["jpg", "jpeg", "png", "webp"];

pub fn is_supported(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| SUPPORTED.contains(&e.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

/// Recursively lists supported audio files under `dir`, skipping hidden folders.
pub fn discover(dir: &Path) -> Vec<PathBuf> {
    WalkDir::new(dir)
        .follow_links(false)
        .into_iter()
        .filter_entry(|e| {
            e.depth() == 0
                || !e.file_name().to_str().map(|s| s.starts_with('.')).unwrap_or(false)
        })
        .filter_map(Result::ok)
        .filter(|e| e.file_type().is_file() && is_supported(e.path()))
        .map(|e| e.into_path())
        .collect()
}

fn hash_bytes(data: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(data);
    let out = h.finalize();
    out.iter().take(12).map(|b| format!("{b:02x}")).collect()
}

/// Writes image bytes into the artwork cache (content-addressed) and returns the path.
pub fn cache_image(art_dir: &Path, data: &[u8], ext: &str) -> Option<String> {
    if data.len() < 64 {
        return None;
    }
    let name = format!("{}.{}", hash_bytes(data), ext);
    let path = art_dir.join(name);
    if !path.exists() {
        fs::write(&path, data).ok()?;
    }
    Some(path.to_string_lossy().into_owned())
}

fn ext_for_mime(m: Option<&MimeType>, data: &[u8]) -> &'static str {
    match m {
        Some(MimeType::Png) => "png",
        Some(MimeType::Gif) => "gif",
        Some(MimeType::Bmp) => "bmp",
        Some(MimeType::Jpeg) => "jpg",
        _ => {
            if data.starts_with(&[0x89, b'P', b'N', b'G']) {
                "png"
            } else if data.len() > 12 && &data[8..12] == b"WEBP" {
                "webp"
            } else {
                "jpg"
            }
        }
    }
}

fn folder_artwork(file: &Path, art_dir: &Path) -> Option<String> {
    let dir = file.parent()?;
    let entries = fs::read_dir(dir).ok()?;
    let mut candidates: Vec<PathBuf> = entries
        .filter_map(Result::ok)
        .map(|e| e.path())
        .filter(|p| {
            let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
            let ext = p.extension().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
            IMAGE_EXT.contains(&ext.as_str()) && FOLDER_ART.iter().any(|n| stem == *n || stem.starts_with(&format!("{n} ")))
        })
        .collect();
    candidates.sort();
    let p = candidates.first()?;
    let data = fs::read(p).ok()?;
    let ext = p.extension().and_then(|s| s.to_str()).unwrap_or("jpg").to_ascii_lowercase();
    cache_image(art_dir, &data, if ext == "jpeg" { "jpg" } else { &ext })
}

fn embedded_artwork(tagged: &TaggedFile, art_dir: &Path) -> Option<String> {
    let tag = tagged.primary_tag().or_else(|| tagged.first_tag())?;
    let pics = tag.pictures();
    let pic = pics
        .iter()
        .find(|p| p.pic_type() == PictureType::CoverFront)
        .or_else(|| pics.first())?;
    let data = pic.data();
    cache_image(art_dir, data, ext_for_mime(pic.mime_type(), data))
}

fn clean(s: Option<String>) -> Option<String> {
    s.map(|v| v.trim().trim_matches(char::from(0)).to_string())
        .filter(|v| !v.is_empty())
}

/// Splits "Artist - Title" style filenames when tags are missing.
fn guess_from_filename(path: &Path) -> (Option<String>, String) {
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("Untitled").to_string();
    // Strip a leading track number like "01 " or "01. " or "01 - ".
    let trimmed = stem
        .trim_start_matches(|c: char| c.is_ascii_digit())
        .trim_start_matches(['.', ' ', '-', '_'])
        .to_string();
    let base = if trimmed.is_empty() { stem.clone() } else { trimmed };
    if let Some((a, t)) = base.split_once(" - ") {
        (Some(a.trim().to_string()), t.trim().to_string())
    } else {
        (None, base)
    }
}

pub fn read_track(path: &Path, art_dir: &Path) -> Result<NewTrack, String> {
    let meta = fs::metadata(path).map_err(|e| e.to_string())?;
    let format = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let (guess_artist, guess_title) = guess_from_filename(path);
    let mut t = NewTrack {
        path: path.to_string_lossy().into_owned(),
        title: guess_title,
        artist: guess_artist.unwrap_or_else(|| "Unknown Artist".into()),
        album: path
            .parent()
            .and_then(|p| p.file_name())
            .and_then(|n| n.to_str())
            .map(|s| s.to_string())
            .unwrap_or_else(|| "Unknown Album".into()),
        format,
        file_size: meta.len() as i64,
        ..Default::default()
    };

    // Tag reading is best effort: an unreadable tag should never block playback.
    if let Ok(tagged) = lofty::read_from_path(path) {
        let props = tagged.properties();
        t.duration = props.duration().as_secs_f64();
        t.bitrate = props.audio_bitrate().map(|b| b as i64);
        t.sample_rate = props.sample_rate().map(|s| s as i64);
        if let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) {
            if let Some(v) = clean(tag.title().map(|s| s.to_string())) {
                t.title = v;
            }
            if let Some(v) = clean(tag.artist().map(|s| s.to_string())) {
                t.artist = v;
            }
            if let Some(v) = clean(tag.album().map(|s| s.to_string())) {
                t.album = v;
            }
            t.genre = clean(tag.genre().map(|s| s.to_string()));
            t.album_artist = clean(tag.get_string(ItemKey::AlbumArtist).map(|s| s.to_string()));
            t.track_no = tag.track().map(|n| n as i64);
            t.disc_no = tag.disk().map(|n| n as i64);
            t.year = tag.date().map(|d| d.year as i64);
        }
        t.artwork = embedded_artwork(&tagged, art_dir);
    }
    if t.artwork.is_none() {
        t.artwork = folder_artwork(path, art_dir);
    }
    Ok(t)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filename_guessing() {
        let (a, t) = guess_from_filename(Path::new("/m/03 - Daft Wave - Glass Sky.mp3"));
        assert_eq!(a.as_deref(), Some("Daft Wave"));
        assert_eq!(t, "Glass Sky");
        let (a, t) = guess_from_filename(Path::new("/m/Intro.flac"));
        assert!(a.is_none());
        assert_eq!(t, "Intro");
    }

    #[test]
    fn supported_extensions() {
        assert!(is_supported(Path::new("a.FLAC")));
        assert!(is_supported(Path::new("a.m4a")));
        assert!(!is_supported(Path::new("a.txt")));
    }

    #[test]
    fn reads_untagged_wav() {
        let dir = std::env::temp_dir().join(format!("aero-test-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let wav = dir.join("Test Artist - Test Song.wav");
        // 1 second of silence, 8 kHz mono 16-bit PCM.
        let samples = 8000u32;
        let mut b = Vec::new();
        b.extend_from_slice(b"RIFF");
        b.extend_from_slice(&(36 + samples * 2).to_le_bytes());
        b.extend_from_slice(b"WAVEfmt ");
        b.extend_from_slice(&16u32.to_le_bytes());
        b.extend_from_slice(&1u16.to_le_bytes());
        b.extend_from_slice(&1u16.to_le_bytes());
        b.extend_from_slice(&8000u32.to_le_bytes());
        b.extend_from_slice(&16000u32.to_le_bytes());
        b.extend_from_slice(&2u16.to_le_bytes());
        b.extend_from_slice(&16u16.to_le_bytes());
        b.extend_from_slice(b"data");
        b.extend_from_slice(&(samples * 2).to_le_bytes());
        b.resize(b.len() + (samples * 2) as usize, 0);
        fs::write(&wav, b).unwrap();
        let t = read_track(&wav, &dir).unwrap();
        assert_eq!(t.title, "Test Song");
        assert_eq!(t.artist, "Test Artist");
        assert!((t.duration - 1.0).abs() < 0.05, "duration {}", t.duration);
        assert_eq!(discover(&dir).len(), 1);
        fs::remove_dir_all(&dir).ok();
    }
}
