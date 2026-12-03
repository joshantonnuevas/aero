//! Spotify OAuth 2.0 Authorization Code flow with PKCE.
//!
//! A desktop app can't keep a client secret, so AERØ uses PKCE: it opens the
//! Spotify consent page in the default browser and catches the redirect on a
//! loopback listener (`http://127.0.0.1:43821/callback`). Tokens are exchanged
//! and refreshed here in Rust and stored in the local SQLite settings table.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use rand::RngExt;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

pub const REDIRECT_PORT: u16 = 43821;
pub const REDIRECT_URI: &str = "http://127.0.0.1:43821/callback";
pub const SCOPES: &str = "user-read-private user-library-read user-library-modify playlist-read-private playlist-read-collaborative user-read-playback-state user-modify-playback-state user-read-currently-playing user-read-recently-played user-top-read user-follow-read";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TokenSet {
    pub access_token: String,
    pub refresh_token: String,
    /// Unix epoch milliseconds.
    pub expires_at: i64,
    pub scope: String,
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: String,
    refresh_token: Option<String>,
    expires_in: i64,
    #[serde(default)]
    scope: String,
}

fn random_string(len: usize) -> String {
    const CHARS: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
    let mut rng = rand::rng();
    (0..len).map(|_| CHARS[rng.random_range(0..CHARS.len())] as char).collect()
}

pub fn pkce_pair() -> (String, String) {
    let verifier = random_string(96);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    (verifier, challenge)
}

pub fn authorize_url(client_id: &str, challenge: &str, state: &str) -> String {
    let mut u = url::Url::parse("https://accounts.spotify.com/authorize").expect("static url");
    u.query_pairs_mut()
        .append_pair("client_id", client_id)
        .append_pair("response_type", "code")
        .append_pair("redirect_uri", REDIRECT_URI)
        .append_pair("code_challenge_method", "S256")
        .append_pair("code_challenge", challenge)
        .append_pair("state", state)
        .append_pair("scope", SCOPES);
    u.into()
}

