import { AnimatePresence, motion, Reorder, useDragControls } from "framer-motion";
import { useEffect, useState } from "react";
import { usePlayer } from "@/stores/player";
import { useUi } from "@/stores/ui";
import type { PlayableTrack } from "@/types";
import { formatTime } from "@/lib/format";
import { Cover } from "@/components/Cover";
import { Icon } from "@/components/Icon";

const SHOWN = 120;

function QueueItem({ t, onPlay, onRemove, onDrop }: { t: PlayableTrack; onPlay: () => void; onRemove: () => void; onDrop: () => void }) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={t}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      className="row group relative"
      style={{ gridTemplateColumns: "18px 40px minmax(0,1fr) 28px", height: 52 }}
      onDoubleClick={onPlay}
    >
      <span className="cursor-grab touch-none opacity-40 hover:opacity-90 active:cursor-grabbing" onPointerDown={(e) => controls.start(e)} aria-label="Drag to reorder">
        <Icon name="drag" size={14} />
      </span>
      <Cover src={t.artwork} seed={t.album || t.title} size={38} rounded="rounded-md" />
      <div className="min-w-0">
        <div className="truncate text-[13px] font-semibold">{t.title}</div>
        <div className="muted truncate text-[11.5px]">{t.artist} · {formatTime(t.duration)}</div>
      </div>
      <button className="icon-btn h-7 w-7 opacity-0 group-hover:opacity-100" onClick={onRemove} aria-label={`Remove ${t.title} from queue`}>
        <Icon name="close" size={12} />
      </button>
    </Reorder.Item>
  );
}

export function QueuePanel() {
  const open = useUi((s) => s.queueOpen);
  const toggle = useUi((s) => s.toggleQueue);
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const p = usePlayer.getState();
  const cur = queue[index];
  const upcoming = queue.slice(index + 1, index + 1 + SHOWN);
  const [order, setOrder] = useState(upcoming);
  useEffect(() => setOrder(queue.slice(index + 1, index + 1 + SHOWN)), [queue, index]);
  const rest = Math.max(0, queue.length - index - 1 - SHOWN);

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 40, opacity: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 34 }}
          className="panel ml-2 flex w-[330px] shrink-0 flex-col overflow-hidden"
          aria-label="Queue"
        >
          <div className="panel-title justify-between">
            <span className="flex items-center gap-2"><Icon name="queue" size={14} /> Play queue</span>
            <button className="icon-btn h-6 w-6" onClick={toggle} aria-label="Close queue"><Icon name="close" size={12} /></button>
          </div>
          <div className="scroll-area min-h-0 flex-1 px-2 py-3">
            <div className="mb-1 px-2 text-[10.5px] font-bold uppercase tracking-[0.18em] text-ocean">Now playing</div>
            {cur ? (
              <div className="row mb-4" data-current="true" style={{ gridTemplateColumns: "40px minmax(0,1fr)" }}>
                <Cover src={cur.artwork} seed={cur.album || cur.title} size={38} rounded="rounded-md" />
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-bold text-ocean">{cur.title}</div>
                  <div className="muted truncate text-[11.5px]">{cur.artist}</div>
                </div>
              </div>
            ) : (
              <p className="muted mb-4 px-2 text-[12px]">The queue is empty.</p>
            )}
            <div className="mb-1 flex items-center justify-between px-2">
              <span className="text-[10.5px] font-bold uppercase tracking-[0.18em] opacity-60">Next up · {queue.length - index - 1 > 0 ? queue.length - index - 1 : 0}</span>
              {upcoming.length > 0 && <button className="text-[11.5px] font-semibold text-ocean hover:underline" onClick={p.clearUpcoming}>Clear</button>}
            </div>
            <Reorder.Group axis="y" values={order} onReorder={setOrder} className="relative">
              {order.map((t) => (
                <QueueItem
                  key={t.key + queue.indexOf(t)}
                  t={t}
                  onPlay={() => p.jump(queue.indexOf(t))}
                  onRemove={() => p.removeAt(queue.indexOf(t))}
                  onDrop={() => p.replaceUpcoming(order)}
                />
              ))}
            </Reorder.Group>
            {rest > 0 && <p className="muted px-2 py-2 text-[12px]">+ {rest} more</p>}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
