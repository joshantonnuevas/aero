import { create } from "zustand";
import { api, errorText, isTauri } from "@/lib/ipc";
import type { ImportSummary, LibraryFolder, Track } from "@/types";
import { toast } from "./ui";

interface Progress {
  done: number;
  total: number;
  current: string;
}

interface LibraryState {
  tracks: Track[];
  byId: Map<number, Track>;
  folders: LibraryFolder[];
  loaded: boolean;
  importing: Progress | null;
  load: () => Promise<void>;
  loadFolders: () => Promise<void>;
  importFiles: (paths: string[]) => Promise<void>;
  importFolder: (path: string) => Promise<void>;
  rescan: () => Promise<void>;
  removeFolder: (path: string, removeTracks: boolean) => Promise<void>;
  removeTracks: (ids: number[]) => Promise<void>;
  toggleLike: (id: number) => Promise<void>;
}

function summaryText(s: ImportSummary): string {
  const parts = [];
  if (s.added) parts.push(`${s.added} added`);
  if (s.updated) parts.push(`${s.updated} refreshed`);
  if (s.removed) parts.push(`${s.removed} missing removed`);
  if (s.failed) parts.push(`${s.failed} couldn't be read`);
  return parts.length ? parts.join(" · ") : "No new music found";
}

let progressBound = false;
async function bindProgress(set: (p: Partial<LibraryState>) => void) {
  if (progressBound || !isTauri) return;
  progressBound = true;
  const { listen } = await import("@tauri-apps/api/event");
  await listen<Progress>("library://progress", (e) => set({ importing: e.payload }));
}

export const useLibrary = create<LibraryState>((set, get) => {
  const run = async (label: string, job: () => Promise<ImportSummary>) => {
    await bindProgress(set);
    set({ importing: { done: 0, total: 0, current: label } });
    try {
      const s = await job();
      await get().load();
      await get().loadFolders();
      toast(summaryText(s), s.failed && !s.added ? "error" : "success");
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      set({ importing: null });
    }
  };

  return {
    tracks: [],
    byId: new Map(),
    folders: [],
    loaded: false,
    importing: null,
    load: async () => {
      try {
        const tracks = await api.libraryList();
        set({ tracks, byId: new Map(tracks.map((t) => [t.id, t])), loaded: true });
      } catch (e) {
        set({ loaded: true });
        toast(`Couldn't load your library: ${errorText(e)}`, "error");
      }
    },
    loadFolders: async () => {
      set({ folders: await api.folders().catch(() => []) });
    },
    importFiles: (paths) => run("Reading files…", () => api.importFiles(paths)),
    importFolder: (path) => run("Scanning folder…", () => api.importFolder(path)),
    rescan: () => run("Rescanning folders…", () => api.rescan()),
    removeFolder: async (path, removeTracks) => {
      try {
        const n = await api.removeFolder(path, removeTracks);
        await Promise.all([get().load(), get().loadFolders()]);
        toast(removeTracks ? `Folder removed with ${n} tracks` : "Folder removed (tracks kept)", "success");
      } catch (e) {
        toast(errorText(e), "error");
      }
    },
    removeTracks: async (ids) => {
      try {
        const n = await api.removeTracks(ids);
        await get().load();
        toast(`Removed ${n} track${n === 1 ? "" : "s"} from your library`, "success");
      } catch (e) {
        toast(errorText(e), "error");
      }
    },
    toggleLike: async (id) => {
      const t = get().byId.get(id);
      if (!t) return;
      try {
        const updated = await api.setLiked(id, !t.liked);
        const tracks = get().tracks.map((x) => (x.id === id ? updated : x));
        set({ tracks, byId: new Map(tracks.map((x) => [x.id, x])) });
      } catch (e) {
        toast(errorText(e), "error");
      }
    },
  };
});
