// In-memory stand-in for the Rust backend, used only when the UI is opened in
// a normal browser (e.g. `npm run dev` without Tauri) for design work. It holds
// a small demo catalogue so screens have content. The desktop app never loads it.
import type { HistoryEntry, Playlist, PlaylistEntry, Track } from "@/types";

function cover(seed: number, a: string, b: string): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${a}'/><stop offset='1' stop-color='${b}'/></linearGradient></defs><rect width='200' height='200' fill='url(#g)'/><circle cx='${60 + (seed * 37) % 80}' cy='${50 + (seed * 53) % 90}' r='${30 + (seed * 17) % 40}' fill='white' fill-opacity='.35'/><circle cx='${140 - (seed * 29) % 60}' cy='${150 - (seed * 41) % 70}' r='${18 + (seed * 13) % 30}' fill='white' fill-opacity='.2'/><path d='M0 140 Q100 ${90 + (seed * 7) % 50} 200 130 L200 200 L0 200Z' fill='white' fill-opacity='.18'/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const ALBUMS = [
  { artist: "Glass Harbor", album: "Blue Hour Transit", genre: "Synthwave", year: 2004, c: ["#BDEBFA", "#42A5D1"], songs: ["Frosted Signal", "Skyline Memory", "Aqua Terminal", "Night Ferry", "Polar Drive"] },
  { artist: "Nova Static", album: "Chrome Daydream", genre: "Electronic", year: 2003, c: ["#E6F7FC", "#82CDEB"], songs: ["Dial-Up Hearts", "Pixel Rain", "Cloud Login", "Bubble Interface"] },
  { artist: "Mira Coast", album: "Low Tide Radio", genre: "Lo-fi", year: 2021, c: ["#D0E8F2", "#263D50"], songs: ["Seafoam Tape", "Window Seat", "Slow Orbit", "Paper Moon"] },
  { artist: "The Ice Arcade", album: "Level Select", genre: "Pop", year: 2005, c: ["#82CDEB", "#263D50"], songs: ["Continue?", "High Score", "Bonus Stage", "Save Point"] },
  { artist: "Aster & Kite", album: "Silver Weather", genre: "Ambient", year: 2019, c: ["#E6F7FC", "#BDEBFA"], songs: ["Cirrus", "Hoarfrost", "Satellite Lullaby"] },
  { artist: "Delta Room", album: "Liquid Glass", genre: "Electronic", year: 2002, c: ["#42A5D1", "#BDEBFA"], songs: ["Refraction", "Mercury Steps", "Ultraviolet Lane", "Gloss"] },
];

/** Synthesises a short chord as a WAV blob so the engine can be exercised in a browser. */
function demoAudio(seed: number, seconds = 14): string {
  const rate = 8000;
  const n = rate * seconds;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o: number, str: string) => [...str].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, n * 2, true);
  const base = 196 * Math.pow(2, (seed % 7) / 12);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const beat = Math.exp(-((t * 2) % 1) * 4);
    const s = (Math.sin(2 * Math.PI * base * t) + 0.6 * Math.sin(2 * Math.PI * base * 1.25 * t) + 0.4 * Math.sin(2 * Math.PI * base * 1.5 * t)) * 0.25 * (0.5 + 0.5 * beat);
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true);
  }
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

let nextId = 1;
const now = Date.now();
const tracks: Track[] = [];
ALBUMS.forEach((a, ai) => {
  a.songs.forEach((s, si) => {
    const id = nextId++;
    tracks.push({
      id, path: demoAudio(id), title: s, artist: a.artist, album: a.album, albumArtist: null, genre: a.genre, year: a.year,
      trackNo: si + 1, discNo: 1, duration: 170 + ((id * 37) % 120), artwork: cover(ai + 1, a.c[0], a.c[1]), format: "flac",
      bitrate: 920, sampleRate: 44100, fileSize: 28_000_000, liked: id % 3 === 0, likedAt: id % 3 === 0 ? now - id * 3600_000 : null,
      playCount: (id * 7) % 11, lastPlayed: now - id * 7200_000, addedAt: now - id * 86_400_000 / 3,
    });
  });
});

let playlists: Omit<Playlist, "trackCount" | "duration" | "mosaic">[] = [
  { id: 1, name: "Morning Frost", description: "Bright, glassy starts.", artwork: null, createdAt: now - 9e8, updatedAt: now - 3e6 },
  { id: 2, name: "Late Night Dial-Up", description: "", artwork: null, createdAt: now - 8e8, updatedAt: now - 9e6 },
];
let entries: { id: number; playlistId: number; trackId: number; position: number; addedAt: number }[] = [];
let eid = 1;
[[1, [1, 5, 9, 14, 18, 22]], [2, [3, 7, 11, 16, 20]]].forEach(([pid, ids]) =>
  (ids as number[]).forEach((tid, i) => entries.push({ id: eid++, playlistId: pid as number, trackId: tid, position: i, addedAt: now - i * 3e6 })),
);
let history: HistoryEntry[] = tracks.slice(0, 8).map((t, i) => ({ id: i + 1, source: "local", trackId: t.id, uri: null, title: t.title, artist: t.artist, album: t.album, artwork: t.artwork, duration: t.duration, playedAt: now - i * 2_400_000 }));
const settings: Record<string, unknown> = { "pref.userName": "LYRA" };
let searchHist = ["glass", "synthwave"];
const eq: { name: string; gains: number[] }[] = [];

