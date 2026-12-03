import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLibrary } from "@/stores/library";
import { useSpotify } from "@/stores/spotify";
import { usePlaylists } from "@/stores/playlists";
import { useUi } from "@/stores/ui";
import { usePlayer } from "@/stores/player";
import { api, errorText } from "@/lib/ipc";
import { groupAlbums, groupArtists, searchTracks, suggestions } from "@/lib/libraryViews";
import { localTrackMenu, playLocal, spotifyTrackMenu } from "@/lib/trackActions";
import { spotify, pickImage, toPlayable } from "@/spotify/api";
import type { SpAlbumRef, SpArtist, SpPlaylist } from "@/spotify/types";
import type { PlayableTrack } from "@/types";
import { TrackList, type TrackRow } from "@/components/TrackList";
import { MediaCard, Shelf } from "@/components/MediaCard";
import { Icon } from "@/components/Icon";
import { localToPlayable } from "@/stores/player";

type Filter = "all" | "songs" | "artists" | "albums" | "playlists" | "local" | "spotify";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "songs", label: "Songs" },
  { id: "artists", label: "Artists" },
  { id: "albums", label: "Albums" },
  { id: "playlists", label: "Playlists" },
  { id: "local", label: "Local only" },
  { id: "spotify", label: "Spotify only" },
];

interface SpResults {
  tracks: PlayableTrack[];
  artists: SpArtist[];
  albums: SpAlbumRef[];
  playlists: SpPlaylist[];
}

