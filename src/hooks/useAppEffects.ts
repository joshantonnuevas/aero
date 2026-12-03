// App-wide side effects: theme, keyboard + global shortcuts, Windows media
// controls, notifications, mini-player window, drag-and-drop import, EQ.
import { useEffect, useRef } from "react";
import { engine } from "@/engine/AudioEngine";
import { isTauri } from "@/lib/ipc";
import { fileUrl } from "@/lib/media";
import { usePlayer } from "@/stores/player";
import { useSettings } from "@/stores/settings";
import { useUi } from "@/stores/ui";
import { GLOBAL_SHORTCUTS } from "./shortcutList";
import { useLibrary } from "@/stores/library";
import { useCurrentLike } from "./useCurrentLike";

export function useTheme() {
  const theme = useSettings((s) => s.theme);
  const reduce = useSettings((s) => s.reduceMotion);
  const ambient = useSettings((s) => s.ambient);
  useEffect(() => {
    document.documentElement.dataset.ambient = ambient && !reduce ? "on" : "off";
  }, [ambient, reduce]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle("reduce-motion", reduce);
  }, [theme, reduce]);

  // Freeze every CSS animation while the window is minimized or hidden, so
  // AERØ costs nothing in the background.
  useEffect(() => {
    const sync = () => (document.documentElement.dataset.anim = document.hidden ? "paused" : "running");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
}

export function useEqSync() {
  const gains = useSettings((s) => s.eqGains);
  const enabled = useSettings((s) => s.eqEnabled);
  useEffect(() => engine.setEq(gains, enabled), [gains, enabled]);
}

const isTyping = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement;
  return t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
};

export function useKeyboard() {
  const like = useCurrentLike();
  const likeRef = useRef(like);
  likeRef.current = like;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const p = usePlayer.getState();
      const ui = useUi.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        ui.navigate({ name: "search" });
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "m") {
        e.preventDefault();
        ui.setMini(!ui.mini);
        return;
      }
      if (e.altKey && e.key === "ArrowLeft") return ui.goBack();
      if (e.altKey && e.key === "ArrowRight") return ui.goForward();
      if (isTyping(e) || ui.modal) return;
      if ((e.target as HTMLElement).getAttribute("role") === "slider") return;
      switch (e.key) {
        case " ":
          e.preventDefault();
          p.togglePlay();
          break;
        case "ArrowRight":
          e.preventDefault();
          if (e.ctrlKey) p.next();
          else p.seekBy(5);
          break;
        case "ArrowLeft":
          e.preventDefault();
          if (e.ctrlKey) p.prev();
          else p.seekBy(-5);
          break;
        case "ArrowUp":
          e.preventDefault();
          p.setVolume(p.volume + 0.05);
          break;
        case "ArrowDown":
          e.preventDefault();
          p.setVolume(p.volume - 0.05);
          break;
        default:
          if (e.ctrlKey || e.altKey || e.metaKey) return;
          switch (e.key.toLowerCase()) {
            case "m": p.toggleMute(); break;
            case "s": p.toggleShuffle(); break;
            case "r": p.cycleRepeat(); break;
            case "l": void likeRef.current.toggle(); break;
            case "q": ui.toggleQueue(); break;
            case "y": ui.toggleLyrics(); break;
            case "?": ui.openModal({ type: "shortcuts" }); break;
          }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export function useGlobalShortcuts() {
  const enabled = useSettings((s) => s.globalShortcuts);
  const loaded = useSettings((s) => s.loaded);
  useEffect(() => {
    if (!isTauri || !loaded) return;
    let cancelled = false;
    const keys = GLOBAL_SHORTCUTS.map((g) => g.accel);
    (async () => {
      const gs = await import("@tauri-apps/plugin-global-shortcut");
      // Also clear the old Ctrl+Alt+Space binding from earlier versions.
      await gs.unregister([...keys, "CommandOrControl+Alt+Space"]).catch(() => undefined);
      if (!enabled || cancelled) return;
      // Register one at a time: a key another app already owns is skipped
      // quietly (and listed in Settings) instead of failing the whole set.
      const taken: string[] = [];
      for (const g of GLOBAL_SHORTCUTS) {
        if (cancelled) return;
        try {
          await gs.register(g.accel, (ev) => {
            if (ev.state !== "Pressed") return;
            const p = usePlayer.getState();
            if (g.action === "toggle") p.togglePlay();
            else if (g.action === "next") p.next();
            else if (g.action === "prev") p.prev();
            else if (g.action === "up") p.setVolume(p.volume + 0.05);
            else p.setVolume(p.volume - 0.05);
          });
        } catch {
          taken.push(g.label);
        }
      }
      if (!cancelled) useUi.getState().setTakenShortcuts(taken);
    })();
    return () => {
      cancelled = true;
      if (isTauri) void import("@tauri-apps/plugin-global-shortcut").then((gs) => gs.unregister(keys)).catch(() => undefined);
    };
  }, [enabled, loaded]);
}

/** Windows media overlay + hardware media keys through the Media Session API (WebView2 → SMTC). */
export function useMediaSession() {
  const track = usePlayer((s) => s.queue[s.index] ?? null);
  const status = usePlayer((s) => s.status);
  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    const p = () => usePlayer.getState();
    ms.setActionHandler("play", () => void p().play());
    ms.setActionHandler("pause", () => p().pause());
    ms.setActionHandler("nexttrack", () => p().next());
    ms.setActionHandler("previoustrack", () => p().prev());
    ms.setActionHandler("seekto", (d) => d.seekTime != null && p().seek(d.seekTime));
    ms.setActionHandler("seekforward", () => p().seekBy(10));
    ms.setActionHandler("seekbackward", () => p().seekBy(-10));
  }, []);
  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    if (!track) {
      ms.metadata = null;
      return;
    }
    const art = fileUrl(track.artwork);
    ms.metadata = new MediaMetadata({ title: track.title, artist: track.artist, album: track.album, artwork: art ? [{ src: art, sizes: "512x512" }] : [] });
  }, [track?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (navigator.mediaSession) navigator.mediaSession.playbackState = status === "playing" ? "playing" : status === "idle" ? "none" : "paused";
  }, [status]);
}

