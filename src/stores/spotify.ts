import { create } from "zustand";
import { api, errorText, isTauri } from "@/lib/ipc";
import { onSpotifyAuthLost, setTokens, spotify } from "@/spotify/api";
import type { SpDevice, SpPlaylist, SpUser } from "@/spotify/types";
import { useSettings } from "./settings";
import { toast } from "./ui";

type Status = "disconnected" | "connecting" | "connected";

interface SpotifyState {
  status: Status;
  profile: SpUser | null;
  playlists: SpPlaylist[];
  devices: SpDevice[];
  error: string | null;
  init: () => Promise<void>;
  connect: (clientId: string) => Promise<void>;
  disconnect: () => Promise<void>;
  loadPlaylists: () => Promise<void>;
  loadDevices: () => Promise<SpDevice[]>;
}

export const useSpotify = create<SpotifyState>((set, get) => {
  onSpotifyAuthLost(() => {
    set({ status: "disconnected", profile: null, playlists: [], devices: [] });
    toast("Your Spotify session ended. Reconnect in Settings → Spotify.", "error");
  });

  const afterAuth = async () => {
    const profile = await spotify.me();
    set({ profile, status: "connected", error: null });
    void get().loadPlaylists();
  };

  return {
    status: "disconnected",
    profile: null,
    playlists: [],
    devices: [],
    error: null,
    init: async () => {
      if (!isTauri) return;
      try {
        const s = await api.spotifySession();
        if (!s.tokens) return;
        if (s.clientId && !useSettings.getState().spotifyClientId) useSettings.getState().set("spotifyClientId", s.clientId);
        setTokens(s.tokens);
        set({ status: "connecting" });
        await afterAuth();
      } catch (e) {
        set({ status: "disconnected", error: errorText(e) });
      }
    },
    connect: async (clientId) => {
      if (!isTauri) {
        toast("Spotify sign-in works in the desktop app.", "error");
        return;
      }
      set({ status: "connecting", error: null });
      try {
        useSettings.getState().set("spotifyClientId", clientId.trim());
        const tokens = await api.spotifyLogin(clientId.trim());
        setTokens(tokens);
        await afterAuth();
        toast(`Connected to Spotify as ${get().profile?.display_name ?? "you"}`, "success");
      } catch (e) {
        set({ status: "disconnected", error: errorText(e) });
        toast(errorText(e), "error");
      }
    },
    disconnect: async () => {
      await api.spotifyLogout().catch(() => undefined);
      setTokens(null);
      set({ status: "disconnected", profile: null, playlists: [], devices: [] });
      toast("Spotify disconnected");
    },
    loadPlaylists: async () => {
      try {
        const all: SpPlaylist[] = [];
        for (let offset = 0; offset < 500; offset += 50) {
          const page = await spotify.myPlaylists(offset);
          all.push(...page.items.filter(Boolean));
          if (!page.next) break;
        }
        set({ playlists: all });
      } catch (e) {
        set({ error: errorText(e) });
      }
    },
    loadDevices: async () => {
      try {
        const { devices } = await spotify.devices();
        set({ devices });
        return devices;
      } catch {
        // Polled in the background; a hiccup here shouldn't pop up an error.
        return get().devices;
      }
    },
  };
});
