import { useMemo } from "react";
import { useHistory } from "@/stores/history";
import { useLibrary } from "@/stores/library";
import { usePlayer, localToPlayable } from "@/stores/player";
import { useUi } from "@/stores/ui";
import { dayLabel, formatTime } from "@/lib/format";
import { localTrackMenu, spotifyTrackMenu } from "@/lib/trackActions";
import type { HistoryEntry, PlayableTrack } from "@/types";
import { Cover } from "@/components/Cover";
import { Icon } from "@/components/Icon";
import { EmptyState } from "@/components/MediaCard";

function toPlayableEntry(h: HistoryEntry): PlayableTrack | null {
  if (h.source === "local") {
    const t = h.trackId != null ? useLibrary.getState().byId.get(h.trackId) : undefined;
    return t ? localToPlayable(t) : null;
  }
  if (!h.uri) return null;
  return { key: `spotify:${h.uri}`, source: "spotify", uri: h.uri, spotifyId: h.uri.split(":").pop(), title: h.title, artist: h.artist, album: h.album ?? "", artwork: h.artwork, duration: h.duration ?? 0 };
}

export function Recent() {
  const entries = useHistory((s) => s.entries);
  const clear = useHistory((s) => s.clear);
  const openModal = useUi((s) => s.openModal);
  const openMenu = useUi((s) => s.openMenu);
  const playTracks = usePlayer((s) => s.playTracks);

  const groups = useMemo(() => {
    const g: { label: string; items: HistoryEntry[] }[] = [];
    for (const e of entries) {
      const label = dayLabel(e.playedAt ?? Date.now());
      if (g[g.length - 1]?.label !== label) g.push({ label, items: [] });
      g[g.length - 1].items.push(e);
    }
    return g;
  }, [entries]);

  const play = (e: HistoryEntry) => {
    const list = entries.map(toPlayableEntry).filter((x): x is PlayableTrack => !!x);
    const t = toPlayableEntry(e);
    if (!t) return;
    playTracks(list, Math.max(0, list.findIndex((x) => x.key === t.key)));
  };

  return (
    <div className="pt-2">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h1 className="font-brand text-[28px] font-bold tracking-wide">Recently Played</h1>
          <p className="muted text-[12.5px]">Your playback history, local and Spotify, newest first.</p>
        </div>
        {entries.length > 0 && (
          <button className="gloss px-4 py-1.5" onClick={() => openModal({ type: "confirm", title: "Clear playback history?", body: "This removes your Recently Played list and resets the history used for favourites. Play counts on songs are kept.", confirmLabel: "Clear history", danger: true, onConfirm: clear })}>
            <Icon name="trash" size={14} /> Clear history
          </button>
        )}
      </div>
      {!entries.length && <EmptyState icon="clock" title="Nothing played yet" body="Songs show up here once you've listened for at least 30 seconds (or half of a short track)." />}
      {groups.map((g) => (
        <section key={g.label} className="mb-6">
          <h2 className="section-title mb-2 px-1 text-[13px]">{g.label}</h2>
          <div className="panel p-2">
            {g.items.map((e, i) => {
              const local = e.trackId != null ? useLibrary.getState().byId.get(e.trackId) : undefined;
              const missing = e.source === "local" && !local;
              return (
                <div
                  key={`${e.id}-${i}`}
                  className="row group"
                  style={{ gridTemplateColumns: "44px minmax(0,1fr) 70px 50px 32px", opacity: missing ? 0.55 : 1 }}
                  onDoubleClick={() => play(e)}
                  onContextMenu={(ev) => {
                    ev.preventDefault();
                    const t = toPlayableEntry(e);
                    if (local) openMenu(ev.clientX, ev.clientY, localTrackMenu([local]));
                    else if (t) openMenu(ev.clientX, ev.clientY, spotifyTrackMenu(t));
                  }}
                >
                  <Cover src={e.artwork} seed={e.album || e.title} size={40} rounded="rounded-md" />
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{e.title}</div>
                    <div className="muted flex items-center gap-1.5 truncate text-[12px]">
                      {e.source === "spotify" && <Icon name="spotify" size={12} />}
                      {e.artist}{missing ? " · file removed" : ""}
                    </div>
                  </div>
                  <div className="muted text-right text-[12px]">{new Date(e.playedAt ?? 0).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</div>
                  <div className="muted text-right text-[12px]">{formatTime(e.duration)}</div>
                  <button className="icon-btn h-7 w-7 opacity-0 group-hover:opacity-100" disabled={missing} onClick={() => play(e)} aria-label={`Play ${e.title}`}><Icon name="play" size={14} /></button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
