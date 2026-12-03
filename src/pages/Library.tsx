import { useMemo } from "react";
import { useLibrary } from "@/stores/library";
import { useUi } from "@/stores/ui";
import { useSettings, type Settings } from "@/stores/settings";
import { localToPlayable } from "@/stores/player";
import { groupAlbums, groupArtists, groupGenres } from "@/lib/libraryViews";
import { localTrackMenu, playLocal } from "@/lib/trackActions";
import { importFilesFlow, importFolderFlow } from "@/lib/importActions";
import { fileSize, formatDuration, plural } from "@/lib/format";
import type { LibraryTab, Track } from "@/types";
import { TrackList } from "@/components/TrackList";
import { EmptyState, MediaCard, Shelf } from "@/components/MediaCard";
import { Icon } from "@/components/Icon";

const TABS: { id: LibraryTab; label: string; icon: string }[] = [
  { id: "songs", label: "Songs", icon: "file" },
  { id: "albums", label: "Albums", icon: "disc" },
  { id: "artists", label: "Artists", icon: "mic" },
  { id: "genres", label: "Genres", icon: "tag" },
  { id: "folders", label: "Folders", icon: "folder" },
];

const SORTS: { id: Settings["librarySort"]; label: string; fn: (a: Track, b: Track) => number }[] = [
  { id: "artist", label: "Artist", fn: () => 0 },
  { id: "title", label: "Title", fn: (a, b) => a.title.localeCompare(b.title) },
  { id: "album", label: "Album", fn: (a, b) => a.album.localeCompare(b.album) || (a.trackNo ?? 0) - (b.trackNo ?? 0) },
  { id: "added", label: "Recently added", fn: (a, b) => b.addedAt - a.addedAt },
  { id: "plays", label: "Most played", fn: (a, b) => b.playCount - a.playCount },
];

