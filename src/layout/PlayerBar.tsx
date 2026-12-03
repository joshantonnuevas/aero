import { motion } from "framer-motion";
import { usePlayer } from "@/stores/player";
import { useUi } from "@/stores/ui";
import { useShallow } from "zustand/react/shallow";
import { formatTime } from "@/lib/format";
import { useCurrentLike } from "@/hooks/useCurrentLike";
import { Cover } from "@/components/Cover";
import { Icon } from "@/components/Icon";
import { Marquee } from "@/components/Marquee";
import { Slider } from "@/components/Slider";
import { Visualizer } from "@/components/Visualizer";
import { DevicePicker } from "@/components/DevicePicker";

export function TransportButtons({ size = "lg" }: { size?: "lg" | "sm" }) {
  const status = usePlayer((s) => s.status);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const hasTrack = usePlayer((s) => s.index >= 0);
  const p = usePlayer.getState();
  const playing = status === "playing" || status === "loading";
  const big = size === "lg" ? 52 : 40;
  return (
    <div className="flex items-center gap-2">
      {size === "lg" && (
        <button className="icon-btn relative" data-active={shuffle} onClick={p.toggleShuffle} aria-label="Shuffle" aria-pressed={shuffle} title="Shuffle (S)">
          <Icon name="shuffle" size={18} />
        </button>
      )}
      <button className="icon-btn h-9 w-9" onClick={p.prev} disabled={!hasTrack} aria-label="Previous" title="Previous (Ctrl+←)">
        <Icon name="prev" size={20} />
      </button>
      <motion.button
        whileTap={{ scale: 0.92 }}
        className="orb flex items-center justify-center text-white"
        style={{ width: big, height: big }}
        onClick={p.togglePlay}
        aria-label={playing ? "Pause" : "Play"}
        title="Play / pause (Space)"
      >
        {status === "loading" ? (
          <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-white/40 border-t-white" />
        ) : (
          <Icon name={playing ? "pause" : "play"} size={size === "lg" ? 24 : 18} className={playing ? "" : "ml-0.5"} style={{ filter: "drop-shadow(0 1px 1px rgb(38 61 80 / .5))" }} />
        )}
      </motion.button>
      <button className="icon-btn h-9 w-9" onClick={() => p.next()} disabled={!hasTrack} aria-label="Next" title="Next (Ctrl+→)">
        <Icon name="next" size={20} />
      </button>
      {size === "lg" && (
        <button className="icon-btn relative" data-active={repeat !== "off"} onClick={p.cycleRepeat} aria-label={`Repeat: ${repeat}`} title={`Repeat: ${repeat} (R)`}>
          <Icon name="repeat" size={18} />
          {repeat === "one" && <span className="repeat-badge">1</span>}
        </button>
      )}
    </div>
  );
}

export function ProgressRow({ compact = false }: { compact?: boolean }) {
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const seek = usePlayer((s) => s.seek);
  const has = usePlayer((s) => s.index >= 0);
  return (
    <div className="flex w-full items-center gap-2">
      <span className={`lcd px-1.5 text-center tabular-nums ${compact ? "w-[46px] text-[15px]" : "w-[58px] text-[18px]"} leading-tight`}>{formatTime(position)}</span>
      <Slider value={position} max={duration || 0} onChange={() => undefined} onCommit={seek} label="Seek" className="flex-1" disabled={!has} format={formatTime} />
      <span className={`lcd px-1.5 text-center tabular-nums ${compact ? "w-[46px] text-[15px]" : "w-[58px] text-[18px]"} leading-tight`}>{formatTime(duration)}</span>
    </div>
  );
}

export function VolumeControl({ width = 110 }: { width?: number }) {
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const setVolume = usePlayer((s) => s.setVolume);
  const toggleMute = usePlayer((s) => s.toggleMute);
  const icon = muted || volume === 0 ? "mute" : volume < 0.5 ? "volumeLow" : "volume";
  return (
    <div className="flex items-center gap-1.5">
      <button className="icon-btn" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"} title="Mute (M)">
        <Icon name={icon} size={18} />
      </button>
      <div style={{ width }}>
        <Slider value={muted ? 0 : volume} max={1} onChange={setVolume} label="Volume" format={(v) => `${Math.round(v * 100)}%`} />
      </div>
    </div>
  );
}

