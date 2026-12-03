//! Lyrics from LRCLIB (https://lrclib.net), a free, open lyrics database
//! that offers time-synced (LRC) and plain lyrics through a public API.

use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Lyrics {
    pub synced: Option<String>,
    pub plain: Option<String>,
    pub instrumental: bool,
    pub source: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LrcLibItem {
    #[serde(default)]
    instrumental: bool,
    plain_lyrics: Option<String>,
    synced_lyrics: Option<String>,
    duration: Option<f64>,
}

fn to_lyrics(i: LrcLibItem) -> Lyrics {
    Lyrics {
        synced: i.synced_lyrics.filter(|s| !s.trim().is_empty()),
        plain: i.plain_lyrics.filter(|s| !s.trim().is_empty()),
        instrumental: i.instrumental,
        source: "LRCLIB".into(),
    }
}

pub async fn fetch(title: &str, artist: &str, album: Option<&str>, duration: Option<f64>) -> Result<Option<Lyrics>, String> {
    let client = reqwest::Client::builder()
        .user_agent("AERO/1.0 (desktop music player)")
        .timeout(Duration::from_secs(12))
        .build()
        .map_err(|e| e.to_string())?;

    let mut get = url::Url::parse("https://lrclib.net/api/get").expect("static url");
    {
        let mut q = get.query_pairs_mut();
        q.append_pair("track_name", title).append_pair("artist_name", artist);
        if let Some(a) = album {
            q.append_pair("album_name", a);
        }
        if let Some(d) = duration {
            q.append_pair("duration", &format!("{}", d.round() as i64));
        }
    }
    if let Ok(resp) = client.get(get).send().await {
        if resp.status().is_success() {
            if let Ok(item) = resp.json::<LrcLibItem>().await {
                return Ok(Some(to_lyrics(item)));
            }
        }
    }

    // Fall back to a fuzzy search and pick the closest duration.
    let mut search = url::Url::parse("https://lrclib.net/api/search").expect("static url");
    search
        .query_pairs_mut()
        .append_pair("track_name", title)
        .append_pair("artist_name", artist);
    let resp = client.get(search).send().await.map_err(|e| format!("Lyrics service unreachable: {e}"))?;
    if !resp.status().is_success() {
        return Ok(None);
    }
    let mut items: Vec<LrcLibItem> = resp.json().await.map_err(|e| e.to_string())?;
    if let Some(d) = duration {
        items.sort_by(|a, b| {
            let da = (a.duration.unwrap_or(0.0) - d).abs();
            let db = (b.duration.unwrap_or(0.0) - d).abs();
            da.partial_cmp(&db).unwrap_or(std::cmp::Ordering::Equal)
        });
    }
    // Prefer an entry that has synced lyrics among the close matches.
    let best = items
        .iter()
        .take(3)
        .position(|i| i.synced_lyrics.is_some())
        .unwrap_or(0);
    Ok(if items.is_empty() { None } else { Some(to_lyrics(items.swap_remove(best))) })
}
