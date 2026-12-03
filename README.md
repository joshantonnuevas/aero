# AERØ — retro-futuristic desktop music player

AERØ is a Windows desktop music player with a glossy, early-2000s light-blue look. It plays your local music library offline and connects to Spotify through Spotify's official APIs.

Built with **Tauri 2** (Rust) · **React + TypeScript** · **Tailwind CSS** · **Framer Motion** · **SQLite**.

## Install on Windows (no coding needed)

1. Open the repository's **Releases** page (or the latest run under **Actions → Windows build → Artifacts**).
2. Download `AERO_1.0.0_x64-setup.exe` and run it. AERØ installs for your user account only, so it needs no admin rights.
3. The installer isn't code-signed, so Windows SmartScreen may show “Windows protected your PC”. Click **More info → Run anyway**.
4. Launch **AERO** from the Start menu.

WebView2 ships with Windows 10/11. If it's missing, the installer downloads it.

## Features

| Area | What works |
| --- | --- |
| Local library | Import files or whole folders (drag-and-drop too). Reads tags and embedded or folder artwork for MP3, FLAC, WAV, AAC/M4A, OGG, Opus and WebM. Browse by songs, albums, artists, genres and folders, rescan watched folders, and remove tracks. |
| Playback | Play/pause, previous/next, seek, volume and mute, shuffle, repeat all/one, a queue with drag-to-reorder, auto-advance, and crossfade (0–12 s). Playback keeps going while you navigate, and the last song, position and queue are restored at startup. |
| Audio | A 10-band equalizer with 10 presets plus your own saved ones, and a music-reactive visualizer (LED bars, mirror or oscilloscope). |
| Playlists | Create, rename, add a description and custom artwork, delete, add and remove songs, drag to reorder, play or shuffle. Everything is stored in SQLite. |
| Collections | Liked Songs, Recently Played (grouped by day), and smart mixes built from your library (On Repeat, Fresh Imports, Rediscover, Heart Mix, genre mixes). |
| Search | Searches your library and Spotify at once, with suggestions, search history, filters (songs, artists, albums, playlists, local only, Spotify only) and a clear button. |
| Spotify | PKCE sign-in, your profile, playlists, Liked Songs, top tracks and artists, search, albums and artists, liking songs, and playback through Spotify Connect. |
| Extras | Synced lyrics from LRCLIB (with a plain-text fallback), an always-on-top mini player, Windows media controls and media keys, desktop notifications, keyboard and global shortcuts, four themes, and an option to launch at Windows startup. |

### Keyboard shortcuts

`Space` play/pause · `Ctrl+←/→` previous/next · `←/→` seek 5 s · `↑/↓` volume · `M` mute · `S` shuffle · `R` repeat · `L` like · `Q` queue · `Y` lyrics · `Ctrl+F` search · `Ctrl+M` mini player · `Alt+←/→` back/forward · `?` help.
The global shortcuts work even when AERØ is in the background: `Ctrl+Alt+Space`, `Ctrl+Alt+←/→`, `Ctrl+Alt+↑/↓`. Hardware media keys also work.

## Spotify: setup and limits

1. Go to <https://developer.spotify.com/dashboard>, choose **Create app**, and tick **Web API**.
2. Add this **Redirect URI** exactly: `http://127.0.0.1:43821/callback`
3. Under **User Management**, add the Spotify account email of each person who will use the app.
4. Copy the **Client ID**, then in AERØ go to **Settings → Spotify** and press **Connect**. AERØ uses PKCE, so there is **no client secret**.

What Spotify allows (as of its February 2026 Web API changes):