export function Library() {
  const tracks = useLibrary((s) => s.tracks);
  const folders = useLibrary((s) => s.folders);
  const importing = useLibrary((s) => s.importing);
  const rescan = useLibrary((s) => s.rescan);
  const route = useUi((s) => s.route);
  const navigate = useUi((s) => s.navigate);
  const sort = useSettings((s) => s.librarySort);
  const setSetting = useSettings((s) => s.set);
  const tab: LibraryTab = route.name === "library" ? route.tab ?? "songs" : "songs";

  const sorted = useMemo(() => {
    const s = SORTS.find((x) => x.id === sort) ?? SORTS[0];
    return sort === "artist" ? tracks : [...tracks].sort(s.fn);
  }, [tracks, sort]);
  const albums = useMemo(() => groupAlbums(tracks), [tracks]);
  const artists = useMemo(() => groupArtists(tracks), [tracks]);
  const genres = useMemo(() => groupGenres(tracks), [tracks]);
  const totals = useMemo(() => ({ dur: tracks.reduce((a, t) => a + t.duration, 0), size: tracks.reduce((a, t) => a + t.fileSize, 0) }), [tracks]);

  return (
    <div className="pt-2">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-brand text-[28px] font-bold tracking-wide">Your Library</h1>
          <p className="muted text-[12.5px]">
            {plural(tracks.length, "song")} · {plural(albums.length, "album")} · {plural(artists.length, "artist")} · {formatDuration(totals.dur)} · {fileSize(totals.size)}
          </p>
        </div>
        <div className="flex gap-2">
          <button className="gloss gloss-primary px-4 py-1.5" disabled={!!importing} onClick={importFolderFlow}><Icon name="folder" size={15} /> Import folder</button>
          <button className="gloss px-4 py-1.5" disabled={!!importing} onClick={importFilesFlow}><Icon name="file" size={15} /> Import files</button>
          {folders.length > 0 && <button className="gloss px-3 py-1.5" disabled={!!importing} onClick={rescan} title="Rescan watched folders"><Icon name="refresh" size={15} /></button>}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {TABS.map((t) => (
          <button key={t.id} className="chip" data-active={tab === t.id} onClick={() => navigate({ name: "library", tab: t.id })}>
            <Icon name={t.icon} size={13} /> {t.label}
          </button>
        ))}
        {tab === "songs" && tracks.length > 0 && (
          <div className="ml-auto flex items-center gap-2 text-[12px]">
            <span className="muted">Sort by</span>
            <select className="field w-auto py-1 pr-8 text-[12px]" value={sort} onChange={(e) => setSetting("librarySort", e.target.value as Settings["librarySort"])}>
              {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            <button className="gloss gloss-primary px-4 py-1" onClick={() => playLocal(sorted, 0, true)}><Icon name="shuffle" size={14} /> Shuffle all</button>
          </div>
        )}
      </div>

      {!tracks.length && tab !== "folders" ? (
        <EmptyState icon="library" title="Your library is empty" body="Import a folder and AERØ reads titles, artists, albums and artwork from your files. Everything stays on your computer and plays offline.">
          <button className="gloss gloss-primary px-5 py-2" onClick={importFolderFlow}><Icon name="folder" size={16} /> Import folder</button>
          <button className="gloss px-5 py-2" onClick={importFilesFlow}><Icon name="file" size={16} /> Import files</button>
        </EmptyState>
      ) : tab === "songs" ? (
        <div className="panel p-2">
          <TrackList rows={sorted.map((t) => ({ track: localToPlayable(t), local: t }))} onPlay={(i) => playLocal(sorted, i)} menu={(rows) => localTrackMenu(rows.map((r) => r.local!))} />
        </div>
      ) : tab === "albums" ? (
        <Shelf title={`${albums.length} albums`}>
          {albums.map((a) => (
            <MediaCard key={a.key} title={a.title} subtitle={`${a.artist}${a.year ? ` · ${a.year}` : ""}`} artwork={a.artwork} onOpen={() => navigate({ name: "album", artist: a.artist, album: a.title })} onPlay={() => playLocal(a.tracks, 0)} />
          ))}
        </Shelf>
      ) : tab === "artists" ? (
        <Shelf title={`${artists.length} artists`} min={150}>
          {artists.map((a) => (
            <MediaCard key={a.name} round title={a.name} subtitle={`${plural(a.albumCount, "album")} · ${plural(a.trackCount, "song")}`} artwork={a.artwork} onOpen={() => navigate({ name: "artist", artist: a.name })} />
          ))}
        </Shelf>
      ) : tab === "genres" ? (
        genres.length ? (
          <Shelf title={`${genres.length} genres`}>
            {genres.map((g) => (
              <MediaCard key={g.name} title={g.name} subtitle={plural(g.count, "song")} artwork={g.artwork} onOpen={() => navigate({ name: "mix", id: `genre:${g.name}` })} />
            ))}
          </Shelf>
        ) : (
          <p className="muted py-10 text-center">None of your files have genre tags yet.</p>
        )
      ) : (
        <FolderList />
      )}
    </div>
  );
}

export function FolderList() {
  const folders = useLibrary((s) => s.folders);
  const removeFolder = useLibrary((s) => s.removeFolder);
  const openModal = useUi((s) => s.openModal);
  return (
    <div className="panel p-3">
      {folders.map((f) => (
        <div key={f.path} className="row" style={{ gridTemplateColumns: "28px minmax(0,1fr) auto auto" }}>
          <Icon name="folder" size={20} className="text-ocean" />
          <div className="min-w-0">
            <div className="truncate font-semibold" title={f.path}>{f.path}</div>
            <div className="muted text-[12px]">{plural(f.trackCount, "song")}</div>
          </div>
          <button
            className="gloss px-3 py-1 text-[12px]"
            onClick={() => openModal({ type: "confirm", title: "Stop watching this folder?", body: "Songs already imported from it stay in your library. Rescans will no longer look here.", confirmLabel: "Stop watching", onConfirm: () => removeFolder(f.path, false) })}
          >
            Unwatch
          </button>
          <button
            className="gloss gloss-danger px-3 py-1 text-[12px]"
            onClick={() => openModal({ type: "confirm", title: "Remove folder and its songs?", body: `${f.trackCount} songs from this folder will be removed from AERØ. Files on disk are not deleted.`, confirmLabel: "Remove", danger: true, onConfirm: () => removeFolder(f.path, true) })}
          >
            Remove
          </button>
        </div>
      ))}
      {!folders.length && <p className="muted p-4 text-center">No watched folders yet. Use “Import folder” to add one.</p>}
      <div className="mt-2 flex justify-end">
        <button className="gloss gloss-primary px-4 py-1.5" onClick={importFolderFlow}><Icon name="plus" size={14} /> Add folder</button>
      </div>
    </div>
  );
}
