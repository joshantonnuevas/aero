import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useUi, type Modal } from "@/stores/ui";
import { usePlaylists } from "@/stores/playlists";
import { useLibrary } from "@/stores/library";
import { pickImage } from "@/lib/dialogs";
import { searchTracks } from "@/lib/libraryViews";
import { formatTime } from "@/lib/format";
import { Cover, Mosaic } from "./Cover";
import { Icon } from "./Icon";
import { SHORTCUTS } from "@/hooks/shortcutList";

function Frame({ title, icon, children, onClose, width = 440 }: { title: string; icon: string; children: ReactNode; onClose: () => void; width?: number }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <motion.div className="fixed inset-0 z-[90] flex items-center justify-center p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0" style={{ background: "rgb(var(--navy) / .35)", backdropFilter: "blur(3px)" }} onMouseDown={onClose} />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ y: 14, scale: 0.97 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: 10, scale: 0.97 }}
        transition={{ type: "spring", stiffness: 420, damping: 32 }}
        className="panel relative flex max-h-full flex-col overflow-hidden"
        style={{ width }}
      >
        <div
          className="flex items-center gap-2 px-4 py-2.5 text-white"
          style={{ background: "linear-gradient(180deg, #9fe0f7, rgb(var(--sky)) 45%, rgb(var(--ocean)) 55%, #3488b4)", textShadow: "0 1px 1px rgb(var(--navy) / .5)" }}
        >
          <Icon name={icon} size={16} />
          <span className="flex-1 text-[13px] font-bold tracking-wide">{title}</span>
          <button className="flex h-6 w-6 items-center justify-center rounded-md border border-white/60 bg-white/20 hover:bg-white/40" onClick={onClose} aria-label="Close">
            <Icon name="close" size={12} />
          </button>
        </div>
        <div className="scroll-area min-h-0 flex-1 p-5">{children}</div>
      </motion.div>
    </motion.div>
  );
}

function NewPlaylist({ trackIds, close }: { trackIds?: number[]; close: () => void }) {
  const [name, setName] = useState("");
  const create = usePlaylists((s) => s.create);
  const navigate = useUi((s) => s.navigate);
  const submit = async () => {
    const id = await create(name || "New Playlist", trackIds);
    close();
    if (id != null && !trackIds?.length) navigate({ name: "playlist", id });
  };
  return (
    <Frame title="New playlist" icon="playlist" onClose={close}>
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <label className="mb-1 block text-[12px] font-bold">Name</label>
        <input autoFocus className="field mb-4" value={name} maxLength={100} placeholder="My Y2K Mix" onChange={(e) => setName(e.target.value)} />
        {trackIds?.length ? <p className="muted mb-4 text-[12px]">{trackIds.length} song{trackIds.length === 1 ? "" : "s"} will be added.</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className="gloss px-4 py-1.5" onClick={close}>Cancel</button>
          <button type="submit" className="gloss gloss-primary px-5 py-1.5">Create</button>
        </div>
      </form>
    </Frame>
  );
}

function AddToPlaylist({ trackIds, close }: { trackIds: number[]; close: () => void }) {
  const playlists = usePlaylists((s) => s.playlists);
  const add = usePlaylists((s) => s.addTracks);
  const open = useUi((s) => s.openModal);
  return (
    <Frame title={`Add ${trackIds.length} song${trackIds.length === 1 ? "" : "s"} to…`} icon="playlist" onClose={close}>
      <button className="row mb-1 w-full" style={{ gridTemplateColumns: "44px 1fr" }} onClick={() => open({ type: "new-playlist", trackIds })}>
        <div className="orb flex h-10 w-10 items-center justify-center text-white"><Icon name="plus" size={18} /></div>
        <span className="text-left font-bold">New playlist</span>
      </button>
      {playlists.map((p) => (
        <button key={p.id} className="row w-full" style={{ gridTemplateColumns: "44px 1fr" }} onClick={async () => { await add(p.id, trackIds); close(); }}>
          {p.artwork ? <Cover src={p.artwork} seed={p.name} size={40} rounded="rounded-md" /> : <Mosaic images={p.mosaic} seed={p.name} size={40} rounded="rounded-md" />}
          <span className="min-w-0 text-left">
            <span className="block truncate font-semibold">{p.name}</span>
            <span className="muted block text-[12px]">{p.trackCount} songs</span>
          </span>
        </button>
      ))}
    </Frame>
  );
}

function EditPlaylist({ id, close }: { id: number; close: () => void }) {
  const p = usePlaylists((s) => s.playlists.find((x) => x.id === id));
  const update = usePlaylists((s) => s.update);
  const setArtwork = usePlaylists((s) => s.setArtwork);
  const [name, setName] = useState(p?.name ?? "");
  const [desc, setDesc] = useState(p?.description ?? "");
  if (!p) return null;
  return (
    <Frame title="Edit playlist details" icon="edit" onClose={close} width={520}>
      <form className="flex gap-5" onSubmit={async (e) => { e.preventDefault(); if (await update(id, name, desc)) close(); }}>
        <div className="flex shrink-0 flex-col items-center gap-2">
          {p.artwork ? <Cover src={p.artwork} seed={p.name} size={150} /> : <Mosaic images={p.mosaic} seed={p.name} size={150} />}
          <button type="button" className="gloss w-full px-3 py-1 text-[12px]" onClick={async () => { const img = await pickImage(); if (img) await setArtwork(id, img); }}>
            <Icon name="image" size={14} /> Choose image
          </button>
          {p.artwork && (
            <button type="button" className="text-[12px] text-ocean hover:underline" onClick={() => void setArtwork(id, null)}>Remove image</button>
          )}
        </div>
        <div className="flex-1">
          <label className="mb-1 block text-[12px] font-bold">Name</label>
          <input autoFocus className="field mb-3" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
          <label className="mb-1 block text-[12px] font-bold">Description</label>
          <textarea className="field mb-4 h-24 resize-none" value={desc} maxLength={300} placeholder="Add an optional description" onChange={(e) => setDesc(e.target.value)} />
          <div className="flex justify-end gap-2">
            <button type="button" className="gloss px-4 py-1.5" onClick={close}>Cancel</button>
            <button type="submit" className="gloss gloss-primary px-5 py-1.5" disabled={!name.trim()}>Save</button>
          </div>
        </div>
      </form>
    </Frame>
  );
}

function AddSongs({ playlistId, close }: { playlistId: number; close: () => void }) {
  const tracks = useLibrary((s) => s.tracks);
  const add = usePlaylists((s) => s.addTracks);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const results = useMemo(() => (q.trim() ? searchTracks(tracks, q, 300) : tracks.slice(0, 300)), [q, tracks]);
  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <Frame title="Add songs" icon="plus" onClose={close} width={600}>
      <input autoFocus className="field mb-3" placeholder="Search your library…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mb-3 max-h-[46vh] overflow-y-auto">
        {results.map((t) => (
          <button key={t.id} className="row w-full text-left" data-selected={picked.includes(t.id)} style={{ gridTemplateColumns: "24px 40px 1fr 50px" }} onClick={() => toggle(t.id)}>
            <span className={`flex h-5 w-5 items-center justify-center rounded border ${picked.includes(t.id) ? "border-ocean bg-ocean text-white" : "border-sky bg-white"}`}>
              {picked.includes(t.id) && <Icon name="check" size={13} />}
            </span>
            <Cover src={t.artwork} seed={t.album} size={36} rounded="rounded-md" />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{t.title}</span>
              <span className="muted block truncate text-[12px]">{t.artist} · {t.album}</span>
            </span>
            <span className="muted text-right text-[12px]">{formatTime(t.duration)}</span>
          </button>
        ))}
        {!results.length && <p className="muted py-6 text-center">No matching songs in your library.</p>}
      </div>
      <div className="flex items-center justify-between">
        <span className="muted text-[12px]">{picked.length} selected</span>
        <div className="flex gap-2">
          <button className="gloss px-4 py-1.5" onClick={close}>Cancel</button>
          <button className="gloss gloss-primary px-5 py-1.5" disabled={!picked.length} onClick={async () => { await add(playlistId, picked); close(); }}>
            Add {picked.length || ""}
          </button>
        </div>
      </div>
    </Frame>
  );
}

