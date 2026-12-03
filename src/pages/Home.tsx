import { useMemo } from "react";
import { motion } from "framer-motion";
import { useLibrary } from "@/stores/library";
import { useHistory } from "@/stores/history";
import { usePlaylists } from "@/stores/playlists";
import { useSpotify } from "@/stores/spotify";
import { useShallow } from "zustand/react/shallow";
import { useSettings } from "@/stores/settings";
import { useUi } from "@/stores/ui";
import { usePlayer, localToPlayable } from "@/stores/player";
import { buildMixes, dailyPick, favoriteArtists, groupAlbums } from "@/lib/libraryViews";
import { greeting, relativeTime } from "@/lib/format";
import { playLocal, localTrackMenu } from "@/lib/trackActions";
import { importFilesFlow, importFolderFlow } from "@/lib/importActions";
import { spotify, pickImage, toPlayable } from "@/spotify/api";
import { useAsync } from "@/hooks/useAsync";
import type { PlayableTrack } from "@/types";
import { EmptyState, MediaCard, Shelf } from "@/components/MediaCard";
import { Cover, Mosaic } from "@/components/Cover";
import { Icon } from "@/components/Icon";
import { Visualizer } from "@/components/Visualizer";

function QuickTile({ title, art, onOpen, onPlay }: { title: string; art: React.ReactNode; onOpen: () => void; onPlay?: () => void }) {
  return (
    <motion.div
      whileHover={{ y: -2 }}
      className="group relative flex h-[60px] items-center gap-3 overflow-hidden rounded-xl pr-3"
      style={{ background: "linear-gradient(180deg, rgb(var(--surface) / .95), rgb(var(--ice) / .85))", border: "1px solid rgb(var(--silver))", boxShadow: "0 6px 16px -10px rgb(var(--navy) / .4)" }}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
    >
      {art}
      <span className="min-w-0 flex-1 truncate text-[13px] font-bold">{title}</span>
      {onPlay && (
        <button
          className="orb flex h-9 w-9 shrink-0 items-center justify-center text-white opacity-0 transition-opacity group-hover:opacity-100"
          onClick={(e) => { e.stopPropagation(); onPlay(); }}
          aria-label={`Play ${title}`}
        >
          <Icon name="play" size={16} className="ml-0.5" />
        </button>
      )}
    </motion.div>
  );
}

