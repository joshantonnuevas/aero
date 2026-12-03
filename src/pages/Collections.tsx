// Album, artist and smart-mix pages for the local library.
import { useMemo } from "react";
import { useLibrary } from "@/stores/library";
import { useUi } from "@/stores/ui";
import { localToPlayable } from "@/stores/player";
import { albumKey, groupAlbums, mixById } from "@/lib/libraryViews";
import { localTrackMenu, playLocal } from "@/lib/trackActions";
import { formatDuration, plural } from "@/lib/format";
import type { Track } from "@/types";
import { PageHeader } from "@/components/PageHeader";
import { TrackList } from "@/components/TrackList";
import { MediaCard, Shelf } from "@/components/MediaCard";
import { Cover, Mosaic } from "@/components/Cover";
import { Icon } from "@/components/Icon";

export function PlayActions({ tracks, extra }: { tracks: Track[]; extra?: React.ReactNode }) {
  const openModal = useUi((s) => s.openModal);
  return (
    <>
      <button className="gloss gloss-primary px-6 py-2 text-[14px]" disabled={!tracks.length} onClick={() => playLocal(tracks, 0)}><Icon name="play" size={16} /> Play</button>
      <button className="gloss px-5 py-2" disabled={!tracks.length} onClick={() => playLocal(tracks, 0, true)}><Icon name="shuffle" size={16} /> Shuffle</button>
      <button className="gloss px-4 py-2" disabled={!tracks.length} onClick={() => openModal({ type: "add-to-playlist", trackIds: tracks.map((t) => t.id) })} title="Add all to a playlist"><Icon name="playlist" size={16} /></button>
      {extra}
    </>
  );
}

export function AlbumPage({ artist, album }: { artist: string; album: string }) {
  const tracks = useLibrary((s) => s.tracks);
  const a = useMemo(() => groupAlbums(tracks).find((x) => x.key === albumKey(artist, album)), [tracks, artist, album]);
  if (!a) return <p className="muted py-10 text-center">This album is no longer in your library.</p>;
  const total = a.tracks.reduce((s, t) => s + t.duration, 0);
  return (
    <div className="pt-2">
      <PageHeader
        kicker="Album"
        title={a.title}
        art={<Cover src={a.artwork} seed={a.title} size={176} />}
        meta={<><ArtistLink name={a.artist} /> · {a.year ? `${a.year} · ` : ""}{plural(a.tracks.length, "song")}, {formatDuration(total)}</>}
        actions={<PlayActions tracks={a.tracks} />}
      />
      <div className="panel p-2">
        <TrackList rows={a.tracks.map((t) => ({ track: localToPlayable(t), local: t }))} showAlbum={false} onPlay={(i) => playLocal(a.tracks, i)} menu={(rows) => localTrackMenu(rows.map((r) => r.local!))} />
      </div>
    </div>
  );
}

function ArtistLink({ name }: { name: string }) {
  const navigate = useUi((s) => s.navigate);
  return <button className="font-bold hover:underline" onClick={() => navigate({ name: "artist", artist: name })}>{name}</button>;
}

export function ArtistPage({ artist }: { artist: string }) {
  const all = useLibrary((s) => s.tracks);
  const navigate = useUi((s) => s.navigate);
  const lower = artist.toLowerCase();
  const tracks = useMemo(() => all.filter((t) => t.artist.toLowerCase() === lower || (t.albumArtist ?? "").toLowerCase() === lower), [all, lower]);
  const albums = useMemo(() => groupAlbums(tracks), [tracks]);
  const popular = useMemo(() => [...tracks].sort((a, b) => b.playCount - a.playCount || a.title.localeCompare(b.title)).slice(0, 10), [tracks]);
  if (!tracks.length) return <p className="muted py-10 text-center">No songs by {artist} in your library.</p>;
  const art = albums.find((a) => a.artwork)?.artwork;
  return (
    <div className="pt-2">
      <PageHeader
        kicker="Artist"
        title={artist}
        art={<Cover src={art} seed={artist} size={176} rounded="rounded-full" icon="user" />}
        meta={`${plural(albums.length, "album")} · ${plural(tracks.length, "song")} in your library`}
        actions={<PlayActions tracks={tracks} />}
      />
      <h2 className="section-title mb-2 px-1">Top songs</h2>
      <div className="panel mb-8 p-2">
        <TrackList rows={popular.map((t) => ({ track: localToPlayable(t), local: t }))} onPlay={(i) => playLocal(popular, i)} menu={(rows) => localTrackMenu(rows.map((r) => r.local!))} />
      </div>
      <Shelf title="Albums">
        {albums.map((a) => (
          <MediaCard key={a.key} title={a.title} subtitle={a.year ? String(a.year) : plural(a.tracks.length, "song")} artwork={a.artwork} onOpen={() => navigate({ name: "album", artist: a.artist, album: a.title })} onPlay={() => playLocal(a.tracks, 0)} />
        ))}
      </Shelf>
    </div>
  );
}

export function MixPage({ id }: { id: string }) {
  const tracks = useLibrary((s) => s.tracks);
  const mix = useMemo(() => mixById(tracks, id), [tracks, id]);
  if (!mix) return <p className="muted py-10 text-center">This mix needs a few more songs in your library.</p>;
  const total = mix.tracks.reduce((s, t) => s + t.duration, 0);
  return (
    <div className="pt-2">
      <PageHeader
        kicker="AERØ Mix · made from your library"
        title={mix.title}
        description={mix.subtitle}
        art={<Mosaic images={mix.artwork} seed={mix.title} size={176} />}
        meta={`${plural(mix.tracks.length, "song")}, ${formatDuration(total)}`}
        actions={<PlayActions tracks={mix.tracks} />}
      />
      <div className="panel p-2">
        <TrackList rows={mix.tracks.map((t) => ({ track: localToPlayable(t), local: t }))} onPlay={(i) => playLocal(mix.tracks, i)} menu={(rows) => localTrackMenu(rows.map((r) => r.local!))} />
      </div>
    </div>
  );
}
