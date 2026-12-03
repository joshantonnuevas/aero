import { useEffect, useState } from "react";
import { engine } from "@/engine/AudioEngine";
import { usePlayer } from "@/stores/player";

/**
 * The playback position, kept smooth between updates. Local files read the
 * audio element directly; Spotify positions arrive about once a second, so
 * between polls the time is advanced from the last measurement.
 */
export function useLivePosition(hz = 12): number {
  const [pos, setPos] = useState(() => usePlayer.getState().position);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < 1000 / hz) return;
      last = now;
      const s = usePlayer.getState();
      const t = s.queue[s.index];
      let p = s.position;
      if (t?.source === "local" && engine.current.src) p = engine.currentTime;
      else if (s.status === "playing" && s.posAt) p = s.position + (now - s.posAt) / 1000;
      if (s.duration > 0) p = Math.min(p, s.duration);
      setPos((old) => (Math.abs(old - p) < 0.02 ? old : p));
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [hz]);
  return pos;
}