function playlistView(): Playlist[] {
  return playlists.map((p) => {
    const es = entries.filter((e) => e.playlistId === p.id);
    const ts = es.map((e) => tracks.find((t) => t.id === e.trackId)!).filter(Boolean);
    return { ...p, trackCount: es.length, duration: ts.reduce((s, t) => s + t.duration, 0), mosaic: [...new Set(ts.map((t) => t.artwork!))].slice(0, 4) };
  });
}

export async function handle(cmd: string, a: Record<string, unknown> = {}): Promise<unknown> {
  switch (cmd) {
    case "app_info": return { version: "1.0.0", dataDir: "(browser preview)", tauriVersion: "2", redirectUri: "http://127.0.0.1:43821/callback", supportedFormats: ["mp3", "wav", "flac", "aac", "m4a", "ogg", "opus", "webm"], computerName: "" };
    case "spotify_open_desktop": return null;
    case "library_list": return tracks.slice();
    case "library_folders": return [{ path: "C:\\Users\\you\\Music", addedAt: now, trackCount: tracks.length }];
    case "library_set_liked": {
      const t = tracks.find((x) => x.id === a.id)!;
      t.liked = !!a.liked;
      t.likedAt = t.liked ? Date.now() : null;
      return { ...t };
    }
    case "library_remove_tracks": {
      const ids = a.ids as number[];
      for (const id of ids) tracks.splice(tracks.findIndex((t) => t.id === id), 1);
      entries = entries.filter((e) => !ids.includes(e.trackId));
      return ids.length;
    }
    case "library_import_files": case "library_import_folder": case "library_rescan":
      return { added: 0, updated: 0, failed: 0, removed: 0, errors: [] };
    case "library_remove_folder": return 0;
    case "playlists_list": return playlistView();
    case "playlist_create": {
      const id = Math.max(0, ...playlists.map((p) => p.id)) + 1;
      playlists.push({ id, name: (a.name as string) || "New Playlist", description: "", artwork: null, createdAt: Date.now(), updatedAt: Date.now() });
      return id;
    }
    case "playlist_update": playlists = playlists.map((p) => (p.id === a.id ? { ...p, name: a.name as string, description: a.description as string } : p)); return null;
    case "playlist_delete": playlists = playlists.filter((p) => p.id !== a.id); entries = entries.filter((e) => e.playlistId !== a.id); return null;
    case "playlist_set_artwork": return null;
    case "playlist_entries":
      return entries.filter((e) => e.playlistId === a.id).sort((x, y) => x.position - y.position)
        .map((e): PlaylistEntry => ({ entryId: e.id, position: e.position, addedAt: e.addedAt, track: tracks.find((t) => t.id === e.trackId)! }))
        .filter((e) => e.track);
    case "playlist_add": {
      const base = entries.filter((e) => e.playlistId === a.id).length;
      (a.trackIds as number[]).forEach((tid, i) => entries.push({ id: eid++, playlistId: a.id as number, trackId: tid, position: base + i, addedAt: Date.now() }));
      return (a.trackIds as number[]).length;
    }
    case "playlist_remove": entries = entries.filter((e) => !(a.entryIds as number[]).includes(e.id)); return null;
    case "playlist_reorder": (a.entryIds as number[]).forEach((id, i) => { const e = entries.find((x) => x.id === id); if (e) e.position = i; }); return null;
    case "history_record": history = [{ ...(a.entry as HistoryEntry), id: Date.now(), playedAt: Date.now() }, ...history]; return null;
    case "history_list": return history.slice(0, (a.limit as number) ?? 200);
    case "history_clear": history = []; return null;
    case "settings_get_all": return { ...settings };
    case "settings_set": settings[a.key as string] = a.value; return null;
    case "eq_presets_list": return eq;
    case "eq_preset_save": eq.push({ name: a.name as string, gains: a.gains as number[] }); return null;
    case "eq_preset_delete": eq.splice(eq.findIndex((p) => p.name === a.name), 1); return null;
    case "search_history_list": return searchHist;
    case "search_history_add": searchHist = [a.query as string, ...searchHist.filter((q) => q !== a.query)].slice(0, 20); return null;
    case "search_history_remove": searchHist = searchHist.filter((q) => q !== a.query); return null;
    case "search_history_clear": searchHist = []; return null;
    case "spotify_session": return { clientId: null, tokens: null };
    case "lyrics_fetch": return { synced: "[00:00.00]♪\n[00:04.00]Glass towers humming in the blue\n[00:09.00]Every signal points to you\n[00:14.00]Frosted windows, dial-up skies\n[00:19.00]Download the light behind your eyes", plain: null, instrumental: false, source: "demo" };
    default: throw `“${cmd}” needs the desktop app.`;
  }
}
