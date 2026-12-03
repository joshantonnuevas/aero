import { useEffect, useRef } from "react";
import { usePlayer } from "@/stores/player";
import { useSettings } from "@/stores/settings";
import { useLivePosition } from "@/hooks/useLivePosition";
import { activeLine } from "@/lib/lrc";
import type { LyricsState } from "@/hooks/useLyrics";

export function LyricsView({ state, large = false }: { state: LyricsState; large?: boolean }) {
  const live = useLivePosition();
  const offset = useSettings((s) => s.lyricsOffset);
  const seek = usePlayer((s) => s.seek);
  const box = useRef<HTMLDivElement>(null);
  const idx = state.lines ? activeLine(state.lines, live + offset) : -1;

  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(`[data-line="${idx}"]`);
    if (el && box.current) {
      const target = el.offsetTop - box.current.clientHeight / 2 + el.clientHeight / 2;
      box.current.scrollTo({ top: target, behavior: "smooth" });
    }
  }, [idx]);

  const size = large ? "text-[24px] leading-[1.5]" : "text-[15px] leading-[1.6]";
  if (state.loading) return <p className="muted p-4 text-center">Looking for lyrics…</p>;
  if (state.error) return <p className="muted p-4 text-center">Lyrics are unavailable right now. {state.error}</p>;
  if (state.instrumental) return <p className="muted p-4 text-center">♪ Instrumental ♪</p>;
  if (!state.lines?.length && !state.plain) return <p className="muted p-4 text-center">No lyrics found for this song.</p>;

  return (
    <div ref={box} className="scroll-area relative h-full px-4 py-6">
      {state.lines?.length ? (
        state.lines.map((l, i) => (
          <button
            key={i}
            data-line={i}
            onClick={() => seek(l.time)}
            className={`block w-full py-1 text-left font-bold transition-all duration-300 ${size} ${
              i === idx ? "scale-[1.02] text-ocean" : i < idx ? "opacity-45" : "opacity-70 hover:opacity-100"
            }`}
            style={i === idx ? { textShadow: "0 0 18px rgb(var(--sky) / .9)" } : undefined}
          >
            {l.text || "♪"}
          </button>
        ))
      ) : (
        <>
          <p className="muted mb-3 text-[11px] uppercase tracking-[0.18em]">Unsynced lyrics</p>
          <pre className={`whitespace-pre-wrap font-ui font-semibold ${size}`}>{state.plain}</pre>
        </>
      )}
      {state.source && <p className="muted mt-6 text-[11px]">Lyrics provided by {state.source}</p>}
    </div>
  );
}