function Confirm({ m, close }: { m: Extract<Modal, { type: "confirm" }>; close: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Frame title={m.title} icon="info" onClose={close}>
      <p className="mb-5 text-[13px] leading-relaxed">{m.body}</p>
      <div className="flex justify-end gap-2">
        <button className="gloss px-4 py-1.5" onClick={close}>Cancel</button>
        <button
          autoFocus
          disabled={busy}
          className={`gloss px-5 py-1.5 ${m.danger ? "gloss-danger" : "gloss-primary"}`}
          onClick={async () => { setBusy(true); await m.onConfirm(); close(); }}
        >
          {m.confirmLabel}
        </button>
      </div>
    </Frame>
  );
}

function Shortcuts({ close }: { close: () => void }) {
  return (
    <Frame title="Keyboard shortcuts" icon="keyboard" onClose={close} width={480}>
      <table className="w-full text-[13px]">
        <tbody>
          {SHORTCUTS.map((s) => (
            <tr key={s.label} className="border-b last:border-0" style={{ borderColor: "rgb(var(--silver))" }}>
              <td className="py-1.5">{s.label}</td>
              <td className="py-1.5 text-right">
                {s.keys.map((k) => (
                  <kbd key={k} className="lcd ml-1 inline-block px-2 py-0.5 text-[15px] leading-none">{k}</kbd>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Frame>
  );
}

export function ModalHost() {
  const modal = useUi((s) => s.modal);
  const close = useUi((s) => s.closeModal);
  return (
    <AnimatePresence>
      {modal?.type === "new-playlist" && <NewPlaylist key="np" trackIds={modal.trackIds} close={close} />}
      {modal?.type === "add-to-playlist" && <AddToPlaylist key="ap" trackIds={modal.trackIds} close={close} />}
      {modal?.type === "edit-playlist" && <EditPlaylist key="ep" id={modal.id} close={close} />}
      {modal?.type === "add-songs" && <AddSongs key="as" playlistId={modal.playlistId} close={close} />}
      {modal?.type === "confirm" && <Confirm key="cf" m={modal} close={close} />}
      {modal?.type === "shortcuts" && <Shortcuts key="sc" close={close} />}
    </AnimatePresence>
  );
}
