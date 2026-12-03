import { AnimatePresence, motion } from "framer-motion";
import { usePlayer } from "@/stores/player";
import { useUi } from "@/stores/ui";
import { useLyrics } from "@/hooks/useLyrics";
import { Icon } from "@/components/Icon";
import { LyricsView } from "@/components/LyricsView";

export function LyricsPanel() {
  const open = useUi((s) => s.lyricsOpen);
  const toggle = useUi((s) => s.toggleLyrics);
  const track = usePlayer((s) => s.queue[s.index] ?? null);
  const lyrics = useLyrics(track, open);
  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 40, opacity: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 34 }}
          className="panel ml-2 flex w-[340px] shrink-0 flex-col overflow-hidden"
          aria-label="Lyrics"
        >
          <div className="panel-title justify-between">
            <span className="flex min-w-0 items-center gap-2"><Icon name="lyrics" size={14} /> <span className="truncate">{track ? track.title : "Lyrics"}</span></span>
            <button className="icon-btn h-6 w-6" onClick={toggle} aria-label="Close lyrics"><Icon name="close" size={12} /></button>
          </div>
          <div className="min-h-0 flex-1">
            {track ? <LyricsView state={lyrics} /> : <p className="muted p-4 text-center">Play a song to see its lyrics.</p>}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
