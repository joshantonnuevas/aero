import { useEffect, useState } from "react";
import { Reorder, useDragControls } from "framer-motion";
import { usePlaylists } from "@/stores/playlists";
import { useSpotify } from "@/stores/spotify";
import { useShallow } from "zustand/react/shallow";
import { useUi } from "@/stores/ui";
import { usePlayer } from "@/stores/player";
import { api } from "@/lib/ipc";
import { formatDuration, formatTime, plural, relativeTime } from "@/lib/format";
import { localTrackMenu, playLocal } from "@/lib/trackActions";
import { pickImage as spImage } from "@/spotify/api";
import type { PlaylistEntry } from "@/types";
import { MediaCard, Shelf, EmptyState } from "@/components/MediaCard";
import { PageHeader } from "@/components/PageHeader";
import { Cover, Mosaic } from "@/components/Cover";
import { Icon } from "@/components/Icon";
import type { MenuItem } from "@/stores/ui";

export function Playlists() {
  const playlists = usePlaylists((s) => s.playlists);
  const sp = useSpotify(useShallow((s) => ({ status: s.status, playlists: s.playlists })));
  const navigate = useUi((s) => s.navigate);
  const openModal = useUi((s) => s.openModal);
  const openMenu = useUi((s) => s.openMenu);

  return (
    <div className="pt-2">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h1 className="font-brand text-[28px] font-bold tracking-wide">My Playlists</h1>
          <p className="muted text-[12.5px]">Playlists are saved on this PC in AERØ's database.</p>
        </div>
        <button className="gloss gloss-primary px-4 py-1.5" onClick={() => openModal({ type: "new-playlist" })}><Icon name="plus" size={14} /> New playlist</button>
      </div>
      <Shelf title="AERØ playlists">
        <button
          className="card-tile flex aspect-[0.82] flex-col items-center justify-center gap-3 border-2 border-dashed"
          style={{ borderColor: "rgb(var(--sky))" }}
          onClick={() => openModal({ type: "new-playlist" })}
        >
          <span className="orb flex h-14 w-14 items-center justify-center text-white"><Icon name="plus" size={24} /></span>
          <span className="font-bold">Create playlist</span>
        </button>
        {playlists.map((p) => (
          <MediaCard
            key={p.id}
            title={p.name}
            subtitle={`${plural(p.trackCount, "song")} · ${formatDuration(p.duration)}`}
            artwork={p.artwork}
            mosaic={p.mosaic}
            onOpen={() => navigate({ name: "playlist", id: p.id })}
            onPlay={p.trackCount ? async () => playLocal((await api.playlistEntries(p.id)).map((e) => e.track), 0) : undefined}
            onContextMenu={(e) => {
              e.preventDefault();
              openMenu(e.clientX, e.clientY, playlistMenu(p.id, p.name));
            }}
          />
        ))}
      </Shelf>
      {sp.status === "connected" && (
        <Shelf title="From Spotify">
          {sp.playlists.map((p) => (
            <MediaCard key={p.id} title={p.name} subtitle={`By ${p.owner.display_name ?? "you"} · ${p.items?.total ?? p.tracks?.total ?? 0} tracks`} artwork={spImage(p.images)} onOpen={() => navigate({ name: "spotify-playlist", id: p.id })}
              badge={<Icon name="spotify" size={18} className="text-emerald-600 drop-shadow" />} />
          ))}
          {!sp.playlists.length && <p className="muted col-span-full p-2">No Spotify playlists found.</p>}
        </Shelf>
      )}
    </div>
  );
}

function playlistMenu(id: number, name: string): MenuItem[] {
  const ui = useUi.getState();
  return [
    { label: "Open", icon: "playlist", onClick: () => ui.navigate({ name: "playlist", id }) },
    { label: "Edit details", icon: "edit", onClick: () => ui.openModal({ type: "edit-playlist", id }) },
    { divider: true, label: "" },
    {
      label: "Delete playlist", icon: "trash", danger: true,
      onClick: () => ui.openModal({ type: "confirm", title: `Delete “${name}”?`, body: "The playlist is removed from AERØ. Songs stay in your library.", confirmLabel: "Delete", danger: true, onConfirm: () => usePlaylists.getState().remove(id) }),
    },
  ];
}

function EntryRow({ e, index, current, onPlay, onRemove, onMenu, onDrop }: {
  e: PlaylistEntry; index: number; current: boolean; onPlay: () => void; onRemove: () => void; onMenu: (ev: React.MouseEvent) => void; onDrop: () => void;
}) {
  const controls = useDragControls();
  const t = e.track;
  return (
    <Reorder.Item
      value={e}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      className="row group relative"
      data-current={current}
      style={{ gridTemplateColumns: "20px 30px minmax(0,1.6fr) minmax(0,1fr) 90px 50px 32px" }}
      onDoubleClick={onPlay}
      onContextMenu={(ev: React.MouseEvent) => { ev.preventDefault(); onMenu(ev); }}
    >
      <span className="cursor-grab touch-none opacity-30 hover:opacity-90 active:cursor-grabbing" onPointerDown={(ev: React.PointerEvent) => controls.start(ev)} aria-label="Drag to reorder" title="Drag to reorder">
        <Icon name="drag" size={14} />
      </span>
      <span className="muted text-center text-[12px] tabular-nums">{index + 1}</span>
      <div className="flex min-w-0 items-center gap-3">
        <Cover src={t.artwork} seed={t.album} size={38} rounded="rounded-md" />
        <div className="min-w-0">
          <div className={`truncate text-[13.5px] font-semibold ${current ? "text-ocean" : ""}`}>{t.title}</div>
          <div className="muted truncate text-[12px]">{t.artist}</div>
        </div>
      </div>
      <div className="muted truncate text-[12.5px]">{t.album}</div>
      <div className="muted text-[12px]">{relativeTime(e.addedAt)}</div>
      <div className="muted text-right text-[12px] tabular-nums">{formatTime(t.duration)}</div>
      <button className="icon-btn h-7 w-7 opacity-0 group-hover:opacity-100" onClick={onRemove} aria-label={`Remove ${t.title} from playlist`} title="Remove from playlist">
        <Icon name="close" size={12} />
      </button>
    </Reorder.Item>
  );
}