export function Home() {
  const tracks = useLibrary((s) => s.tracks);
  const loaded = useLibrary((s) => s.loaded);
  const history = useHistory((s) => s.entries);
  const playlists = usePlaylists((s) => s.playlists);
  const sp = useSpotify(useShallow((s) => ({ status: s.status, profile: s.profile, playlists: s.playlists })));
  const userName = useSettings((s) => s.userName);
  const navigate = useUi((s) => s.navigate);
  const openMenu = useUi((s) => s.openMenu);
  const playTracks = usePlayer((s) => s.playTracks);

  const albums = useMemo(() => groupAlbums(tracks), [tracks]);
  const featured = useMemo(() => {
    const withArt = albums.filter((a) => a.artwork);
    return dailyPick(withArt.length >= 4 ? withArt : albums, 6);
  }, [albums]);
  const mixes = useMemo(() => buildMixes(tracks), [tracks]);
  const favArtists = useMemo(() => favoriteArtists(tracks, history, 6), [tracks, history]);
  const recentlyAdded = useMemo(() => [...tracks].sort((a, b) => b.addedAt - a.addedAt).slice(0, 8), [tracks]);
  const recent = useMemo(() => {
    const seen = new Set<string>();
    return history.filter((h) => {
      const k = `${h.source}:${h.trackId ?? h.uri}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 6);
  }, [history]);

  const connected = sp.status === "connected";
  const top = useAsync(async () => (connected ? (await spotify.topTracks()).items.map((t) => toPlayable(t)) : []), [connected]);
  const topArtists = useAsync(async () => (connected ? (await spotify.topArtists()).items : []), [connected]);

  const name = userName || sp.profile?.display_name || "";
  const liked = tracks.filter((t) => t.liked);

  const playHistory = (i: number) => {
    const h = recent[i];
    const items: PlayableTrack[] = recent
      .map((e): PlayableTrack | null => {
        if (e.source === "local") {
          const lt = e.trackId != null ? useLibrary.getState().byId.get(e.trackId) : undefined;
          return lt ? localToPlayable(lt) : null;
        }
        if (!e.uri) return null;
        return { key: `spotify:${e.uri}`, source: "spotify", uri: e.uri, spotifyId: e.uri.split(":").pop(), title: e.title, artist: e.artist, album: e.album ?? "", artwork: e.artwork, duration: e.duration ?? 0 };
      })
      .filter((t): t is PlayableTrack => !!t);
    const idx = items.findIndex((t) => t.title === h.title && t.artist === h.artist);
    playTracks(items, Math.max(0, idx));
  };

  if (loaded && !tracks.length && !connected) {
    return (
      <div className="pt-4">
        <Hero name={name} />
        <EmptyState icon="disc" title="Let's fill AERØ with music" body="Import a folder of MP3, FLAC, WAV, AAC or OGG files, or connect Spotify to browse your playlists and control playback.">
          <button className="gloss gloss-primary px-5 py-2" onClick={importFolderFlow}><Icon name="folder" size={16} /> Import folder</button>
          <button className="gloss px-5 py-2" onClick={importFilesFlow}><Icon name="file" size={16} /> Import files</button>
          <button className="gloss px-5 py-2" onClick={() => navigate({ name: "settings", section: "spotify" })}><Icon name="spotify" size={16} /> Connect Spotify</button>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="pt-2">
      <Hero name={name} />

      <div className="mb-8 grid grid-cols-2 gap-2.5 xl:grid-cols-3">
        <QuickTile
          title="Liked Songs"
          art={<div className="orb flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-none text-white" style={{ borderRadius: 0 }}><Icon name="heartFill" size={24} /></div>}
          onOpen={() => navigate({ name: "liked" })}
          onPlay={liked.length ? () => playLocal(liked, 0) : undefined}
        />
        {playlists.slice(0, 3).map((p) => (
          <QuickTile
            key={p.id}
            title={p.name}
            art={p.artwork ? <Cover src={p.artwork} seed={p.name} size={60} rounded="rounded-none" /> : <Mosaic images={p.mosaic} seed={p.name} size={60} rounded="rounded-none" />}
            onOpen={() => navigate({ name: "playlist", id: p.id })}
          />
        ))}
        {mixes.slice(0, 5 - Math.min(3, playlists.length)).map((m) => (
          <QuickTile
            key={m.id}
            title={m.title}
            art={<Mosaic images={m.artwork} seed={m.title} size={60} rounded="rounded-none" />}
            onOpen={() => navigate({ name: "mix", id: m.id })}
            onPlay={() => playLocal(m.tracks, 0)}
          />
        ))}
      </div>

      {recent.length > 0 && (
        <Shelf title="Recently played" action={<button className="text-[12px] font-bold text-ocean hover:underline" onClick={() => navigate({ name: "recent" })}>Show all</button>}>
          {recent.map((h, i) => (
            <MediaCard key={h.id ?? i} title={h.title} subtitle={`${h.artist} · ${relativeTime(h.playedAt ?? Date.now())}`} artwork={h.artwork} onOpen={() => playHistory(i)} onPlay={() => playHistory(i)} />
          ))}
        </Shelf>
      )}

      {featured.length > 0 && (
        <Shelf title="Featured albums">
          {featured.map((a) => (
            <MediaCard
              key={a.key}
              title={a.title}
              subtitle={`${a.artist}${a.year ? ` · ${a.year}` : ""}`}
              artwork={a.artwork}
              onOpen={() => navigate({ name: "album", artist: a.artist, album: a.title })}
              onPlay={() => playLocal(a.tracks, 0)}
            />
          ))}
        </Shelf>
      )}

      {(mixes.length > 0 || sp.playlists.length > 0) && (
        <Shelf title="Recommended playlists">
          {mixes.map((m) => (
            <MediaCard key={m.id} title={m.title} subtitle={m.subtitle} mosaic={m.artwork} onOpen={() => navigate({ name: "mix", id: m.id })} onPlay={() => playLocal(m.tracks, 0)}
              badge={<span className="rounded-full bg-white/85 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-ocean">AERØ Mix</span>} />
          ))}
          {sp.playlists.slice(0, Math.max(0, 6 - mixes.length)).map((p) => (
            <MediaCard key={p.id} title={p.name} subtitle={`Spotify · ${p.owner.display_name ?? ""}`} artwork={pickImage(p.images)} onOpen={() => navigate({ name: "spotify-playlist", id: p.id })} />
          ))}
        </Shelf>
      )}

      {(favArtists.length > 0 || (topArtists.data?.length ?? 0) > 0) && (
        <Shelf title="Favorite artists" min={150}>
          {favArtists.map((a) => (
            <MediaCard key={a.name} round title={a.name} subtitle={`${a.trackCount} songs`} artwork={a.artwork} onOpen={() => navigate({ name: "artist", artist: a.name })} />
          ))}
          {(topArtists.data ?? []).slice(0, Math.max(0, 6 - favArtists.length)).map((a) => (
            <MediaCard key={a.id} round title={a.name} subtitle="Spotify artist" artwork={pickImage(a.images)} onOpen={() => navigate({ name: "spotify-artist", id: a.id })} />
          ))}
        </Shelf>
      )}

      {recentlyAdded.length > 0 && (
        <section className="mb-8">
          <h2 className="section-title mb-3 px-1">Recently added</h2>
          <div className="panel grid grid-cols-1 gap-x-4 p-2 lg:grid-cols-2">
            {recentlyAdded.map((t, i) => (
              <div
                key={t.id}
                className="row group"
                style={{ gridTemplateColumns: "44px minmax(0,1fr) auto" }}
                onDoubleClick={() => playLocal(recentlyAdded, i)}
                onContextMenu={(e) => { e.preventDefault(); openMenu(e.clientX, e.clientY, localTrackMenu([t])); }}
              >
                <Cover src={t.artwork} seed={t.album} size={40} rounded="rounded-md" />
                <div className="min-w-0">
                  <div className="truncate font-semibold">{t.title}</div>
                  <div className="muted truncate text-[12px]">{t.artist} · {relativeTime(t.addedAt)}</div>
                </div>
                <button className="icon-btn opacity-0 group-hover:opacity-100" onClick={() => playLocal(recentlyAdded, i)} aria-label={`Play ${t.title}`}><Icon name="play" size={16} /></button>
              </div>
            ))}
          </div>
        </section>
      )}

      {connected && (top.data?.length ?? 0) > 0 && (
        <Shelf title="Your Spotify top tracks">
          {top.data!.slice(0, 6).map((t, i) => (
            <MediaCard key={t.key} title={t.title} subtitle={t.artist} artwork={t.artwork} onOpen={() => playTracks(top.data!, i)} onPlay={() => playTracks(top.data!, i)}
              badge={<Icon name="spotify" size={18} className="text-emerald-600 drop-shadow" />} />
          ))}
        </Shelf>
      )}
    </div>
  );
}

function Hero({ name }: { name: string }) {
  const now = usePlayer((s) => s.queue[s.index] ?? null);
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel relative mb-6 overflow-hidden px-7 py-6">
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(500px 200px at 90% 0%, rgb(var(--sky) / .6), transparent 70%), radial-gradient(400px 160px at 0% 120%, rgb(var(--baby)), transparent 70%)" }} />
      <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full opacity-60 spin-slow" style={{ background: "conic-gradient(from 0deg, rgb(var(--sky) / .0), rgb(var(--sky) / .5), rgb(var(--ocean) / .0))" }} />
      <div className="relative flex items-center justify-between gap-6">
        <div>
          <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.3em] text-ocean">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</div>
          <h1 className="font-brand text-[30px] font-bold leading-tight tracking-wide">
            {greeting()}{name ? <>, <span className="shine-text">{name}</span></> : ""}
          </h1>
          <p className="muted mt-1 text-[13.5px]">{now ? <>Now spinning <b>{now.title}</b> by {now.artist}.</> : "Your retro-futuristic media station is warmed up and ready."}</p>
        </div>
        <div className="lcd hidden h-[78px] w-[260px] shrink-0 p-2 lg:block">
          <Visualizer className="h-full w-full" bars={28} />
        </div>
      </div>
    </motion.section>
  );
}
