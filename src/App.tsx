import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { useUi } from "@/stores/ui";
import { useSettings } from "@/stores/settings";
import { useLibrary } from "@/stores/library";
import { usePlaylists } from "@/stores/playlists";
import { useHistory } from "@/stores/history";
import { useSpotify } from "@/stores/spotify";
import { usePlayer } from "@/stores/player";
import { TitleBar } from "@/layout/TitleBar";
import { Sidebar } from "@/layout/Sidebar";
import { PlayerBar } from "@/layout/PlayerBar";
import { QueuePanel } from "@/layout/QueuePanel";
import { LyricsPanel } from "@/layout/LyricsPanel";
import { MiniPlayer } from "@/layout/MiniPlayer";
import { ScrollContext } from "@/components/ScrollContext";
import { Toasts } from "@/components/Toasts";
import { ContextMenu } from "@/components/ContextMenu";
import { ModalHost } from "@/components/Modals";
import { LogoOrb, Wordmark } from "@/components/Logo";
import { Home } from "@/pages/Home";
import { Search } from "@/pages/Search";
import { Library } from "@/pages/Library";
import { Liked } from "@/pages/Liked";
import { Recent } from "@/pages/Recent";
import { Playlists, PlaylistDetail } from "@/pages/Playlists";
import { AlbumPage, ArtistPage, MixPage } from "@/pages/Collections";
import { SpotifyAlbumPage, SpotifyArtistPage, SpotifyPlaylistPage } from "@/pages/SpotifyPages";
import { Settings } from "@/pages/Settings";
import { NowPlaying } from "@/pages/NowPlaying";
import { PageBoundary, PageLoading } from "@/components/PageBoundary";
import { Ambient } from "@/components/Ambient";
import {
  useDropImport, useEqSync, useGlobalShortcuts, useKeyboard, useMediaSession, useMiniWindow, useTheme, useTrackNotifications,
} from "@/hooks/useAppEffects";
import type { Route } from "@/types";

function Page({ route }: { route: Route }) {
  switch (route.name) {
    case "home": return <Home />;
    case "search": return <Search />;
    case "library": return <Library />;
    case "liked": return <Liked />;
    case "recent": return <Recent />;
    case "playlists": return <Playlists />;
    case "playlist": return <PlaylistDetail id={route.id} />;
    case "mix": return <MixPage id={route.id} />;
    case "album": return <AlbumPage artist={route.artist} album={route.album} />;
    case "artist": return <ArtistPage artist={route.artist} />;
    case "spotify-playlist": return <SpotifyPlaylistPage id={route.id} />;
    case "spotify-album": return <SpotifyAlbumPage id={route.id} />;
    case "spotify-artist": return <SpotifyArtistPage id={route.id} />;
    case "settings": return <Settings />;
    case "now-playing": return <NowPlaying />;
  }
}

function useBoot() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Each step is allowed to fail or run slow without keeping the window on the splash.
    const soft = (p: Promise<unknown>, ms = 4000) =>
      Promise.race([p.catch((e) => console.error("[AERØ] boot step failed", e)), new Promise((r) => setTimeout(r, ms))]);
    void (async () => {
      try {
        await soft(useSettings.getState().load());
        await soft(Promise.all([useLibrary.getState().load(), useLibrary.getState().loadFolders(), usePlaylists.getState().load(), useHistory.getState().load()]), 8000);
        await soft(usePlayer.getState().restore());
      } finally {
        setReady(true);
        void useSpotify.getState().init();
      }
    })();
  }, []);
  return ready;
}

function Splash() {
  return (
    <motion.div className="desktop fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4" exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
      <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 3, ease: "linear" }}><LogoOrb size={84} /></motion.div>
      <Wordmark className="text-[34px]" />
      <div className="h-1.5 w-40 overflow-hidden rounded-full bg-white/70"><div className="skeleton h-full w-full" /></div>
    </motion.div>
  );
}

export default function App() {
  const ready = useBoot();
  const route = useUi((s) => s.route);
  const routeKey = JSON.stringify(route);
  const mini = useUi((s) => s.mini);
  const reduce = useSettings((s) => s.reduceMotion);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null);

  useTheme();
  useEqSync();
  useKeyboard();
  useGlobalShortcuts();
  useMediaSession();
  useTrackNotifications();
  useMiniWindow();
  useDropImport();

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [routeKey]);

  // Block the browser's own context menu except in text fields.
  useEffect(() => {
    const h = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName !== "INPUT" && t.tagName !== "TEXTAREA") e.preventDefault();
    };
    window.addEventListener("contextmenu", h);
    return () => window.removeEventListener("contextmenu", h);
  }, []);

  return (
    <MotionConfig reducedMotion={reduce ? "always" : "user"}>
      <AnimatePresence>{!ready && <Splash key="splash" />}</AnimatePresence>
      {mini ? (
        <MiniPlayer />
      ) : (
        <div className="desktop flex h-full flex-col">
          <Ambient />
          <div className="pinstripe pointer-events-none fixed inset-0" />
          <TitleBar />
          <div className="relative flex min-h-0 flex-1 p-2">
            <Sidebar />
            <main className="panel ml-2 flex min-w-0 flex-1 flex-col overflow-hidden">
              <div
                ref={(el) => {
                  (scrollRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
                  if (el !== scrollEl) setScrollEl(el);
                }}
                className="scroll-area relative min-h-0 flex-1 px-6 pb-10 pt-4"
              >
                <ScrollContext.Provider value={scrollEl}>
                  {/* The new page mounts immediately and fades in. There's no exit
                      animation to wait on, so a page can never be left blank. */}
                  <motion.div
                    key={routeKey}
                    initial={{ opacity: 0.4, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.14, ease: "easeOut" }}
                    className={route.name === "now-playing" ? "h-full" : ""}
                  >
                    <PageBoundary key={routeKey}>
                      {ready ? <Page route={route} /> : <PageLoading />}
                    </PageBoundary>
                  </motion.div>
                </ScrollContext.Provider>
              </div>
            </main>
            <QueuePanel />
            <LyricsPanel />
          </div>
          <PlayerBar />
        </div>
      )}
      <Toasts />
      <ContextMenu />
      <ModalHost />
    </MotionConfig>
  );
}