export function useTrackNotifications() {
  const track = usePlayer((s) => s.queue[s.index] ?? null);
  const status = usePlayer((s) => s.status);
  const enabled = useSettings((s) => s.notifications);
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!isTauri || !enabled || !track || status !== "playing" || last.current === track.key) return;
    last.current = track.key;
    if (document.hasFocus()) return;
    void (async () => {
      const n = await import("@tauri-apps/plugin-notification");
      let ok = await n.isPermissionGranted();
      if (!ok) ok = (await n.requestPermission()) === "granted";
      if (ok) n.sendNotification({ title: track.title, body: `${track.artist}${track.album ? ` — ${track.album}` : ""}` });
    })().catch(() => undefined);
  }, [track?.key, status, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    document.title = track ? `${track.title} · ${track.artist} — AERØ` : "AERØ";
  }, [track?.key]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function useMiniWindow() {
  const mini = useUi((s) => s.mini);
  const onTop = useSettings((s) => s.miniAlwaysOnTop);
  const saved = useRef<{ w: number; h: number; max: boolean } | null>(null);
  useEffect(() => {
    if (!isTauri) return;
    void (async () => {
      const { getCurrentWindow, LogicalSize } = await import("@tauri-apps/api/window");
      const w = getCurrentWindow();
      if (mini) {
        const max = await w.isMaximized();
        const size = await w.innerSize();
        const scale = await w.scaleFactor();
        saved.current = { w: size.width / scale, h: size.height / scale, max };
        if (max) await w.toggleMaximize();
        await w.setMinSize(new LogicalSize(360, 150));
        await w.setSize(new LogicalSize(420, 168));
        await w.setAlwaysOnTop(onTop);
      } else if (saved.current) {
        await w.setAlwaysOnTop(false);
        await w.setMinSize(new LogicalSize(980, 640));
        await w.setSize(new LogicalSize(Math.max(980, saved.current.w), Math.max(640, saved.current.h)));
        if (saved.current.max) await w.toggleMaximize();
        saved.current = null;
      }
    })();
  }, [mini]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!isTauri || !mini) return;
    void import("@tauri-apps/api/window").then(({ getCurrentWindow }) => getCurrentWindow().setAlwaysOnTop(onTop));
  }, [onTop, mini]);
}

/** Drop audio files or folders onto the window to import them. */
export function useDropImport() {
  useEffect(() => {
    if (!isTauri) return;
    let unlisten: (() => void) | undefined;
    void import("@tauri-apps/api/webview").then(async ({ getCurrentWebview }) => {
      unlisten = await getCurrentWebview().onDragDropEvent(async (ev) => {
        if (ev.payload.type !== "drop" || !ev.payload.paths.length) return;
        const lib = useLibrary.getState();
        const paths = ev.payload.paths;
        const files = paths.filter((p) => /\.[a-z0-9]{2,5}$/i.test(p));
        const dirs = paths.filter((p) => !files.includes(p));
        for (const d of dirs) await lib.importFolder(d);
        if (files.length) await lib.importFiles(files);
      });
    });
    return () => unlisten?.();
  }, []);
}