export function Search() {
  const tracks = useLibrary((s) => s.tracks);
  const localPlaylists = usePlaylists((s) => s.playlists);
  const connected = useSpotify((s) => s.status === "connected");
  const navigate = useUi((s) => s.navigate);
  const playTracks = usePlayer((s) => s.playTracks);
  const initial = useUi((s) => (s.route.name === "search" ? s.route.q ?? "" : ""));

  const [q, setQ] = useState(initial);
  const [debounced, setDebounced] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [history, setHistory] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);
  const [sp, setSp] = useState<SpResults | null>(null);
  const [spError, setSpError] = useState<string | null>(null);
  const [spLoading, setSpLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    void api.searchHistory().then(setHistory).catch(() => undefined);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 280);
    return () => clearTimeout(t);
  }, [q]);

  // Remember searches that the user lingered on.
  useEffect(() => {
    if (debounced.length < 2) return;
    const t = setTimeout(() => {
      void api.searchHistoryAdd(debounced).then(() => api.searchHistory().then(setHistory)).catch(() => undefined);
    }, 1500);
    return () => clearTimeout(t);
  }, [debounced]);

  useEffect(() => {
    if (!connected || debounced.length < 2 || filter === "local") {
      setSp(null);
      return;
    }
    let alive = true;
    setSpLoading(true);
    setSpError(null);
    spotify
      .search(debounced)
      .then((r) => {
        if (!alive) return;
        setSp({
          tracks: (r.tracks?.items ?? []).filter(Boolean).map((t) => toPlayable(t)),
          artists: (r.artists?.items ?? []).filter(Boolean),
          albums: (r.albums?.items ?? []).filter(Boolean),
          playlists: (r.playlists?.items ?? []).filter((p): p is SpPlaylist => !!p),
        });
      })
      .catch((e) => alive && setSpError(errorText(e)))
      .finally(() => alive && setSpLoading(false));
    return () => {
      alive = false;
    };
  }, [debounced, connected, filter]);

  const local = useMemo(() => {
    if (debounced.length < 1 || filter === "spotify") return null;
    const songs = searchTracks(tracks, debounced);
    const ql = debounced.toLowerCase();
    return {
      songs,
      artists: groupArtists(songs).filter((a) => a.name.toLowerCase().includes(ql)).slice(0, 12),
      albums: groupAlbums(songs).filter((a) => a.title.toLowerCase().includes(ql) || a.artist.toLowerCase().includes(ql)).slice(0, 12),
      playlists: localPlaylists.filter((p) => p.name.toLowerCase().includes(ql)),
    };
  }, [debounced, tracks, localPlaylists, filter]);

  const sugg = useMemo(() => suggestions(tracks, history, q), [tracks, history, q]);
  const show = (f: Filter) => filter === "all" || filter === f || ((filter === "local" || filter === "spotify") && f !== "local" && f !== "spotify");

  const localRows: TrackRow[] = (local?.songs ?? []).map((t) => ({ track: localToPlayable(t), local: t }));
  const spRows: TrackRow[] = (sp?.tracks ?? []).map((t) => ({ track: t }));
  const showSp = filter !== "local" && connected;
  const nothing = debounced && !local?.songs.length && !local?.playlists.length && !sp?.tracks.length && !sp?.artists.length && !spLoading;

  return (
    <div className="pt-2">
      <div className="relative mb-4">
        <div className="relative">
          <Icon name="search" size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-ocean" />
          <input
            ref={input}
            className="field h-12 pl-12 pr-12 text-[15px]"
            placeholder={connected ? "Search your library and Spotify…" : "Search your library…"}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setFocused(true);
            }}
            // The page focuses the field so you can type straight away, but the
            // recent-searches list only opens when you click into it or type.
            onMouseDown={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                if (focused) setFocused(false);
                else setQ("");
              }
            }}
            aria-label="Search"
          />
          {q && (
            <button className="icon-btn absolute right-3 top-1/2 -translate-y-1/2" onClick={() => { setQ(""); input.current?.focus(); }} aria-label="Clear search">
              <Icon name="close" size={14} />
            </button>
          )}
        </div>
        <AnimatePresence>
          {focused && sugg.length > 0 && (
            <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute inset-x-0 top-[56px] z-40 rounded-2xl py-2"
              style={{
                background: "rgb(var(--surface))",
                border: "1px solid rgb(var(--sky))",
                boxShadow: "0 14px 30px -12px rgb(var(--navy) / .45), inset 0 1px 0 rgb(255 255 255 / .6)",
              }}
            >
              {!q && <div className="px-4 pb-1 text-[10.5px] font-bold uppercase tracking-[0.18em] opacity-60">Recent searches</div>}
              {sugg.map((s) => (
                <div key={s} className="group flex items-center gap-3 px-4 py-1.5 hover:bg-sky/30">
                  <Icon name={history.includes(s) ? "clock" : "search"} size={14} className="opacity-60" />
                  <button className="flex-1 truncate text-left text-[13px]" onMouseDown={() => { setQ(s); setDebounced(s); }}>{s}</button>
                  {history.includes(s) && (
                    <button className="icon-btn h-6 w-6 opacity-0 group-hover:opacity-100" aria-label={`Remove ${s} from history`} onMouseDown={async (e) => { e.preventDefault(); await api.searchHistoryRemove(s); setHistory(await api.searchHistory()); }}>
                      <Icon name="close" size={11} />
                    </button>
                  )}
                </div>
              ))}
              {!q && history.length > 0 && (
                <button className="mx-4 mb-0.5 mt-2 text-[12px] font-bold text-ocean hover:underline" onMouseDown={async (e) => { e.preventDefault(); await api.searchHistoryClear(); setHistory([]); }}>
                  Clear search history
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="mb-6 flex flex-wrap gap-2" role="tablist">
        {FILTERS.filter((f) => connected || f.id !== "spotify").map((f) => (
          <button key={f.id} className="chip" role="tab" aria-selected={filter === f.id} data-active={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
      </div>

      {!debounced && (
        <BrowseGrid onPick={(s) => { setQ(s); setDebounced(s); }} />
      )}

      {nothing && <p className="muted py-10 text-center text-[14px]">No results for “{debounced}”. Try a different spelling or fewer words.</p>}

      {debounced && local && show("songs") && local.songs.length > 0 && (
        <section className="mb-8">
          <h2 className="section-title mb-2 px-1">Songs in your library</h2>
          <div className="panel p-2">
            <TrackList rows={localRows.slice(0, filter === "songs" || filter === "local" ? 500 : 8)} onPlay={(i) => playLocal(local.songs, i)} menu={(rows) => localTrackMenu(rows.map((r) => r.local!))} />
          </div>
        </section>
      )}

      {showSp && show("songs") && (spRows.length > 0 || spLoading || spError) && (
        <section className="mb-8">
          <h2 className="section-title mb-2 flex items-center gap-2 px-1"><Icon name="spotify" size={18} className="text-emerald-600" /> Songs on Spotify</h2>
          <div className="panel p-2">
            {spLoading && !spRows.length ? <div className="skeleton m-2 h-40 rounded-xl" /> : spError ? <p className="muted p-4">{spError}</p> : (
              <TrackList rows={spRows} onPlay={(i) => playTracks(sp!.tracks, i)} menu={(rows) => spotifyTrackMenu(rows[0].track)} />
            )}
          </div>
          <p className="muted mt-1 px-1 text-[11px]">Spotify returns up to 10 results per type for apps in development mode.</p>
        </section>
      )}

      {debounced && show("artists") && ((local?.artists.length ?? 0) > 0 || (sp?.artists.length ?? 0) > 0) && (
        <Shelf title="Artists" min={150}>
          {local?.artists.map((a) => <MediaCard key={a.name} round title={a.name} subtitle={`${a.trackCount} local songs`} artwork={a.artwork} onOpen={() => navigate({ name: "artist", artist: a.name })} />)}
          {showSp && sp?.artists.map((a) => <MediaCard key={a.id} round title={a.name} subtitle="Spotify artist" artwork={pickImage(a.images)} onOpen={() => navigate({ name: "spotify-artist", id: a.id })} />)}
        </Shelf>
      )}

      {debounced && show("albums") && ((local?.albums.length ?? 0) > 0 || (sp?.albums.length ?? 0) > 0) && (
        <Shelf title="Albums">
          {local?.albums.map((a) => <MediaCard key={a.key} title={a.title} subtitle={a.artist} artwork={a.artwork} onOpen={() => navigate({ name: "album", artist: a.artist, album: a.title })} onPlay={() => playLocal(a.tracks, 0)} />)}
          {showSp && sp?.albums.map((a) => <MediaCard key={a.id} title={a.name} subtitle={`${a.artists.map((x) => x.name).join(", ")} · Spotify`} artwork={pickImage(a.images)} onOpen={() => navigate({ name: "spotify-album", id: a.id })} />)}
        </Shelf>
      )}

      {debounced && show("playlists") && ((local?.playlists.length ?? 0) > 0 || (sp?.playlists.length ?? 0) > 0) && (
        <Shelf title="Playlists">
          {local?.playlists.map((p) => <MediaCard key={p.id} title={p.name} subtitle={`${p.trackCount} songs`} artwork={p.artwork} mosaic={p.mosaic} onOpen={() => navigate({ name: "playlist", id: p.id })} />)}
          {showSp && sp?.playlists.map((p) => <MediaCard key={p.id} title={p.name} subtitle={`By ${p.owner.display_name ?? "Spotify"}`} artwork={pickImage(p.images)} onOpen={() => navigate({ name: "spotify-playlist", id: p.id })} />)}
        </Shelf>
      )}

      {debounced && filter !== "local" && !connected && (
        <p className="muted mt-4 text-center text-[12.5px]">
          Connect Spotify in <button className="font-bold text-ocean hover:underline" onClick={() => navigate({ name: "settings", section: "spotify" })}>Settings</button> to search its catalog too.
        </p>
      )}
    </div>
  );
}

const TILES = [
  { label: "Synthwave", hue: 200 }, { label: "Lo-fi", hue: 190 }, { label: "Trance", hue: 210 }, { label: "Pop", hue: 195 },
  { label: "Ambient", hue: 185 }, { label: "Drum & Bass", hue: 205 }, { label: "R&B", hue: 215 }, { label: "Rock", hue: 220 },
];

function BrowseGrid({ onPick }: { onPick: (s: string) => void }) {
  const tracks = useLibrary((s) => s.tracks);
  const genres = useMemo(() => {
    const g = new Map<string, number>();
    for (const t of tracks) if (t.genre) g.set(t.genre, (g.get(t.genre) ?? 0) + 1);
    return [...g.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label], i) => ({ label, hue: 185 + i * 5 }));
  }, [tracks]);
  const tiles = genres.length >= 4 ? genres : TILES;
  return (
    <section>
      <h2 className="section-title mb-3 px-1">Browse by vibe</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((t) => (
          <motion.button
            key={t.label}
            whileHover={{ y: -3, rotate: -0.5 }}
            onClick={() => onPick(t.label)}
            className="relative h-28 overflow-hidden rounded-2xl p-4 text-left text-white"
            style={{
              background: `linear-gradient(160deg, hsl(${t.hue} 85% 78%), hsl(${t.hue} 62% 52%) 60%, hsl(${t.hue + 8} 50% 32%))`,
              border: "1px solid rgba(255,255,255,.6)",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,.7), 0 10px 20px -12px rgb(var(--navy) / .6)",
            }}
          >
            <div className="absolute inset-x-0 top-0 h-1/2" style={{ background: "linear-gradient(180deg, rgba(255,255,255,.4), transparent)" }} />
            <span className="font-brand relative text-[17px] font-bold drop-shadow">{t.label}</span>
            <Icon name="disc" size={64} className="absolute -bottom-3 -right-3 rotate-12 opacity-40" />
          </motion.button>
        ))}
      </div>
    </section>
  );
}
