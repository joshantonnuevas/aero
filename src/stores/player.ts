// The player: one queue shared by local files (played by AERØ's audio engine)
// and Spotify tracks (played through Spotify Connect). Lives outside React,
// so navigation never interrupts playback.
import { create } from "zustand";
import { engine } from "@/engine/AudioEngine";
import { api, errorText } from "@/lib/ipc";
import { fileUrl } from "@/lib/media";
import { shuffled } from "@/lib/shuffle";
import { debounce } from "@/lib/format";
import {
  bindConnect, connectPause, connectPlay, connectResume, connectSeek, connectStop, connectVolume, isConnectActive,
} from "@/spotify/connect";
import type { PlayableTrack, RepeatMode, Track } from "@/types";
import { useHistory } from "./history";
import { useLibrary } from "./library";
import { useSettings } from "./settings";
import { toast } from "./ui";

export type Status = "idle" | "loading" | "playing" | "paused";

interface PlayerState {
  queue: PlayableTrack[];
  original: PlayableTrack[] | null;
  index: number;
  status: Status;
  position: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  error: string | null;
  deviceName: string | null;
  /** performance.now() when `position` was last measured (for smooth interpolation). */
  posAt: number;
  restored: boolean;

  playTracks: (tracks: PlayableTrack[], start?: number, opts?: { shuffle?: boolean }) => void;
  togglePlay: () => void;
  play: () => Promise<void>;
  pause: () => void;
  next: (auto?: boolean) => void;
  prev: () => void;
  seek: (sec: number) => void;
  seekBy: (delta: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  enqueue: (tracks: PlayableTrack[]) => void;
  playNext: (tracks: PlayableTrack[]) => void;
  removeAt: (i: number) => void;
  move: (from: number, to: number) => void;
  clearUpcoming: () => void;
  replaceUpcoming: (items: PlayableTrack[]) => void;
  jump: (i: number) => void;
  restore: () => Promise<void>;
}

export function localToPlayable(t: Track): PlayableTrack {
  return {
    key: `local:${t.id}`,
    source: "local",
    localId: t.id,
    path: t.path,
    title: t.title,
    artist: t.artist,
    album: t.album,
    artwork: t.artwork,
    duration: t.duration,
  };
}

let loadSerial = 0;
let crossfadeStarted = false;
let recorded = false;
let counted = false;
let errorStreak = 0;

export const usePlayer = create<PlayerState>((set, get) => {
  const current = () => get().queue[get().index] ?? null;

  /** Starts the item at `index`. */
  const start = async (index: number, opts: { autoplay?: boolean; startAt?: number; crossfade?: number } = {}) => {
    const t = get().queue[index];
    if (!t) return;
    const serial = ++loadSerial;
    const prev = current();
    crossfadeStarted = false;
    recorded = false;
    counted = false;
    set({ index, position: opts.startAt ?? 0, duration: t.duration, status: opts.autoplay ? "loading" : "paused", error: null });

    if (t.source === "local") {
      if (prev?.source === "spotify" && isConnectActive()) {
        connectStop();
        void connectPause();
      }
      const url = fileUrl(t.path);
      if (!url) return;
      await engine.load(url, { autoplay: opts.autoplay, startAt: opts.startAt, crossfade: opts.crossfade });
    } else {
      engine.stop();
      if (serial !== loadSerial) return;
      set({ status: opts.autoplay ? "loading" : "paused", position: opts.startAt ?? 0, duration: t.duration });
      if (opts.autoplay) {
        try {
          await connectPlay(t, opts.startAt ?? 0);
          if (serial === loadSerial) set({ status: "playing" });
        } catch (e) {
          if (serial !== loadSerial) return;
          set({ status: "paused", error: errorText(e) });
          toast(errorText(e), "error");
        }
      }
    }
  };

  const persist = debounce(() => {
    const s = get();
    const session = {
      queue: s.queue.slice(0, 1000),
      original: s.original?.slice(0, 1000) ?? null,
      index: s.index,
      position: s.position,
      volume: s.volume,
      muted: s.muted,
      shuffle: s.shuffle,
      repeat: s.repeat,
    };
    void api.settingsSet("player.session", session).catch(() => undefined);
  }, 2000);

  const maybeRecord = (pos: number) => {
    const t = current();
    if (!t) return;
    // Show it in Recently played as soon as it actually starts playing.
    if (!recorded && pos >= 0.5) {
      recorded = true;
      void useHistory.getState().record(t);
    }
    // Only count it as a "play" for stats once it has really been listened to.
    if (!counted && pos >= Math.min(30, Math.max(5, t.duration * 0.5))) {
      counted = true;
      if (t.localId) {
        const lib = useLibrary.getState();
        const lt = lib.byId.get(t.localId);
        if (lt) lt.playCount += 1;
      }
    }
  };

  // Save the playback position every few seconds while music plays.
  setInterval(() => {
    if (get().status === "playing") persist();
  }, 5000);

  // ---- engine → store
  engine.on("time", ({ current: pos, duration }) => {
    const t = current();
    if (t?.source !== "local") return;
    set({ position: pos, duration: duration || t.duration });
    maybeRecord(pos);
    const cf = useSettings.getState().crossfade;
    const s = get();
    const nextIdx = s.index + 1 < s.queue.length ? s.index + 1 : s.repeat === "all" ? 0 : -1;
    const nextT = nextIdx >= 0 ? s.queue[nextIdx] : null;
    if (
      cf > 0 && !crossfadeStarted && s.status === "playing" && s.repeat !== "one" && duration > cf * 2 &&
      duration - pos <= cf && nextT?.source === "local" && nextIdx !== s.index
    ) {
      crossfadeStarted = true;
      void start(nextIdx, { autoplay: true, crossfade: cf });
    }
  });
  engine.on("state", (st) => {
    if (current()?.source !== "local") return;
    if (st === "playing") errorStreak = 0;
    set({ status: st === "idle" ? "paused" : st });
  });
  engine.on("ended", () => {
    if (current()?.source === "local" && !crossfadeStarted) get().next(true);
  });
  engine.on("error", (msg) => {
    const t = current();
    if (t?.source !== "local") return;
    set({ status: "paused", error: msg });
    toast(`${t.title}: ${msg}`, "error");
    errorStreak += 1;
    if (errorStreak < Math.min(5, get().queue.length)) setTimeout(() => get().next(true), 1200);
  });

  // ---- Spotify Connect → store
  bindConnect({
    tick: ({ position, duration, playing, deviceName }) => {
      if (current()?.source !== "spotify") return;
      set({ position, duration, status: playing ? "playing" : "paused", deviceName, posAt: performance.now() });
      maybeRecord(position);
    },
    ended: () => {
      if (current()?.source === "spotify") get().next(true);
    },
    takenOver: () => {
      if (current()?.source === "spotify") {
        // Something else was started in Spotify itself: step aside quietly.
        set({ status: "paused" });
      }
    },
  });

  return {
    queue: [],
    original: null,
    index: -1,
    status: "idle",
    position: 0,
    duration: 0,
    volume: 0.8,
    muted: false,
    shuffle: false,
    repeat: "off",
    error: null,
    deviceName: null,
    posAt: 0,
    restored: false,

    playTracks: (tracks, startIdx = 0, opts = {}) => {
      if (!tracks.length) return;
      const shuffleOn = opts.shuffle ?? get().shuffle;
      const first = tracks[Math.max(0, Math.min(startIdx, tracks.length - 1))];
      errorStreak = 0;
      if (shuffleOn) {
        const pinned = opts.shuffle && startIdx === 0 ? undefined : first;
        const q = shuffled(tracks, pinned);
        set({ queue: q, original: tracks, shuffle: true });
        void start(0, { autoplay: true });
      } else {
        set({ queue: tracks, original: null, shuffle: false });
        void start(tracks.indexOf(first), { autoplay: true });
      }
      persist();
    },

    togglePlay: () => {
      const s = get();
      if (s.status === "playing" || s.status === "loading") s.pause();
      else void s.play();
    },

    play: async () => {
      const t = current();
      if (!t) {
        const lib = useLibrary.getState().tracks;
        if (lib.length) get().playTracks(lib.map(localToPlayable), 0);
        return;
      }
      if (t.source === "local") {
        if (!engine.current.src) await start(get().index, { autoplay: true, startAt: get().position });
        else await engine.play();
      } else {
        try {
          if (isConnectActive()) await connectResume();
          else await connectPlay(t, get().position);
          set({ status: "playing" });
        } catch (e) {
          toast(errorText(e), "error");
        }
      }
    },

    pause: () => {
      const t = current();
      if (t?.source === "spotify") {
        void connectPause();
        set({ status: "paused" });
      } else engine.pause();
      persist();
    },

    next: (auto = false) => {
      const s = get();
      if (!s.queue.length) return;
      if (auto && s.repeat === "one") {
        void start(s.index, { autoplay: true });
        return;
      }
      let i = s.index + 1;
      if (i >= s.queue.length) {
        if (s.repeat === "all" || !auto) i = 0;
        else {
          // End of the queue: stop at the start of the last track.
          const t = current();
          if (t?.source === "spotify") {
            connectStop();
            void connectPause();
          } else engine.pause();
          set({ status: "paused", position: 0 });
          if (t?.source === "local") engine.seek(0);
          return;
        }
      }
      void start(i, { autoplay: true });
      persist();
    },

    prev: () => {
      const s = get();
      if (!s.queue.length) return;
      if (s.position > 3) {
        s.seek(0);
        return;
      }
      const i = s.index - 1 < 0 ? (s.repeat === "all" ? s.queue.length - 1 : 0) : s.index - 1;
      void start(i, { autoplay: true });
      persist();
    },

    seek: (sec) => {
      const t = current();
      if (!t) return;
      const d = get().duration || t.duration;
      const target = Math.max(0, Math.min(sec, d - 0.25));
      set({ position: target, posAt: performance.now() });
      if (t.source === "local") {
        if (!engine.current.src) void start(get().index, { autoplay: false, startAt: target });
        else engine.seek(target);
      } else if (isConnectActive()) void connectSeek(target).catch((e) => toast(errorText(e), "error"));
      persist();
    },

    seekBy: (delta) => get().seek(get().position + delta),

    setVolume: (v) => {
      const vol = Math.max(0, Math.min(1, v));
      engine.setVolume(vol);
      if (current()?.source === "spotify") connectVolume(vol);
      set({ volume: vol, muted: vol === 0 ? get().muted : false });
      engine.setMuted(vol === 0 ? get().muted : false);
      persist();
    },

    toggleMute: () => {
      const muted = !get().muted;
      engine.setMuted(muted);
      if (current()?.source === "spotify") connectVolume(muted ? 0 : get().volume);
      set({ muted });
      persist();
    },

    toggleShuffle: () => {
      const s = get();
      const cur = current();
      if (!s.shuffle) {
        const q = cur ? shuffled(s.queue, cur) : shuffled(s.queue);
        set({ shuffle: true, original: s.queue, queue: q, index: cur ? 0 : -1 });
      } else {
        const base = s.original ?? s.queue;
        const extras = s.queue.filter((t) => !base.includes(t));
        const q = [...base, ...extras];
        set({ shuffle: false, original: null, queue: q, index: cur ? Math.max(0, q.indexOf(cur)) : -1 });
      }
      persist();
    },

    cycleRepeat: () => {
      const order: RepeatMode[] = ["off", "all", "one"];
      set({ repeat: order[(order.indexOf(get().repeat) + 1) % 3] });
      persist();
    },

    enqueue: (tracks) => {
      if (!tracks.length) return;
      const s = get();
      const copies = tracks.map((t) => ({ ...t }));
      set({ queue: [...s.queue, ...copies], original: s.original ? [...s.original, ...copies] : null });
      toast(tracks.length === 1 ? `Added “${tracks[0].title}” to the queue` : `Added ${tracks.length} songs to the queue`);
      if (s.index < 0) void start(0, { autoplay: true });
      persist();
    },

    playNext: (tracks) => {
      if (!tracks.length) return;
      const s = get();
      const copies = tracks.map((t) => ({ ...t }));
      const q = [...s.queue];
      q.splice(s.index + 1, 0, ...copies);
      set({ queue: q, original: s.original ? [...s.original, ...copies] : null });
      toast(tracks.length === 1 ? `“${tracks[0].title}” plays next` : `${tracks.length} songs play next`);
      if (s.index < 0) void start(0, { autoplay: true });
      persist();
    },

    removeAt: (i) => {
      const s = get();
      if (i === s.index || i < 0 || i >= s.queue.length) return;
      const removed = s.queue[i];
      const q = s.queue.filter((_, k) => k !== i);
      set({ queue: q, index: i < s.index ? s.index - 1 : s.index, original: s.original?.filter((t) => t !== removed) ?? null });
      persist();
    },

    move: (from, to) => {
      const s = get();
      if (from === to || from < 0 || to < 0 || from >= s.queue.length || to >= s.queue.length) return;
      const q = [...s.queue];
      const [item] = q.splice(from, 1);
      q.splice(to, 0, item);
      const cur = current();
      set({ queue: q, index: cur ? q.indexOf(cur) : s.index });
      persist();
    },

    clearUpcoming: () => {
      const s = get();
      const kept = s.queue.slice(0, s.index + 1);
      set({ queue: kept, original: s.original ? s.original.filter((t) => kept.includes(t)) : null });
      persist();
    },

    replaceUpcoming: (items) => {
      const s = get();
      const head = s.queue.slice(0, s.index + 1);
      const tail = s.queue.slice(s.index + 1 + items.length);
      set({ queue: [...head, ...items, ...tail] });
      persist();
    },

    jump: (i) => {
      if (i < 0 || i >= get().queue.length) return;
      void start(i, { autoplay: true });
      persist();
    },

    restore: async () => {
      try {
        const all = await api.settingsAll();
        const saved = all["player.session"] as
          | { queue: PlayableTrack[]; original: PlayableTrack[] | null; index: number; position: number; volume: number; muted: boolean; shuffle: boolean; repeat: RepeatMode }
          | undefined;
        if (!saved) {
          engine.setVolume(get().volume);
          return;
        }
        const lib = useLibrary.getState().byId;
        const refresh = (t: PlayableTrack): PlayableTrack | null => {
          if (t.source !== "local") return t;
          const lt = t.localId != null ? lib.get(t.localId) : undefined;
          return lt ? localToPlayable(lt) : null;
        };
        const cur = saved.queue[saved.index];
        const queue = saved.queue.map(refresh).filter((t): t is PlayableTrack => !!t);
        const original = saved.original?.map(refresh).filter((t): t is PlayableTrack => !!t) ?? null;
        // Re-link shuffled copies to the original list items by key so un-shuffle works.
        const byKey = new Map(original?.map((t) => [t.key, t]) ?? []);
        const linkedQueue = original ? queue.map((t) => byKey.get(t.key) ?? t) : queue;
        let index = cur ? linkedQueue.findIndex((t) => t.key === cur.key) : -1;
        if (index < 0 && linkedQueue.length) index = 0;
        engine.setVolume(saved.volume ?? 0.8);
        engine.setMuted(!!saved.muted);
        set({
          queue: linkedQueue,
          original,
          index,
          volume: saved.volume ?? 0.8,
          muted: !!saved.muted,
          shuffle: !!saved.shuffle && !!original,
          repeat: saved.repeat ?? "off",
          position: index >= 0 && cur && linkedQueue[index]?.key === cur.key ? saved.position : 0,
          status: index >= 0 ? "paused" : "idle",
        });
        const t = linkedQueue[index];
        if (t && useSettings.getState().resumeOnStartup) {
          set({ duration: t.duration });
          if (t.source === "local") {
            const url = fileUrl(t.path);
            if (url) await engine.load(url, { autoplay: false, startAt: get().position });
          }
        } else if (!useSettings.getState().resumeOnStartup) {
          set({ position: 0 });
        }
      } finally {
        set({ restored: true });
      }
    },
  };
});

export const currentTrack = (s: PlayerState) => s.queue[s.index] ?? null;
