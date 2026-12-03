import { usePlayer } from "@/stores/player";
import { useUi } from "@/stores/ui";
import { useSettings } from "@/stores/settings";
import { Cover } from "@/components/Cover";
import { Icon } from "@/components/Icon";
import { Marquee } from "@/components/Marquee";
import { Visualizer } from "@/components/Visualizer";
import { LogoOrb } from "@/components/Logo";
import { ProgressRow, TransportButtons, VolumeControl } from "./PlayerBar";

/** Compact floating player. The window itself is resized by useMiniWindow. */
export function MiniPlayer() {
  const track = usePlayer((s) => s.queue[s.index] ?? null);
  const setMini = useUi((s) => s.setMini);
  const onTop = useSettings((s) => s.miniAlwaysOnTop);
  const setSetting = useSettings((s) => s.set);
  return (
    <div className="desktop flex h-full flex-col p-1.5">
      <div className="panel flex h-full flex-col overflow-hidden">
        <div data-tauri-drag-region className="flex h-7 items-center gap-2 px-2" style={{ background: "linear-gradient(180deg,#fff,rgb(var(--baby)) 50%,rgb(var(--sky) / .7))", borderBottom: "1px solid rgb(var(--sky))" }}>
          <LogoOrb size={16} />
          <span data-tauri-drag-region className="font-brand flex-1 text-[10px] font-bold tracking-[0.3em]">AERØ MINI</span>
          <button className={`icon-btn no-led h-6 w-6 relative ${onTop ? "text-ocean" : ""}`} data-active={onTop} onClick={() => setSetting("miniAlwaysOnTop", !onTop)} aria-label="Always on top" title="Always on top">
            <Icon name="sparkle" size={13} />
          </button>
          <button className="icon-btn h-6 w-6" onClick={() => setMini(false)} aria-label="Back to full player" title="Full player">
            <Icon name="expand" size={13} />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 items-center gap-3 px-3">
          <Cover src={track?.artwork} seed={track?.album || track?.title || "aero"} size={74} rounded="rounded-lg" />
          <div className="min-w-0 flex-1">
            <Marquee text={track?.title ?? "Nothing playing"} className="text-[13.5px] font-bold" />
            <div className="muted mb-1 truncate text-[12px]">{track?.artist ?? "AERØ"}</div>
            <div className="flex items-center justify-between">
              <TransportButtons size="sm" />
              <div className="lcd ml-2 h-[30px] flex-1 overflow-hidden p-1">
                <Visualizer className="h-full w-full" bars={14} style="bars" peaks={false} />
              </div>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 px-3 pb-2">
          <div className="flex-1"><ProgressRow compact /></div>
          <VolumeControl width={60} />
        </div>
      </div>
    </div>
  );
}
