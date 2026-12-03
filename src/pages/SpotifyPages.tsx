import { useState } from "react";
import { usePlayer } from "@/stores/player";
import { useUi, toast } from "@/stores/ui";
import { useSpotify } from "@/stores/spotify";
import { useAsync } from "@/hooks/useAsync";
import { spotify, pickImage, toPlayable } from "@/spotify/api";
import { spotifyTrackMenu } from "@/lib/trackActions";
import { errorText, isTauri } from "@/lib/ipc";
import { formatDuration, plural } from "@/lib/format";
import type { PlayableTrack } from "@/types";
import { PageHeader } from "@/components/PageHeader";
import { TrackList } from "@/components/TrackList";
import { Cover } from "@/components/Cover";
import { Icon } from "@/components/Icon";
import { MediaCard, Shelf, EmptyState } from "@/components/MediaCard";

function NeedsSpotify() {
  const navigate = useUi((s) => s.navigate);
  return (
    <EmptyState icon="spotify" title="Connect Spotify first" body="Sign in with your Spotify account to browse this.">
      <button className="gloss gloss-primary px-5 py-2" onClick={() => navigate({ name: "settings", section: "spotify" })}>Open Spotify settings</button>
    </EmptyState>
  );
}

async function openInSpotify(kind: string, id: string) {
  const url = `https://open.spotify.com/${kind}/${id}`;
  if (isTauri) (await import("@tauri-apps/plugin-opener")).openUrl(url);
  else window.open(url, "_blank");
}

function SpActions({ tracks, kind, id }: { tracks: PlayableTrack[]; kind: string; id: string }) {
  const playTracks = usePlayer((s) => s.playTracks);
  const enqueue = usePlayer((s) => s.enqueue);
  return (
    <>
      <button className="gloss gloss-primary px-6 py-2 text-[14px]" disabled={!tracks.length} onClick={() => playTracks(tracks, 0)}><Icon name="play" size={16} /> Play</button>
      <button className="gloss px-5 py-2" disabled={!tracks.length} onClick={() => playTracks(tracks, 0, { shuffle: true })}><Icon name="shuffle" size={16} /> Shuffle</button>
      <button className="gloss px-4 py-2" disabled={!tracks.length} onClick={() => enqueue(tracks)} title="Add all to queue"><Icon name="addQueue" size={16} /></button>
      <button className="gloss px-4 py-2" onClick={() => void openInSpotify(kind, id)} title="Open in Spotify"><Icon name="external" size={15} /> Spotify</button>
    </>
  );
}

const ConnectNote = () => (
  <p className="muted mb-3 flex items-center gap-2 px-1 text-[12px]">
    <Icon name="speaker" size={14} /> Spotify tracks play through Spotify Connect on your Spotify app (Premium required). Keep Spotify open on this PC or your phone.
  </p>
);

export function SpotifyPlaylistPage({ id }: { id: string }) {
  const connected = useSpotify((s) => s.status === "connected");
  const playTracks = usePlayer((s) => s.playTracks);
  const [more, setMore] = useState<PlayableTrack[]>([]);
  const [busy, setBusy] = useState(false);
  const meta = useAsync(async () => (connected ? spotify.playlist(id) : null), [id, connected]);
  const first = useAsync(async () => (connected ? spotify.playlistTracks(id, 0) : null), [id, connected]);
  if (!connected) return <NeedsSpotify />;
  const p = meta.data;
  const tracks = [...(first.data?.tracks.map((t) => toPlayable(t)) ?? []), ...more];
  const total = p?.items?.total ?? p?.tracks?.total ?? first.data?.total ?? 0;
  return (
    <div className="pt-2">
      <PageHeader
        kicker="Spotify playlist"
        title={p?.name ?? "Loading…"}
        description={p?.description?.replace(/<[^>]+>/g, "")}
        art={<Cover src={pickImage(p?.images, 300)} seed={p?.name ?? id} size={176} icon="spotify" />}
        meta={p ? `By ${p.owner.display_name ?? "Spotify"} · ${plural(total, "track")}` : undefined}
        actions={<SpActions tracks={tracks} kind="playlist" id={id} />}
      />
      <ConnectNote />
      <div className="panel p-2">
        {first.loading ? <div className="skeleton h-48 rounded-xl" /> : first.error ? (
          <p className="muted p-4">{first.error.includes("403") || /refused/i.test(first.error) ? "Spotify only shares the songs of playlists you own or collaborate on with apps in development mode." : first.error}</p>
        ) : (
          <TrackList rows={tracks.map((t) => ({ track: t }))} onPlay={(i) => playTracks(tracks, i)} menu={(rows) => spotifyTrackMenu(rows[0].track)} emptyText="Spotify didn't return any playable tracks for this playlist." />
        )}
        {first.data && tracks.length < first.data.total && first.data.next && (
          <div className="flex justify-center p-3">
            <button className="gloss px-5 py-1.5" disabled={busy} onClick={async () => {
              setBusy(true);
              try {
                const page = await spotify.playlistTracks(id, (first.data?.tracks.length ?? 0) + more.length);
                setMore((m) => [...m, ...page.tracks.map((t) => toPlayable(t))]);
              } catch (e) {
                toast(errorText(e), "error");
              } finally {
                setBusy(false);
              }
            }}>{busy ? "Loading…" : "Load more"}</button>
          </div>
        )}
      </div>
    </div>
  );
}

