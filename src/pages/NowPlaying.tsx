import { motion } from "framer-motion";
import { usePlayer } from "@/stores/player";
import { useUi } from "@/stores/ui";
import { useLyrics } from "@/hooks/useLyrics";
import { useCurrentLike } from "@/hooks/useCurrentLike";
import { Cover } from "@/components/Cover";
import { Icon } from "@/components/Icon";
import { Visualizer } from "@/components/Visualizer";
import { LyricsView } from "@/components/LyricsView";
import { EmptyState } from "@/components/MediaCard";

export function NowPlaying() {
  const track = usePlayer((s) => s.queue[s.index] ?? null);
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const jump = usePlayer((s) => s.jump);
  const navigate = useUi((s) => s.navigate);
  const lyrics = useLyrics(track, true);
  const { liked, toggle } = useCurrentLike();

  if (!track) {
    return (
      <EmptyState icon="nowPlaying" title="Nothing is playing" body="Start a song from your library, a playlist or Spotify and it will appear here with its visualizer and lyrics.">
        <button className="gloss gloss-primary px-5 py-2" onClick={() => navigate({ name: "library" })}>Open library</button>
      </EmptyState>
    );
  }
  const upNext = queue.slice(index + 1, index + 5);

  return (
    <div className="grid h-full grid-cols-1 gap-5 pt-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="panel scroll-area relative flex flex-col items-center p-6">
        <div className="pointer-events-none absolute inset-0 opacity-80" style={{ background: "radial-gradient(400px 300px at 50% 20%, rgb(var(--sky) / .5), transparent 70%)" }} />
        <motion.div key={track.key} initial={{ opacity: 0, scale: 0.94, rotateY: -12 }} animate={{ opacity: 1, scale: 1, rotateY: 0 }} transition={{ type: "spring", stiffness: 160, damping: 20 }} className="relative" style={{ perspective: 800 }}>
          <Cover src={track.artwork} seed={track.album || track.title} size={250} rounded="rounded-2xl" />
          <div className="pointer-events-none absolute -bottom-[52px] left-0 h-[48px] w-full overflow-hidden rounded-2xl opacity-30" style={{ transform: "scaleY(-1)", maskImage: "linear-gradient(0deg, black, transparent)", WebkitMaskImage: "linear-gradient(0deg, rgba(0,0,0,.7), transparent 80%)" }}>
            <Cover src={track.artwork} seed={track.album || track.title} size={250} rounded="rounded-2xl" />
          </div>
        </motion.div>
        <div className="relative mt-14 w-full text-center">
          <h1 className="font-brand line-clamp-2 text-[26px] font-bold tracking-wide">{track.title}</h1>
          <p className="muted mt-1 text-[14px]">{track.artist}{track.album ? ` · ${track.album}` : ""}</p>
          <button className={`gloss mt-3 px-4 py-1.5 ${liked ? "gloss-primary" : ""}`} onClick={() => void toggle()}>
            <Icon name={liked ? "heartFill" : "heart"} size={15} /> {liked ? "Liked" : "Like"}
          </button>
        </div>
        <div className="lcd relative mt-4 h-[96px] w-full shrink-0 p-2">
          <Visualizer className="h-full w-full" bars={56} />
        </div>
        {track.source === "spotify" && <p className="muted relative mt-2 text-[11.5px]">Playing through Spotify Connect, so the visualizer runs in ambient mode.</p>}
      </div>
      <div className="flex min-h-0 flex-col gap-5">
        <div className="panel flex min-h-[320px] flex-1 flex-col overflow-hidden">
          <div className="panel-title"><Icon name="lyrics" size={14} /> Lyrics</div>
          <div className="min-h-0 flex-1"><LyricsView state={lyrics} large /></div>
        </div>
        <div className="panel overflow-hidden">
          <div className="panel-title"><Icon name="queue" size={14} /> Up next</div>
          <div className="p-2">
            {upNext.map((t, i) => (
              <button key={t.key + i} className="row w-full text-left" style={{ gridTemplateColumns: "40px minmax(0,1fr)" }} onClick={() => jump(index + 1 + i)}>
                <Cover src={t.artwork} seed={t.album || t.title} size={36} rounded="rounded-md" />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{t.title}</span>
                  <span className="muted block truncate text-[12px]">{t.artist}</span>
                </span>
              </button>
            ))}
            {!upNext.length && <p className="muted p-3 text-[12.5px]">Nothing queued after this song.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
