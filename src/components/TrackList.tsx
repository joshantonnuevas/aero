import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PlayableTrack, Track } from "@/types";
import { usePlayer } from "@/stores/player";
import { useLibrary } from "@/stores/library";
import { useUi, type MenuItem } from "@/stores/ui";
import { formatTime, relativeTime } from "@/lib/format";
import { Cover } from "./Cover";
import { Icon } from "./Icon";
import { useScrollContainer } from "./ScrollContext";

export interface TrackRow {
  track: PlayableTrack;
  local?: Track;
  addedAt?: number;
}

interface Props {
  rows: TrackRow[];
  onPlay: (index: number) => void;
  menu: (rows: TrackRow[]) => MenuItem[];
  showAlbum?: boolean;
  showAdded?: boolean;
  numbered?: boolean;
  emptyText?: string;
  onLikeSpotify?: (row: TrackRow) => void;
}

const ROW = 54;
const COLS_ALBUM = "36px minmax(0,1.6fr) minmax(0,1fr) 28px 56px 32px";
const COLS = "36px minmax(0,1fr) 28px 56px 32px";

export function TrackList({ rows, onPlay, menu, showAlbum = true, showAdded = false, numbered = true, emptyText = "No songs here yet." }: Props) {
  const scrollEl = useScrollContainer();
  const listRef = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<[number, number]>([0, 60]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const anchor = useRef<number | null>(null);
  const currentKey = usePlayer((s) => s.queue[s.index]?.key);
  const status = usePlayer((s) => s.status);
  const toggleLike = useLibrary((s) => s.toggleLike);
  const openMenu = useUi((s) => s.openMenu);

  const measure = useCallback(() => {
    if (!scrollEl || !listRef.current) return;
    const sr = scrollEl.getBoundingClientRect();
    const lr = listRef.current.getBoundingClientRect();
    const top = sr.top - lr.top;
    const start = Math.max(0, Math.floor(top / ROW) - 12);
    const end = Math.min(rows.length, start + Math.ceil(sr.height / ROW) + 24);
    setRange((r) => (r[0] === start && r[1] === end ? r : [start, end]));
  }, [scrollEl, rows.length]);

  useLayoutEffect(measure, [measure]);
  useEffect(() => {
    if (!scrollEl) return;
    scrollEl.addEventListener("scroll", measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(scrollEl);
    return () => {
      scrollEl.removeEventListener("scroll", measure);
      ro.disconnect();
    };
  }, [scrollEl, measure]);
  useEffect(() => setSelected(new Set()), [rows]);

  const select = (i: number, e: React.MouseEvent) => {
    setSelected((prev) => {
      const next = new Set(e.ctrlKey || e.metaKey ? prev : []);
      if (e.shiftKey && anchor.current !== null) {
        const [a, b] = [Math.min(anchor.current, i), Math.max(anchor.current, i)];
        for (let k = a; k <= b; k++) next.add(k);
      } else if ((e.ctrlKey || e.metaKey) && prev.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
    if (!e.shiftKey) anchor.current = i;
  };

  const contextMenu = (i: number, e: React.MouseEvent) => {
    e.preventDefault();
    const sel = selected.has(i) ? [...selected].sort((a, b) => a - b) : [i];
    if (!selected.has(i)) setSelected(new Set([i]));
    openMenu(e.clientX, e.clientY, menu(sel.map((k) => rows[k])));
  };

  if (!rows.length) return <div className="muted px-4 py-10 text-center text-[13px]">{emptyText}</div>;

  const cols = showAlbum ? COLS_ALBUM : COLS;
  const [start, end] = range;
  return (
    <div role="grid" aria-rowcount={rows.length}>
      <div
        className="sticky top-0 z-10 grid items-center gap-3 border-b px-3 py-2 text-[10px] font-bold uppercase tracking-[0.16em] backdrop-blur"
        style={{ gridTemplateColumns: cols, borderColor: "rgb(var(--silver))", color: "rgb(var(--ink) / .55)", background: "rgb(var(--ice) / .85)" }}
      >
        <span className="text-center">#</span>
        <span>Title</span>
        {showAlbum && <span>{showAdded ? "Album · Added" : "Album"}</span>}
        <span />
        <span className="text-right"><Icon name="clock" size={14} className="ml-auto" /></span>
        <span />
      </div>
      <div ref={listRef} style={{ height: rows.length * ROW, position: "relative" }}>
        {rows.slice(start, end).map((row, k) => {
          const i = start + k;
          return (
            <Row
              key={`${row.track.key}-${i}`}
              row={row}
              index={i}
              top={i * ROW}
              cols={cols}
              showAlbum={showAlbum}
              showAdded={showAdded}
              numbered={numbered}
              current={row.track.key === currentKey}
              playing={row.track.key === currentKey && status === "playing"}
              selected={selected.has(i)}
              onSelect={select}
              onPlay={onPlay}
              onMenu={contextMenu}
              onLike={row.local ? () => void toggleLike(row.local!.id) : undefined}
            />
          );
        })}
      </div>
    </div>
  );
}

interface RowProps {
  row: TrackRow;
  index: number;
  top: number;
  cols: string;
  showAlbum: boolean;
  showAdded: boolean;
  numbered: boolean;
  current: boolean;
  playing: boolean;
  selected: boolean;
  onSelect: (i: number, e: React.MouseEvent) => void;
  onPlay: (i: number) => void;
  onMenu: (i: number, e: React.MouseEvent) => void;
  onLike?: () => void;
}

const Row = memo(function Row({ row, index, top, cols, showAlbum, showAdded, numbered, current, playing, selected, onSelect, onPlay, onMenu, onLike }: RowProps) {
  const t = row.track;
  const liked = row.local?.liked;
  return (
    <div
      role="row"
      tabIndex={0}
      data-current={current}
      data-selected={selected}
      className="row group absolute inset-x-0"
      style={{ top, gridTemplateColumns: cols }}
      onClick={(e) => onSelect(index, e)}
      onDoubleClick={() => onPlay(index)}
      onKeyDown={(e) => e.key === "Enter" && onPlay(index)}
      onContextMenu={(e) => onMenu(index, e)}
    >
      <div className="flex items-center justify-center text-[12px] tabular-nums" style={{ color: "rgb(var(--ink) / .55)" }}>
        <span className={`group-hover:hidden ${current ? "hidden" : ""}`}>{numbered ? index + 1 : ""}</span>
        {current && (
          <span className="mini-eq group-hover:hidden" data-paused={!playing}>
            <i /><i /><i />
          </span>
        )}
        <button
          className="hidden h-7 w-7 items-center justify-center rounded-full text-ocean group-hover:flex"
          aria-label={`Play ${t.title}`}
          onClick={(e) => {
            e.stopPropagation();
            onPlay(index);
          }}
        >
          <Icon name="play" size={16} />
        </button>
      </div>
      <div className="flex min-w-0 items-center gap-3">
        <Cover src={t.artwork} seed={t.album || t.title} size={38} rounded="rounded-md" />
        <div className="min-w-0">
          <div className={`truncate text-[13.5px] font-semibold ${current ? "text-ocean" : ""}`}>{t.title}</div>
          <div className="muted flex items-center gap-1.5 truncate text-[12px]">
            {t.source === "spotify" && <Icon name="spotify" size={12} />}
            <span className="truncate">{t.artist}</span>
          </div>
        </div>
      </div>
      {showAlbum && (
        <div className="muted min-w-0 truncate text-[12.5px]">
          {t.album}
          {showAdded && row.addedAt ? <span className="opacity-70"> · {relativeTime(row.addedAt)}</span> : null}
        </div>
      )}
      <div className="flex justify-center">
        {onLike && (
          <button
            className={`icon-btn h-7 w-7 ${liked ? "text-ocean" : "opacity-0 group-hover:opacity-100"}`}
            aria-label={liked ? "Remove from Liked Songs" : "Add to Liked Songs"}
            onClick={(e) => {
              e.stopPropagation();
              onLike();
            }}
          >
            <Icon name={liked ? "heartFill" : "heart"} size={15} />
          </button>
        )}
      </div>
      <div className="muted text-right text-[12px] tabular-nums">{formatTime(t.duration)}</div>
      <button
        className="icon-btn h-7 w-7 opacity-0 group-hover:opacity-100"
        aria-label="More options"
        onClick={(e) => {
          e.stopPropagation();
          onMenu(index, e);
        }}
      >
        <Icon name="more" size={16} />
      </button>
    </div>
  );
});
