<div align="center">

<img src="assets/icon.png" alt="AERØ logo" width="120" />

# AERØ

**A retro-futuristic music player for Windows.**

Your local library and your Spotify, in one glossy Y2K sky-blue player.

[Download for Windows →](https://github.com/joshantonnuevas/aero/releases/latest)

![Tauri](https://img.shields.io/badge/Tauri_2-24C8D8?logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-000000?logo=rust&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Framer Motion](https://img.shields.io/badge/Framer_Motion-0055FF?logo=framer&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white)
![Windows](https://img.shields.io/badge/Windows-0078D4?logo=windows&logoColor=white)

<img src="docs/demo.gif" alt="AERØ playing a song with synced lyrics" width="860" />

</div>

## Features

| | |
|---|---|
| **Local library** | MP3, FLAC, WAV, AAC/M4A, OGG, Opus and WebM, with tags and album art read automatically. |
| **Spotify** | Your playlists, albums and artists, played on this PC through Spotify Connect. |
| **Playlists** | Create, rename, reorder by dragging and give each one its own cover. |
| **Search** | One search across your library and Spotify, with recent searches. |
| **Lyrics** | Synced, line-by-line lyrics that follow the song. |
| **Visualizer** | Bars, mirror and wave styles, live from the audio. |
| **Equalizer** | 10-band EQ with presets and your own saved curves. |
| **Crossfade** | Smooth blends between local tracks, from 0 to 12 seconds. |
| **Mini player** | A small always-on-top window for when you're working. |
| **Now Playing** | A full-screen view with large artwork, lyrics and the visualizer. |
| **Windows integration** | Media keys, global shortcuts, track notifications and start with Windows. |
| **Themes** | Sky, Frost, Lagoon and Twilight. |

Spotify playback needs a Spotify Premium account and the Spotify app on your PC. AERØ only uses Spotify's official APIs.

## Built with

- **App shell:** Tauri 2 and Rust
- **Interface:** React, TypeScript, Tailwind CSS and Framer Motion
- **Storage:** SQLite
- **Audio:** Web Audio for the EQ, crossfade and visualizer
- **Lyrics:** LRCLIB
