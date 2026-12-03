import { create } from "zustand";
import { api } from "@/lib/ipc";

export type ThemeName = "sky" | "frost" | "lagoon" | "twilight";
export type VisualizerStyle = "bars" | "wave" | "mirror";

export interface Settings {
  theme: ThemeName;
  userName: string;
  visualizer: VisualizerStyle;
  reduceMotion: boolean;
  /** Drifting aqua background, bubbles and sparkles. */
  ambient: boolean;
  crossfade: number;
  /** Seconds lyrics run ahead of the music (negative = later). */
  lyricsOffset: number;
  eqEnabled: boolean;
  eqGains: number[];
  eqPreset: string;
  notifications: boolean;
  resumeOnStartup: boolean;
  miniAlwaysOnTop: boolean;
  globalShortcuts: boolean;
  spotifyClientId: string;
  spotifyDeviceId: string | null;
  librarySort: "artist" | "title" | "album" | "added" | "plays";
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "sky",
  userName: "",
  visualizer: "bars",
  reduceMotion: false,
  ambient: true,
  crossfade: 0,
  lyricsOffset: 0.3,
  eqEnabled: true,
  eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  eqPreset: "Flat",
  notifications: true,
  resumeOnStartup: true,
  miniAlwaysOnTop: true,
  globalShortcuts: true,
  spotifyClientId: (import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined) ?? "",
  spotifyDeviceId: null,
  librarySort: "artist",
};

interface SettingsState extends Settings {
  loaded: boolean;
  load: () => Promise<void>;
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
}

export const useSettings = create<SettingsState>((set) => ({
  ...DEFAULT_SETTINGS,
  loaded: false,
  load: async () => {
    const stored = await api.settingsAll().catch(() => ({}) as Record<string, unknown>);
    const patch: Partial<Settings> = {};
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      const v = stored[`pref.${k}`];
      if (v !== undefined && v !== null && (typeof v === typeof DEFAULT_SETTINGS[k] || DEFAULT_SETTINGS[k] === null)) {
        (patch as Record<string, unknown>)[k] = v;
      }
    }
    if (!patch.spotifyClientId) patch.spotifyClientId = DEFAULT_SETTINGS.spotifyClientId;
    set({ ...patch, loaded: true });
  },
  set: (key, value) => {
    set({ [key]: value } as Partial<SettingsState>);
    void api.settingsSet(`pref.${key}`, value).catch(() => undefined);
  },
}));
