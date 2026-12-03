import { create } from "zustand";
import { api } from "@/lib/ipc";
import type { HistoryEntry, PlayableTrack } from "@/types";

interface HistoryState {
  entries: HistoryEntry[];
  load: () => Promise<void>;
  record: (t: PlayableTrack) => Promise<void>;
  clear: () => Promise<void>;
}

const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/\s*[-(\[].*(remaster|version|edit|live|mono|stereo).*$/i, "").trim();

/** Same song, even when Spotify serves it from a different album or region. */
export function sameSong(a: Pick<HistoryEntry, "title" | "artist">, b: Pick<HistoryEntry, "title" | "artist">) {
  return norm(a.title) === norm(b.title) && norm(a.artist) === norm(b.artist);
}

export const useHistory = create<HistoryState>((set, get) => ({
  entries: [],
  load: async () => set({ entries: await api.historyList(300).catch(() => []) }),
  record: async (t) => {
    const entry: HistoryEntry = {
      source: t.source,
      trackId: t.localId ?? null,
      uri: t.uri ?? null,
      title: t.title,
      artist: t.artist,
      album: t.album,
      artwork: t.artwork,
      duration: t.duration,
    };
    // Don't log the same song twice in a row (e.g. pressing play again or restarting it).
    const last = get().entries[0];
    if (last && sameSong(last, entry) && Date.now() - (last.playedAt ?? 0) < Math.max(60_000, (entry.duration ?? 0) * 1000)) return;
    set({ entries: [{ ...entry, playedAt: Date.now(), id: -Date.now() }, ...get().entries].slice(0, 300) });
    await api.historyRecord(entry).catch(() => undefined);
  },
  clear: async () => {
    await api.historyClear();
    set({ entries: [] });
  },
}));
