// Spotify Web API client. Requests go straight from the WebView to
// api.spotify.com (CORS-enabled); token exchange/refresh happens in Rust.
import { api as ipc, errorText } from "@/lib/ipc";
import type { PlayableTrack, TokenSet } from "@/types";
import type {
  Paging, SpAlbum, SpArtist, SpDevice, SpImage, SpPlaybackState, SpPlaylist, SpTrack, SpUser,
} from "./types";

const BASE = "https://api.spotify.com/v1";

let tokens: TokenSet | null = null;
let refreshing: Promise<TokenSet> | null = null;
let onAuthLost: (() => void) | null = null;

export function setTokens(t: TokenSet | null) {
  tokens = t;
}
export function onSpotifyAuthLost(fn: () => void) {
  onAuthLost = fn;
}

export class SpotifyError extends Error {
  constructor(public status: number, message: string, public reason?: string) {
    super(message);
  }
}

async function accessToken(force = false): Promise<string> {
  if (!tokens) throw new SpotifyError(401, "Spotify isn't connected.");
  if (force || Date.now() >= tokens.expiresAt) {
    refreshing ??= ipc.spotifyRefresh().finally(() => (refreshing = null));
    try {
      tokens = await refreshing;
    } catch (e) {
      tokens = null;
      onAuthLost?.();
      throw new SpotifyError(401, `Spotify session expired: ${errorText(e)}`);
    }
  }
  return tokens.accessToken;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function sp<T>(path: string, init: RequestInit & { query?: Record<string, string | number | undefined> } = {}, attempt = 0): Promise<T> {
  const url = new URL(path.startsWith("http") ? path : BASE + path);
  for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
  const token = await accessToken(attempt > 0 && attempt < 2);
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  if (res.status === 401 && attempt === 0) return sp<T>(path, init, 1);
  if (res.status === 429 && attempt < 3) {
    const wait = Math.min(10, Number(res.headers.get("Retry-After") ?? 2));
    await sleep(wait * 1000);
    return sp<T>(path, init, attempt + 2);
  }
  if (res.status === 204 || res.status === 202) return undefined as T;
  const text = await res.text();
  let body: unknown = undefined;
  try { body = text ? JSON.parse(text) : undefined; } catch { body = text; }
  if (!res.ok) {
    const err = (body as { error?: { message?: string; reason?: string } })?.error;
    throw new SpotifyError(res.status, friendly(res.status, err?.message, err?.reason), err?.reason);
  }
  return body as T;
}

function friendly(status: number, msg?: string, reason?: string): string {
  if (reason === "PREMIUM_REQUIRED" || /premium/i.test(msg ?? ""))
    return "Spotify playback control needs a Spotify Premium account.";
  if (reason === "NO_ACTIVE_DEVICE" || (status === 404 && /device/i.test(msg ?? "")))
    return "No Spotify device is available. Open Spotify on this PC or your phone, then try again.";
  if (status === 403) return msg ? `Spotify refused the request: ${msg}` : "Spotify refused the request (this app may not be allowed to use that feature).";
  if (status === 404) return msg ?? "Not found on Spotify.";
  return msg ?? `Spotify error ${status}`;
}

// ---------------------------------------------------------------- mapping

export function pickImage(images: SpImage[] | null | undefined, target = 300): string | null {
  if (!images?.length) return null;
  const sorted = [...images].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return (sorted.find((i) => (i.width ?? 640) >= target) ?? sorted[sorted.length - 1]).url;
}

export function toPlayable(t: SpTrack, album?: { name: string; images: SpImage[]; id?: string }): PlayableTrack {
  const al = t.album ?? album;
  return {
    key: `spotify:${t.uri}`,
    source: "spotify",
    uri: t.uri,
    spotifyId: t.id,
    title: t.name,
    artist: t.artists.map((a) => a.name).join(", "),
    artistId: t.artists[0]?.id,
    album: al?.name ?? "",
    albumId: (al as { id?: string })?.id,
    artwork: pickImage(al?.images),
    duration: t.duration_ms / 1000,
  };
}

type PlaylistItem = { item?: SpTrack | null; track?: SpTrack | null; added_at?: string };
function itemTrack(i: PlaylistItem): SpTrack | null {
  const t = i.item ?? i.track ?? null;
  if (!t || t.is_local || (t.type && t.type !== "track")) return null;
  return t;
}

// ---------------------------------------------------------------- endpoints

export const spotify = {
  me: () => sp<SpUser>("/me"),

  myPlaylists: (offset = 0) => sp<Paging<SpPlaylist>>("/me/playlists", { query: { limit: 50, offset } }),

  playlist: (id: string) => sp<SpPlaylist>(`/playlists/${id}`, { query: { fields: "id,name,uri,description,images,owner(id,display_name),items(total),tracks(total)" } }),

  /** Feb 2026 renamed /tracks → /items; older (grandfathered) apps still answer on /tracks. */
  async playlistTracks(id: string, offset = 0): Promise<{ tracks: SpTrack[]; total: number; next: boolean }> {
    let page: Paging<PlaylistItem>;
    try {
      page = await sp<Paging<PlaylistItem>>(`/playlists/${id}/items`, { query: { limit: 50, offset } });
    } catch (e) {
      if (!(e instanceof SpotifyError) || (e.status !== 404 && e.status !== 400)) throw e;
      page = await sp<Paging<PlaylistItem>>(`/playlists/${id}/tracks`, { query: { limit: 50, offset } });
    }
    return {
      tracks: page.items.map(itemTrack).filter((t): t is SpTrack => !!t),
      total: page.total,
      next: !!page.next,
    };
  },

  savedTracks: (offset = 0) => sp<Paging<{ added_at: string; track: SpTrack }>>("/me/tracks", { query: { limit: 50, offset } }),

  async setSaved(uri: string, id: string, saved: boolean) {
    try {
      await sp(`/me/library`, { method: saved ? "PUT" : "DELETE", query: { uris: uri } });
    } catch (e) {
      if (!(e instanceof SpotifyError) || (e.status !== 404 && e.status !== 400)) throw e;
      await sp(`/me/tracks`, { method: saved ? "PUT" : "DELETE", query: { ids: id } });
    }
  },

  async isSaved(uri: string, id: string): Promise<boolean> {
    try {
      const r = await sp<boolean[]>(`/me/library/contains`, { query: { uris: uri } });
      return !!r?.[0];
    } catch (e) {
      if (!(e instanceof SpotifyError) || (e.status !== 404 && e.status !== 400)) throw e;
      const r = await sp<boolean[]>(`/me/tracks/contains`, { query: { ids: id } });
      return !!r?.[0];
    }
  },

  topArtists: () => sp<Paging<SpArtist>>("/me/top/artists", { query: { limit: 12, time_range: "medium_term" } }),
  topTracks: () => sp<Paging<SpTrack>>("/me/top/tracks", { query: { limit: 12, time_range: "short_term" } }),
  recentlyPlayed: () => sp<{ items: { track: SpTrack; played_at: string }[] }>("/me/player/recently-played", { query: { limit: 20 } }),

  search: (q: string, types = "track,artist,album,playlist", limit = 10) =>
    sp<{
      tracks?: Paging<SpTrack>;
      artists?: Paging<SpArtist>;
      albums?: Paging<SpAlbumRefWithImages>;
      playlists?: Paging<SpPlaylist | null>;
    }>("/search", { query: { q, type: types, limit } }),

  album: (id: string) => sp<SpAlbum>(`/albums/${id}`),
  artist: (id: string) => sp<SpArtist>(`/artists/${id}`),
  artistAlbums: (id: string) => sp<Paging<SpAlbumRefWithImages>>(`/artists/${id}/albums`, { query: { include_groups: "album,single", limit: 10 } }),

  // Spotify Connect (Premium only)
  devices: () => sp<{ devices: SpDevice[] }>("/me/player/devices"),
  playback: () => sp<SpPlaybackState | undefined>("/me/player"),
  play: (body: { uris?: string[]; context_uri?: string; position_ms?: number } | undefined, deviceId?: string | null) =>
    sp("/me/player/play", { method: "PUT", query: { device_id: deviceId ?? undefined }, body: body ? JSON.stringify(body) : undefined }),
  pause: (deviceId?: string | null) => sp("/me/player/pause", { method: "PUT", query: { device_id: deviceId ?? undefined } }),
  seek: (ms: number, deviceId?: string | null) => sp("/me/player/seek", { method: "PUT", query: { position_ms: Math.round(ms), device_id: deviceId ?? undefined } }),
  volume: (pct: number, deviceId?: string | null) => sp("/me/player/volume", { method: "PUT", query: { volume_percent: Math.round(pct), device_id: deviceId ?? undefined } }),
  repeat: (state: "off" | "track" | "context", deviceId?: string | null) => sp("/me/player/repeat", { method: "PUT", query: { state, device_id: deviceId ?? undefined } }),
  transfer: (deviceId: string, play = false) => sp("/me/player", { method: "PUT", body: JSON.stringify({ device_ids: [deviceId], play }) }),
};

type SpAlbumRefWithImages = import("./types").SpAlbumRef;