export function PlaylistDetail({ id }: { id: number }) {
  const p = usePlaylists((s) => s.playlists.find((x) => x.id === id));
  const version = usePlaylists((s) => s.version);
  const { reorder, removeEntries } = usePlaylists.getState();
  const openModal = useUi((s) => s.openModal);
  const openMenu = useUi((s) => s.openMenu);
  const currentKey = usePlayer((s) => s.queue[s.index]?.key);
  const [entries, setEntries] = useState<PlaylistEntry[] | null>(null);

  useEffect(() => {
    let alive = true;
    api.playlistEntries(id).then((e) => alive && setEntries(e)).catch(() => alive && setEntries([]));
    return () => {
      alive = false;
    };
  }, [id, version]);

  if (!p) return <p className="muted py-10 text-center">This playlist was deleted.</p>;
  const tracks = entries?.map((e) => e.track) ?? [];
  const move = (from: number, to: number) => {
    if (!entries || to < 0 || to >= entries.length) return;
    const next = [...entries];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    setEntries(next);
    void reorder(id, next.map((e) => e.entryId));
  };

  return (
    <div className="pt-2">
      <PageHeader
        kicker="Playlist"
        title={p.name}
        description={p.description}
        art={
          <button onClick={() => openModal({ type: "edit-playlist", id })} className="group relative" aria-label="Edit playlist artwork">
            {p.artwork ? <Cover src={p.artwork} seed={p.name} size={176} /> : <Mosaic images={p.mosaic} seed={p.name} size={176} />}
            <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-navy/40 text-white opacity-0 transition-opacity group-hover:opacity-100"><Icon name="edit" size={30} /></span>
          </button>
        }
        meta={`${plural(p.trackCount, "song")}, ${formatDuration(p.duration)} · updated ${relativeTime(p.updatedAt)}`}
        actions={
          <>
            <button className="gloss gloss-primary px-6 py-2 text-[14px]" disabled={!tracks.length} onClick={() => playLocal(tracks, 0)}><Icon name="play" size={16} /> Play</button>
            <button className="gloss px-5 py-2" disabled={!tracks.length} onClick={() => playLocal(tracks, 0, true)}><Icon name="shuffle" size={16} /> Shuffle</button>
            <button className="gloss px-4 py-2" onClick={() => openModal({ type: "add-songs", playlistId: id })}><Icon name="plus" size={15} /> Add songs</button>
            <button className="gloss px-3 py-2" onClick={() => openModal({ type: "edit-playlist", id })} title="Edit details" aria-label="Edit details"><Icon name="edit" size={15} /></button>
            <button className="gloss px-3 py-2" onClick={(e) => openMenu(e.clientX, e.clientY, playlistMenu(id, p.name))} aria-label="More"><Icon name="more" size={15} /></button>
          </>
        }
      />
      {entries === null ? (
        <div className="panel skeleton h-48" />
      ) : !entries.length ? (
        <EmptyState icon="playlist" title="This playlist is empty" body="Add songs from your library, or right-click any song and choose “Add to playlist”.">
          <button className="gloss gloss-primary px-5 py-2" onClick={() => openModal({ type: "add-songs", playlistId: id })}><Icon name="plus" size={15} /> Add songs</button>
        </EmptyState>
      ) : (
        <div className="panel p-2">
          <div className="grid items-center gap-3 border-b px-3 py-2 text-[10px] font-bold uppercase tracking-[0.16em]" style={{ gridTemplateColumns: "20px 30px minmax(0,1.6fr) minmax(0,1fr) 90px 50px 32px", borderColor: "rgb(var(--silver))", color: "rgb(var(--ink) / .55)" }}>
            <span /><span className="text-center">#</span><span>Title</span><span>Album</span><span>Added</span><span className="text-right">Time</span><span />
          </div>
          <Reorder.Group axis="y" values={entries} onReorder={setEntries}>
            {entries.map((e, i) => (
              <EntryRow
                key={e.entryId}
                e={e}
                index={i}
                current={currentKey === `local:${e.track.id}`}
                onPlay={() => playLocal(tracks, i)}
                onRemove={() => void removeEntries(id, [e.entryId])}
                onDrop={() => void reorder(id, entries.map((x) => x.entryId))}
                onMenu={(ev) =>
                  openMenu(ev.clientX, ev.clientY, localTrackMenu([e.track], [
                    { divider: true, label: "" },
                    { label: "Move up", icon: "back", disabled: i === 0, onClick: () => move(i, i - 1) },
                    { label: "Move down", icon: "forward", disabled: i === entries.length - 1, onClick: () => move(i, i + 1) },
                    { label: "Remove from this playlist", icon: "close", onClick: () => void removeEntries(id, [e.entryId]) },
                  ]))
                }
              />
            ))}
          </Reorder.Group>
        </div>
      )}
    </div>
  );
}
