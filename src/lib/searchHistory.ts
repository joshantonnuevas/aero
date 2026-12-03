// Search history, Spotify-style: only things you actually picked from the
// results (a song, album, artist or playlist), never the raw text you typed.
// Each item is stored as one JSON row in the existing search_history table.
import { api } from "@/lib/ipc";
import type { PlayableTrack, Route } from "@/types";

export type HistoryKind = "song" | "album" | "artist" | "playlist";

export interface HistoryItem {
  key: string;
  kind: HistoryKind;
  source: "local" | "spotify";
  title: string;
  subtitle: string;
  artwork: string | null;
  /** Where clicking it goes (albums, artists, playlists). */
  route?: Route;
  /** What clicking it plays (songs). */
  track?: PlayableTrack;
  localId?: number;
}

const PREFIX = "item:";

function parse(raw: string): HistoryItem | null {
  if (!raw.startsWith(PREFIX)) return null;
  try {
    const it = JSON.parse(raw.slice(PREFIX.length)) as HistoryItem;
    return it && it.key && it.kind && it.title ? it : null;
  } catch {
    return null;
  }
}

let raws = new Map<string, string>();

/** Loads saved items and quietly drops old typed-text entries from earlier versions. */
export async function loadHistory(): Promise<HistoryItem[]> {
  const rows = await api.searchHistory().catch(() => [] as string[]);
  const items: HistoryItem[] = [];
  raws = new Map();
  for (const r of rows) {
    const it = parse(r);
    if (it) {
      items.push(it);
      raws.set(it.key, r);
    } else void api.searchHistoryRemove(r).catch(() => undefined);
  }
  return items;
}

export async function rememberPick(item: HistoryItem): Promise<void> {
  const old = raws.get(item.key);
  const raw = PREFIX + JSON.stringify(item);
  if (old && old !== raw) await api.searchHistoryRemove(old).catch(() => undefined);
  await api.searchHistoryAdd(raw).catch(() => undefined);
}

export async function forgetPick(item: HistoryItem): Promise<void> {
  const raw = raws.get(item.key);
  if (raw) await api.searchHistoryRemove(raw).catch(() => undefined);
}

export const KIND_LABEL: Record<HistoryKind, string> = { song: "Song", album: "Album", artist: "Artist", playlist: "Playlist" };