export function SpotifyAlbumPage({ id }: { id: string }) {
  const connected = useSpotify((s) => s.status === "connected");
  const navigate = useUi((s) => s.navigate);
  const playTracks = usePlayer((s) => s.playTracks);
  const a = useAsync(async () => (connected ? spotify.album(id) : null), [id, connected]);
  if (!connected) return <NeedsSpotify />;
  const al = a.data;
  const tracks = al ? al.tracks.items.map((t) => toPlayable(t, { name: al.name, images: al.images, id: al.id })) : [];
  return (
    <div className="pt-2">
      <PageHeader
        kicker={`Spotify ${al?.album_type ?? "album"}`}
        title={al?.name ?? (a.error ? "Couldn't load album" : "Loading…")}
        art={<Cover src={pickImage(al?.images, 300)} seed={al?.name ?? id} size={176} />}
        meta={al ? (
          <>
            {al.artists.map((x, i) => (
              <span key={x.id}>{i > 0 && ", "}<button className="font-bold hover:underline" onClick={() => navigate({ name: "spotify-artist", id: x.id })}>{x.name}</button></span>
            ))}
            {` · ${al.release_date?.slice(0, 4) ?? ""} · ${plural(tracks.length, "song")}, ${formatDuration(tracks.reduce((s, t) => s + t.duration, 0))}`}
          </>
        ) : a.error}
        actions={<SpActions tracks={tracks} kind="album" id={id} />}
      />
      <ConnectNote />
      <div className="panel p-2">
        {a.loading ? <div className="skeleton h-48 rounded-xl" /> : <TrackList rows={tracks.map((t) => ({ track: t }))} showAlbum={false} onPlay={(i) => playTracks(tracks, i)} menu={(rows) => spotifyTrackMenu(rows[0].track)} />}
      </div>
    </div>
  );
}

export function SpotifyArtistPage({ id }: { id: string }) {
  const connected = useSpotify((s) => s.status === "connected");
  const navigate = useUi((s) => s.navigate);
  const artist = useAsync(async () => (connected ? spotify.artist(id) : null), [id, connected]);
  const albums = useAsync(async () => (connected ? (await spotify.artistAlbums(id)).items : []), [id, connected]);
  if (!connected) return <NeedsSpotify />;
  const ar = artist.data;
  return (
    <div className="pt-2">
      <PageHeader
        kicker="Spotify artist"
        title={ar?.name ?? (artist.error ? "Couldn't load artist" : "Loading…")}
        art={<Cover src={pickImage(ar?.images, 300)} seed={ar?.name ?? id} size={176} rounded="rounded-full" icon="user" />}
        meta={ar?.genres?.length ? ar.genres.slice(0, 4).join(" · ") : artist.error}
        actions={<button className="gloss px-4 py-2" onClick={() => void openInSpotify("artist", id)}><Icon name="external" size={15} /> Open in Spotify</button>}
      />
      <p className="muted mb-4 px-1 text-[12px]">Spotify no longer offers “top tracks” to apps in development mode, so AERØ shows this artist's releases. Open an album to play it.</p>
      {albums.loading ? <div className="panel skeleton h-48" /> : (
        <Shelf title="Releases">
          {(albums.data ?? []).map((a) => (
            <MediaCard key={a.id} title={a.name} subtitle={`${a.release_date?.slice(0, 4) ?? ""} · ${a.album_type ?? "album"}`} artwork={pickImage(a.images)} onOpen={() => navigate({ name: "spotify-album", id: a.id })} />
          ))}
        </Shelf>
      )}
    </div>
  );
}
