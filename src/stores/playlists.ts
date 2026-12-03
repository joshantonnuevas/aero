import { create } from "zustand";
import { api, errorText } from "@/lib/ipc";
import type { Playlist } from "@/types";
import { toast } from "./ui";

interface PlaylistState {
  playlists: Playlist[];
  /** Bumped after any change so open playlist views refetch their entries. */
  version: number;
  load: () => Promise<void>;
  create: (name: string, trackIds?: number[]) => Promise<number | null>;
  update: (id: number, name: string, description: string) => Promise<boolean>;
  remove: (id: number) => Promise<void>;
  setArtwork: (id: number, source: string | null) => Promise<void>;
  addTracks: (id: number, trackIds: number[]) => Promise<void>;
  removeEntries: (id: number, entryIds: number[]) => Promise<void>;
  reorder: (id: number, entryIds: number[]) => Promise<void>;
}

export const usePlaylists = create<PlaylistState>((set, get) => {
  const refresh = async () => {
    const playlists = await api.playlists();
    set({ playlists, version: get().version + 1 });
  };
  const guard = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    try {
      return await fn();
    } catch (e) {
      toast(errorText(e), "error");
      return null;
    }
  };
  return {
    playlists: [],
    version: 0,
    load: async () => {
      await guard(refresh);
    },
    create: async (name, trackIds) =>
      guard(async () => {
        const id = await api.playlistCreate(name);
        if (trackIds?.length) await api.playlistAdd(id, trackIds);
        await refresh();
        toast(`Created “${name.trim() || "New Playlist"}”`, "success");
        return id;
      }),
    update: async (id, name, description) =>
      (await guard(async () => {
        await api.playlistUpdate(id, name, description);
        await refresh();
        return true;
      })) ?? false,
    remove: async (id) => {
      await guard(async () => {
        const p = get().playlists.find((x) => x.id === id);
        await api.playlistDelete(id);
        await refresh();
        toast(`Deleted “${p?.name ?? "playlist"}”`, "success");
      });
    },
    setArtwork: async (id, source) => {
      await guard(async () => {
        await api.playlistSetArtwork(id, source);
        await refresh();
      });
    },
    addTracks: async (id, trackIds) => {
      await guard(async () => {
        const n = await api.playlistAdd(id, trackIds);
        await refresh();
        const p = get().playlists.find((x) => x.id === id);
        toast(`Added ${n} song${n === 1 ? "" : "s"} to “${p?.name ?? "playlist"}”`, "success");
      });
    },
    removeEntries: async (id, entryIds) => {
      await guard(async () => {
        await api.playlistRemove(id, entryIds);
        await refresh();
      });
    },
    reorder: async (id, entryIds) => {
      await guard(async () => {
        await api.playlistReorder(id, entryIds);
        await refresh();
      });
    },
  };
});
