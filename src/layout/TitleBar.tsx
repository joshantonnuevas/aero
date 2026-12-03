import { isTauri } from "@/lib/ipc";
import { useUi } from "@/stores/ui";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";

async function win() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  return getCurrentWindow();
}

/** Custom XP-style title bar: glossy strip, drag region, navigation and window buttons. */
export function TitleBar() {
  const back = useUi((s) => s.back.length > 0);
  const fwd = useUi((s) => s.forward.length > 0);
  const goBack = useUi((s) => s.goBack);
  const goForward = useUi((s) => s.goForward);
  const navigate = useUi((s) => s.navigate);

  return (
    <div
      data-tauri-drag-region
      className="relative z-20 flex h-10 shrink-0 items-center gap-2 px-3"
      style={{
        background: "linear-gradient(180deg, rgba(255,255,255,.85) 0%, rgb(var(--baby) / .9) 48%, rgb(var(--sky) / .75) 52%, rgb(var(--baby) / .85) 100%)",
        borderBottom: "1px solid rgb(var(--sky))",
        boxShadow: "inset 0 1px 0 #fff, 0 1px 6px rgb(var(--navy) / .12)",
      }}
      onDoubleClick={async (e) => {
        if (isTauri && (e.target as HTMLElement).dataset.tauriDragRegion !== undefined) (await win()).toggleMaximize();
      }}
    >
      <div className="flex items-center gap-1">
        <button className="icon-btn h-7 w-7" disabled={!back} onClick={goBack} aria-label="Back" style={{ opacity: back ? 1 : 0.35 }}>
          <Icon name="back" size={15} />
        </button>
        <button className="icon-btn h-7 w-7" disabled={!fwd} onClick={goForward} aria-label="Forward" style={{ opacity: fwd ? 1 : 0.35 }}>
          <Icon name="forward" size={15} />
        </button>
      </div>
      <button
        className="ml-2 flex h-7 w-[300px] items-center gap-2 rounded-full px-3 text-left text-[12px]"
        style={{ background: "rgb(var(--surface) / .7)", border: "1px solid rgb(var(--sky))", color: "rgb(var(--ink) / .55)", boxShadow: "inset 0 1px 3px rgb(var(--navy) / .12)" }}
        onClick={() => navigate({ name: "search" })}
      >
        <Icon name="search" size={14} />
        <span className="flex-1">Search songs, artists, albums…</span>
        <kbd className="rounded border px-1 text-[10px]" style={{ borderColor: "rgb(var(--silver))" }}>Ctrl F</kbd>
      </button>
      <div data-tauri-drag-region className="flex-1 self-stretch" />
      <span data-tauri-drag-region className="font-brand pointer-events-none text-[11px] font-bold tracking-[0.4em] opacity-60">
        AERØ · MEDIA STATION
      </span>
      <div data-tauri-drag-region className="flex-1 self-stretch" />
      <LcdClock />
      {isTauri && (
        <div className="flex items-center gap-1.5">
          <WinBtn label="Minimize" icon="minimize" onClick={async () => (await win()).minimize()} />
          <WinBtn label="Maximize" icon="maximize" onClick={async () => (await win()).toggleMaximize()} />
          <WinBtn label="Close" icon="close" danger onClick={async () => (await win()).close()} />
        </div>
      )}
    </div>
  );
}

function WinBtn({ label, icon, onClick, danger }: { label: string; icon: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-[22px] w-[28px] items-center justify-center rounded-[6px] text-white transition-[filter] hover:brightness-110"
      style={{
        border: `1px solid ${danger ? "rgba(150,40,40,.55)" : "rgb(var(--ocean) / .7)"}`,
        background: danger
          ? "linear-gradient(180deg,#ffb3a8 0%,#ec6f5f 48%,#d9503f 52%,#e9705f 100%)"
          : "linear-gradient(180deg,#c6f0fd 0%,rgb(var(--sky)) 48%,rgb(var(--ocean)) 52%,rgb(var(--sky)) 100%)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,.8)",
        filter: "drop-shadow(0 1px 1px rgb(var(--navy) / .25))",
      }}
    >
      <Icon name={icon} size={11} />
    </button>
  );
}

/** Little retro LCD clock with a blinking colon. Re-renders once a minute at most. */
function LcdClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const d = new Date();
      setNow(d);
      t = setTimeout(tick, 60_000 - d.getSeconds() * 1000 - d.getMilliseconds() + 50);
    };
    tick();
    return () => clearTimeout(t);
  }, []);
  const h = now.getHours() % 12 || 12;
  const m = String(now.getMinutes()).padStart(2, "0");
  return (
    <span data-tauri-drag-region className="lcd pointer-events-none mr-1 hidden px-2 text-[17px] leading-[22px] tabular-nums sm:inline-block" aria-label={`${h}:${m}`}>
      {h}
      <span className="lcd-blink">:</span>
      {m}
      <span className="ml-1 text-[12px] opacity-70">{now.getHours() < 12 ? "AM" : "PM"}</span>
    </span>
  );
}