- **Spotify never gives apps the raw audio.** AERØ doesn't scrape, download or get around DRM. Spotify's in-browser Web Playback SDK needs Widevine DRM, which the Windows WebView2 that Tauri uses doesn't provide. So AERØ plays Spotify tracks through **Spotify Connect**: it tells your Spotify app on your PC, phone or speaker what to play, then mirrors progress, pause, seek and volume. This needs **Spotify Premium** and the Spotify app open on some device.
- AERØ manages the queue, shuffle and repeat, so a queue can mix local and Spotify songs.
- Apps in **development mode** need the app owner to have Premium, allow up to **5 users**, and get at most **10 search results per type**. Spotify removed "top tracks" for artists, new releases and categories, so AERØ's home page uses your own top items, saved tracks and playlists instead. Spotify only shares the songs of playlists you own or collaborate on.
- The EQ, crossfade and visualizer apply to local files only, because Spotify's audio never passes through AERØ. The visualizer shows an ambient pattern during Spotify playback.

## Develop

Requirements: [Node.js 20+](https://nodejs.org), [Rust (stable)](https://rustup.rs), and on Windows the "Desktop development with C++" workload from the Visual Studio Build Tools. See the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
npm install
cp .env.example .env          # optional: pre-fill VITE_SPOTIFY_CLIENT_ID
npm run app:dev               # runs the desktop app with hot reload
```

`npm run dev` opens just the UI in a browser, backed by an in-memory demo library. That's handy for design work, but sign-in, file access and SQLite need the desktop app.

### Tests

```bash
npm run typecheck && npm test          # TypeScript + Vitest (LRC parsing, shuffle, search, grouping)
cd src-tauri && cargo test             # Rust (SQLite schema/playlists/history, tag reading, PKCE, OAuth loopback)
```

### Production build

```bash
npm run app:build
# → src-tauri/target/release/bundle/nsis/AERO_1.0.0_x64-setup.exe
# → src-tauri/target/release/bundle/msi/AERO_1.0.0_x64_en-US.msi
```

Every push to `main` also builds the Windows installer in GitHub Actions (`.github/workflows/windows-build.yml`). It runs the tests, publishes a GitHub Release, and attaches the installers as a workflow artifact. To bake a Spotify Client ID into CI builds, set a repository **variable** named `SPOTIFY_CLIENT_ID`.

## Architecture

```
aero/
├─ src/                     React + TypeScript frontend
│  ├─ App.tsx               Shell: title bar, sidebar, page router, player bar, panels
│  ├─ engine/               AudioEngine (two decks → 10-band EQ → volume → analyser), EQ presets
│  ├─ stores/               Zustand stores: player, library, playlists, history, settings, spotify, ui
│  ├─ spotify/              Web API client (auto-refresh, 429 back-off), Connect playback controller
│  ├─ layout/               TitleBar, Sidebar, PlayerBar, QueuePanel, LyricsPanel, MiniPlayer
│  ├─ pages/                Home, Search, Library, Liked, Recent, Playlists, Album/Artist/Mix, Spotify*, Settings, NowPlaying
│  ├─ components/           Icons, covers, track list (virtualised), sliders, visualizer, modals, menus, toasts
│  ├─ hooks/                Shortcuts, media session, notifications, mini window, drag-drop, lyrics
│  ├─ lib/                  IPC wrappers, formatting, LRC parser, library grouping/search, dialogs
│  └─ types/                Shared types
└─ src-tauri/               Rust backend
   ├─ src/db.rs             SQLite schema + migrations, tracks, playlists, history, settings
   ├─ src/library.rs        Folder discovery, tag + artwork reading (lofty), artwork cache
   ├─ src/spotify.rs        PKCE, loopback redirect listener, token exchange and refresh
   ├─ src/lyrics.rs         LRCLIB client
   └─ src/commands.rs       Tauri commands exposed to the UI
```

- **Playback never stops on navigation.** The audio engine and player store live outside React's page tree.
- **Local audio** streams from disk through Tauri's asset protocol, which supports range requests so seeking works. Access is limited to folders you've imported plus AERØ's artwork cache.
- **Data** lives in `%APPDATA%\app.aero.player\aero.db` (SQLite, WAL mode), alongside an artwork cache. Spotify tokens are stored there too and are never shown to the web layer's settings list.

## Credits

Lyrics by [LRCLIB](https://lrclib.net). Spotify data comes from the Spotify Web API. Spotify is a trademark of Spotify AB, and AERØ isn't affiliated with it. Fonts: Orbitron and VT323 (SIL OFL).