export function PlayerBar() {
  const { liked, toggle, track } = useCurrentLike();
  const deviceName = usePlayer((s) => s.deviceName);
  const ui = useUi(
    useShallow((s) => ({ lyricsOpen: s.lyricsOpen, queueOpen: s.queueOpen, navigate: s.navigate, setMini: s.setMini, toggleLyrics: s.toggleLyrics, toggleQueue: s.toggleQueue })),
  );

  return (
    <footer className="panel relative z-10 mx-2 mb-2 grid h-[108px] shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] items-center gap-4 px-4">
      <div className="pointer-events-none absolute inset-x-6 top-0 h-px" style={{ background: "linear-gradient(90deg, transparent, #fff, transparent)" }} />
      {/* Now playing */}
      <div className="flex min-w-0 items-center gap-3">
        {track ? (
          <>
            <button onClick={() => ui.navigate({ name: "now-playing" })} aria-label="Open Now Playing" className="shrink-0">
              <motion.div key={track.key} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
                <Cover src={track.artwork} seed={track.album || track.title} size={64} rounded="rounded-lg" />
              </motion.div>
            </button>
            <div className="min-w-0 flex-1">
              <Marquee text={track.title} className="text-[14px] font-bold" />
              <button
                className="muted block max-w-full truncate text-left text-[12.5px] hover:underline"
                onClick={() =>
                  track.source === "spotify"
                    ? track.artistId && ui.navigate({ name: "spotify-artist", id: track.artistId })
                    : ui.navigate({ name: "artist", artist: track.artist })
                }
              >
                {track.artist}
              </button>
              <div className="mt-1 flex items-center gap-1.5">
                <span
                  className="rounded-full px-2 py-[1px] text-[9.5px] font-bold uppercase tracking-[0.15em] text-white"
                  style={{ background: track.source === "spotify" ? "linear-gradient(180deg,#5fcf8e,#2e9e62)" : "linear-gradient(180deg, rgb(var(--sky)), rgb(var(--ocean)))" }}
                >
                  {track.source === "spotify" ? "Spotify Connect" : "Local"}
                </span>
                {track.source === "spotify" && deviceName && <span className="muted truncate text-[11px]">on {deviceName}</span>}
              </div>
            </div>
            <button className={`icon-btn ${liked ? "text-ocean" : ""}`} onClick={() => void toggle()} aria-label={liked ? "Unlike" : "Like"} title="Like (L)">
              <Icon name={liked ? "heartFill" : "heart"} size={18} />
            </button>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <Cover seed="aero" size={64} rounded="rounded-lg" />
            <div>
              <div className="text-[14px] font-bold">Nothing playing</div>
              <div className="muted text-[12px]">Pick a song to start the music</div>
            </div>
          </div>
        )}
      </div>

      {/* Transport */}
      <div className="flex flex-col items-center gap-3">
        <TransportButtons />
        <ProgressRow />
      </div>

      {/* Extras */}
      <div className="flex min-w-0 items-center justify-end gap-1">
        <div className="lcd mr-1 hidden h-[34px] w-[96px] overflow-hidden p-1 xl:block">
          <Visualizer className="h-full w-full" bars={16} style="bars" peaks={false} />
        </div>
        <button className="icon-btn relative" data-active={ui.lyricsOpen} onClick={ui.toggleLyrics} aria-label="Lyrics" title="Lyrics (Y)">
          <Icon name="lyrics" size={18} />
        </button>
        <button className="icon-btn relative" data-active={ui.queueOpen} onClick={ui.toggleQueue} aria-label="Queue" title="Queue (Q)">
          <Icon name="queue" size={18} />
        </button>
        <DevicePicker />
        <button className="icon-btn" onClick={() => ui.setMini(true)} aria-label="Mini player" title="Mini player (Ctrl+M)">
          <Icon name="mini" size={18} />
        </button>
        <VolumeControl />
      </div>
    </footer>
  );
}
