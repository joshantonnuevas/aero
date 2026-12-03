import type { Album, ArtistSummary, HistoryEntry, Track } from "@/types";

export const albumKey = (artist: string, album: string) => `${artist.toLowerCase()}\u0000${album.toLowerCase()}`;
const albumArtistOf = (t: Track) => t.albumArtist || t.artist;

export function groupAlbums(tracks: Track[]): Album[] {
  const map = new Map<string, Album>();
  for (const t of tracks) {
    const artist = albumArtistOf(t);
    const key = albumKey(artist, t.album);
    let a = map.get(key);
    if (!a) {
      a = { key, title: t.album, artist, year: t.year, artwork: t.artwork, tracks: [] };
      map.set(key, a);
    }
    a.tracks.push(t);
    if (!a.artwork && t.artwork) a.artwork = t.artwork;
    if (!a.year && t.year) a.year = t.year;
  }
  for (const a of map.values()) {
    a.tracks.sort((x, y) => (x.discNo ?? 1) - (y.discNo ?? 1) || (x.trackNo ?? 999) - (y.trackNo ?? 999) || x.title.localeCompare(y.title));
  }
  return [...map.values()].sort((a, b) => a.title.localeCompare(b.title));
}

export function groupArtists(tracks: Track[]): ArtistSummary[] {
  const map = new Map<string, ArtistSummary & { albums: Set<string> }>();
  for (const t of tracks) {
    const k = t.artist.toLowerCase();
    let a = map.get(k);
    if (!a) {
      a = { name: t.artist, artwork: t.artwork, trackCount: 0, albumCount: 0, playCount: 0, albums: new Set() };
      map.set(k, a);
    }
    a.trackCount++;
    a.playCount += t.playCount;
    a.albums.add(t.album);
    if (!a.artwork && t.artwork) a.artwork = t.artwork;
  }
  return [...map.values()]
    .map(({ albums, ...rest }) => ({ ...rest, albumCount: albums.size }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function groupGenres(tracks: Track[]): { name: string; count: number; artwork: string | null }[] {
  const map = new Map<string, { name: string; count: number; artwork: string | null }>();
  for (const t of tracks) {
    for (const g of (t.genre ?? "").split(/[;,/]/).map((s) => s.trim()).filter(Boolean)) {
      const k = g.toLowerCase();
      const e = map.get(k) ?? { name: g, count: 0, artwork: t.artwork };
      e.count++;
      if (!e.artwork) e.artwork = t.artwork;
      map.set(k, e);
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

export function tracksByGenre(tracks: Track[], genre: string): Track[] {
  const g = genre.toLowerCase();
  return tracks.filter((t) => (t.genre ?? "").toLowerCase().split(/[;,/]/).map((s) => s.trim()).includes(g));
}

const norm = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Scores local tracks against a query; every word must match title, artist, album or genre. */
export function searchTracks(tracks: Track[], query: string, limit = 200): Track[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: { t: Track; score: number }[] = [];
  for (const t of tracks) {
    const title = norm(t.title);
    const artist = norm(t.artist);
    const album = norm(t.album);
    const hay = `${title} ${artist} ${album} ${norm(t.genre ?? "")}`;
    if (!words.every((w) => hay.includes(w))) continue;
    let score = 0;
    for (const w of words) {
      if (title.startsWith(w)) score += 6;
      else if (title.includes(w)) score += 4;
      if (artist.startsWith(w)) score += 3;
      else if (artist.includes(w)) score += 2;
      if (album.includes(w)) score += 1;
    }
    score += Math.min(3, t.playCount / 5);
    scored.push({ t, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.t);
}

export function suggestions(tracks: Track[], history: string[], query: string, max = 7): string[] {
  const q = norm(query.trim());
  const out = new Set<string>();
  if (!q) return history.slice(0, max);
  for (const h of history) if (norm(h).includes(q)) out.add(h);
  for (const t of tracks) {
    if (out.size >= max) break;
    if (norm(t.artist).startsWith(q)) out.add(t.artist);
    if (out.size >= max) break;
    if (norm(t.title).startsWith(q)) out.add(t.title);
    if (out.size >= max) break;
    if (norm(t.album).startsWith(q)) out.add(t.album);
  }
  return [...out].slice(0, max);
}

// ---------------------------------------------------------------- smart mixes

export interface Mix {
  id: string;
  title: string;
  subtitle: string;
  tracks: Track[];
  artwork: string[];
}

const covers = (ts: Track[]) => [...new Set(ts.map((t) => t.artwork).filter((a): a is string => !!a))].slice(0, 4);

/** Deterministic per-day shuffle so "featured" rows change daily but not on every render. */
export function dailyPick<T>(items: T[], n: number, salt = 0): T[] {
  const day = Math.floor(Date.now() / 86400000) + salt;
  let seed = day * 9301 + 49297;
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, n);
}

export function buildMixes(tracks: Track[]): Mix[] {
  if (!tracks.length) return [];
  const mixes: Mix[] = [];
  const most = [...tracks].filter((t) => t.playCount > 0).sort((a, b) => b.playCount - a.playCount).slice(0, 50);
  if (most.length >= 3) mixes.push({ id: "most-played", title: "On Repeat", subtitle: "Your most played songs", tracks: most, artwork: covers(most) });
  const fresh = [...tracks].sort((a, b) => b.addedAt - a.addedAt).slice(0, 50);
  mixes.push({ id: "fresh", title: "Fresh Imports", subtitle: "Newest additions to your library", tracks: fresh, artwork: covers(fresh) });
  const monthAgo = Date.now() - 30 * 86400000;
  const rediscover = dailyPick(tracks.filter((t) => !t.lastPlayed || t.lastPlayed < monthAgo), 40, 7);
  if (rediscover.length >= 5) mixes.push({ id: "rediscover", title: "Rediscover", subtitle: "Songs you haven't played lately", tracks: rediscover, artwork: covers(rediscover) });
  const liked = tracks.filter((t) => t.liked);
  if (liked.length >= 3) {
    const m = dailyPick(liked, 40, 3);
    mixes.push({ id: "liked-mix", title: "Heart Mix", subtitle: "A daily shuffle of your favourites", tracks: m, artwork: covers(m) });
  }
  for (const g of groupGenres(tracks).slice(0, 4)) {
    if (g.count < 4) continue;
    const ts = dailyPick(tracksByGenre(tracks, g.name), 50, g.name.length);
    mixes.push({ id: `genre:${g.name}`, title: `${g.name} Mix`, subtitle: `${g.count} ${g.name} tracks`, tracks: ts, artwork: covers(ts) });
  }
  return mixes;
}

export function mixById(tracks: Track[], id: string): Mix | null {
  return buildMixes(tracks).find((m) => m.id === id) ?? null;
}

export function favoriteArtists(tracks: Track[], history: HistoryEntry[], n = 8): ArtistSummary[] {
  const counts = new Map<string, number>();
  for (const h of history) if (h.source === "local") counts.set(h.artist.toLowerCase(), (counts.get(h.artist.toLowerCase()) ?? 0) + 1);
  return groupArtists(tracks)
    .map((a) => ({ ...a, score: a.playCount * 2 + (counts.get(a.name.toLowerCase()) ?? 0) + a.trackCount * 0.1 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}
