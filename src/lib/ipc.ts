// Typed wrappers around the Rust commands. When AERØ's UI runs in a plain
// browser (vite preview / design work) a small in-memory backend stands in so
// the interface can still be explored; the desktop app always uses Rust.
import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import type {
  AppInfo, EqPreset, HistoryEntry, ImportSummary, LibraryFolder, Lyrics,
  Playlist, PlaylistEntry, TokenSet, Track,
} from "@/types";

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

let browserBackend: ((cmd: string, args?: Record<string, unknown>) => Promise<unknown>) | null = null;

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (isTauri) return tauriInvoke<T>(cmd, args);
  if (!browserBackend) browserBackend = (await import("./browserBackend")).handle;
  return browserBackend(cmd, args) as Promise<T>;
}

/** Normalises errors thrown by commands (always strings from Rust). */
export function errorText(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  try { return JSON.stringify(e); } catch { return String(e); }
}

export const api = {
  appInfo: () => invoke<AppInfo>("app_info"),

  libraryList: () => invoke<Track[]>("library_list"),
  importFiles: (paths: string[]) => invoke<ImportSummary>("library_import_files", { paths }),
  importFolder: (path: string) => invoke<ImportSummary>("library_import_folder", { path }),
  rescan: () => invoke<ImportSummary>("library_rescan"),
  folders: () => invoke<LibraryFolder[]>("library_folders"),
  removeFolder: (path: string, removeTracks: boolean) => invoke<number>("library_remove_folder", { path, removeTracks }),
  removeTracks: (ids: number[]) => invoke<number>("library_remove_tracks", { ids }),
  setLiked: (id: number, liked: boolean) => invoke<Track>("library_set_liked", { id, liked }),

  playlists: () => invoke<Playlist[]>("playlists_list"),
  playlistCreate: (name: string, description?: string) => invoke<number>("playlist_create", { name, description }),
  playlistUpdate: (id: number, name: string, description: string) => invoke<void>("playlist_update", { id, name, description }),
  playlistDelete: (id: number) => invoke<void>("playlist_delete", { id }),
  playlistSetArtwork: (id: number, source: string | null) => invoke<string | null>("playlist_set_artwork", { id, source }),
  playlistEntries: (id: number) => invoke<PlaylistEntry[]>("playlist_entries", { id }),
  playlistAdd: (id: number, trackIds: number[]) => invoke<number>("playlist_add", { id, trackIds }),
  playlistRemove: (id: number, entryIds: number[]) => invoke<void>("playlist_remove", { id, entryIds }),
  playlistReorder: (id: number, entryIds: number[]) => invoke<void>("playlist_reorder", { id, entryIds }),

  historyRecord: (entry: HistoryEntry) => invoke<void>("history_record", { entry }),
  historyList: (limit = 200) => invoke<HistoryEntry[]>("history_list", { limit }),
  historyClear: () => invoke<void>("history_clear"),

  settingsAll: () => invoke<Record<string, unknown>>("settings_get_all"),
  settingsSet: (key: string, value: unknown) => invoke<void>("settings_set", { key, value }),

  eqPresets: () => invoke<EqPreset[]>("eq_presets_list"),
  eqPresetSave: (name: string, gains: number[]) => invoke<void>("eq_preset_save", { name, gains }),
  eqPresetDelete: (name: string) => invoke<void>("eq_preset_delete", { name }),

  searchHistory: () => invoke<string[]>("search_history_list"),
  searchHistoryAdd: (query: string) => invoke<void>("search_history_add", { query }),
  searchHistoryRemove: (query: string) => invoke<void>("search_history_remove", { query }),
  searchHistoryClear: () => invoke<void>("search_history_clear"),

  spotifySession: () => invoke<{ clientId: string | null; tokens: TokenSet | null }>("spotify_session"),
  spotifyOpenDesktop: () => invoke<void>("spotify_open_desktop"),
  spotifyLogin: (clientId: string) => invoke<TokenSet>("spotify_login", { clientId }),
  spotifyRefresh: () => invoke<TokenSet>("spotify_refresh"),
  spotifyLogout: () => invoke<void>("spotify_logout"),

  lyrics: (title: string, artist: string, album: string | null, duration: number | null) =>
    invoke<Lyrics | null>("lyrics_fetch", { title, artist, album, duration }),
};
