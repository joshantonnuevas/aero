import { create } from "zustand";
import { api } from "@/lib/ipc";
import type { HistoryEntry, PlayableTrack } from "@/types";

interface HistoryState {
  entries: HistoryEntry[];
  load: () => Promise<void>;
  record: (t: PlayableTrack) => Promise<void>;
  clear: () => Promise<void>;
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
    set({ entries: [{ ...entry, playedAt: Date.now(), id: -Date.now() }, ...get().entries].slice(0, 300) });
    await api.historyRecord(entry).catch(() => undefined);
  },
  clear: async () => {
    await api.historyClear();
    set({ entries: [] });
  },
}));