const PAGE: &str = r#"<!doctype html><html><head><meta charset="utf-8"><title>AERØ</title>
<style>body{margin:0;height:100vh;display:grid;place-items:center;font-family:'Trebuchet MS',Tahoma,sans-serif;
background:radial-gradient(circle at 30% 20%,#E6F7FC,#BDEBFA 50%,#82CDEB);color:#263D50}
.card{padding:32px 44px;border-radius:18px;border:1px solid #D0E8F2;background:linear-gradient(#fff,#E6F7FC);
box-shadow:0 20px 40px -18px rgba(38,61,80,.45),inset 0 1px 0 #fff;text-align:center}
h1{margin:0 0 6px;letter-spacing:.2em;color:#42A5D1}</style></head>
<body><div class="card"><h1>AERØ</h1><p>{{MSG}}</p><p style="opacity:.7">You can close this tab and return to AERØ.</p></div></body></html>"#;

/// Waits for the browser redirect and returns the `code` query parameter.
pub async fn wait_for_code(listener: TcpListener, expected_state: &str) -> Result<String, String> {
    loop {
        let (mut sock, _) = listener.accept().await.map_err(|e| e.to_string())?;
        let mut buf = vec![0u8; 8192];
        let mut read = 0usize;
        loop {
            let n = sock.read(&mut buf[read..]).await.map_err(|e| e.to_string())?;
            if n == 0 {
                break;
            }
            read += n;
            if buf[..read].windows(4).any(|w| w == b"\r\n\r\n") || read == buf.len() {
                break;
            }
        }
        let req = String::from_utf8_lossy(&buf[..read]);
        let target = req.lines().next().and_then(|l| l.split_whitespace().nth(1)).unwrap_or("/");
        if !target.starts_with("/callback") {
            let _ = sock
                .write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
                .await;
            continue;
        }
        let parsed = url::Url::parse(&format!("http://127.0.0.1{target}")).map_err(|e| e.to_string())?;
        let mut code = None;
        let mut state = None;
        let mut error = None;
        for (k, v) in parsed.query_pairs() {
            match k.as_ref() {
                "code" => code = Some(v.into_owned()),
                "state" => state = Some(v.into_owned()),
                "error" => error = Some(v.into_owned()),
                _ => {}
            }
        }
        let result = match (error, code, state) {
            (Some(e), _, _) => Err(format!("Spotify sign-in was cancelled ({e}).")),
            (None, Some(c), Some(s)) if s == expected_state => Ok(c),
            (None, Some(_), _) => Err("Spotify sign-in failed a security check (state mismatch).".into()),
            _ => Err("Spotify did not return an authorization code.".into()),
        };
        let msg = if result.is_ok() { "Spotify is connected." } else { "Sign-in didn't complete." };
        let body = PAGE.replace("{{MSG}}", msg);
        let resp = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            body.len(),
            body
        );
        let _ = sock.write_all(resp.as_bytes()).await;
        let _ = sock.shutdown().await;
        return result;
    }
}

pub async fn bind_listener() -> Result<TcpListener, String> {
    TcpListener::bind(("127.0.0.1", REDIRECT_PORT)).await.map_err(|e| {
        format!("Couldn't open the sign-in listener on port {REDIRECT_PORT} ({e}). Is another sign-in window still open?")
    })
}

pub async fn wait_with_timeout(listener: TcpListener, state: &str) -> Result<String, String> {
    tokio::time::timeout(Duration::from_secs(180), wait_for_code(listener, state))
        .await
        .map_err(|_| "Spotify sign-in timed out after 3 minutes.".to_string())?
}

fn client() -> reqwest::Client {
    reqwest::Client::builder()
        .user_agent("AERO/1.0")
        .timeout(Duration::from_secs(20))
        .build()
        .expect("reqwest client")
}

async fn token_request(form: &[(&str, &str)], old_refresh: Option<&str>) -> Result<TokenSet, String> {
    let resp = client()
        .post("https://accounts.spotify.com/api/token")
        .form(form)
        .send()
        .await
        .map_err(|e| format!("Network error talking to Spotify: {e}"))?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("Spotify token request failed ({status}): {text}"));
    }
    let t: TokenResponse = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    Ok(TokenSet {
        access_token: t.access_token,
        refresh_token: t
            .refresh_token
            .or_else(|| old_refresh.map(|s| s.to_string()))
            .unwrap_or_default(),
        expires_at: crate::db::now_ms() + (t.expires_in - 60).max(30) * 1000,
        scope: t.scope,
    })
}

pub async fn exchange_code(client_id: &str, code: &str, verifier: &str) -> Result<TokenSet, String> {
    token_request(
        &[
            ("grant_type", "authorization_code"),
            ("code", code),
            ("redirect_uri", REDIRECT_URI),
            ("client_id", client_id),
            ("code_verifier", verifier),
        ],
        None,
    )
    .await
}

pub async fn refresh(client_id: &str, refresh_token: &str) -> Result<TokenSet, String> {
    token_request(
        &[
            ("grant_type", "refresh_token"),
            ("refresh_token", refresh_token),
            ("client_id", client_id),
        ],
        Some(refresh_token),
    )
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pkce_challenge_matches_rfc7636_shape() {
        let (v, c) = pkce_pair();
        assert!(v.len() >= 43 && v.len() <= 128);
        assert_eq!(c.len(), 43);
        assert!(!c.contains('=') && !c.contains('+') && !c.contains('/'));
    }

    #[test]
    fn authorize_url_has_required_params() {
        let u = authorize_url("abc", "chal", "st");
        assert!(u.contains("code_challenge_method=S256"));
        assert!(u.contains("redirect_uri=http%3A%2F%2F127.0.0.1%3A43821%2Fcallback"));
    }

    #[tokio::test]
    async fn loopback_listener_extracts_code() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let server = tokio::spawn(async move { wait_for_code(listener, "xyz").await });
        let mut s = tokio::net::TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        s.write_all(b"GET /favicon.ico HTTP/1.1\r\n\r\n").await.unwrap();
        let mut s = tokio::net::TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        s.write_all(b"GET /callback?code=CODE123&state=xyz HTTP/1.1\r\nHost: x\r\n\r\n").await.unwrap();
        assert_eq!(server.await.unwrap().unwrap(), "CODE123");
    }
}
