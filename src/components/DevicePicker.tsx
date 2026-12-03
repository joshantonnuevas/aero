// Player-bar menu for choosing where Spotify tracks play. "This PC" (the
// default) follows the Spotify desktop app on this computer; picking another
// device moves the music there right away.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { api, errorText } from "@/lib/ipc";
import { connectTransfer, isConnectActive, isThisPc, pickDevice } from "@/spotify/connect";
import type { SpDevice } from "@/spotify/types";
import { usePlayer } from "@/stores/player";
import { useSettings } from "@/stores/settings";
import { useSpotify } from "@/stores/spotify";
import { toast } from "@/stores/ui";
import { Icon } from "./Icon";

export function DevicePicker() {
  const connected = useSpotify((s) => s.status === "connected");
  const devices = useSpotify((s) => s.devices);
  const loadDevices = useSpotify((s) => s.loadDevices);
  const preferred = useSettings((s) => s.spotifyDeviceId);
  const setSetting = useSettings((s) => s.set);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pcName, setPcName] = useState("");
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => void api.appInfo().then((i) => setPcName(i.computerName ?? "")).catch(() => undefined), []);

  useEffect(() => {
    if (!open) return;
    void loadDevices();
    const t = setInterval(() => void loadDevices(), 4000);
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      clearInterval(t);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, loadDevices]);

  if (!connected) return null;

  const target = pickDevice(devices, preferred, pcName);
  const hasPc = devices.some((d) => d.id && !d.is_restricted && d.type === "Computer");
  const onPc = !target || target.type === "Computer";

  const choose = async (d: SpDevice | null) => {
    setSetting("spotifyDeviceId", d?.id ?? null);
    const dest = d ?? pickDevice(devices, null, pcName);
    const { queue, index, status } = usePlayer.getState();
    if (!dest?.id || queue[index]?.source !== "spotify" || !isConnectActive()) return;
    try {
      await connectTransfer(dest.id, status === "playing" || status === "loading");
      toast(`Playing on ${dest.name}`, "success");
    } catch (e) {
      toast(errorText(e), "error");
    }
  };

  const openSpotify = async () => {
    setBusy(true);
    try {
      await api.spotifyOpenDesktop();
      for (let i = 0; i < 8; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const list = await loadDevices();
        if (list.some((d) => d.type === "Computer")) break;
      }
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={root} className="relative">
      <button
        className="icon-btn relative"
        data-active={open || !onPc}
        onClick={() => setOpen((o) => !o)}
        aria-label="Spotify playback device"
        aria-expanded={open}
        title={target ? `Spotify plays on ${target.name}` : "Choose where Spotify plays"}
      >
        <Icon name={onPc ? "mini" : "speaker"} size={18} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="panel absolute bottom-[calc(100%+14px)] right-[-8px] z-50 w-[300px] origin-bottom-right p-3"
            role="dialog"
            aria-label="Spotify playback device"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-ocean">Play Spotify on</span>
              <button className="icon-btn h-7 w-7" onClick={() => void loadDevices()} aria-label="Refresh devices" title="Refresh">
                <Icon name="refresh" size={14} />
              </button>
            </div>
            <div className="grid gap-1.5">
              <DeviceRow
                icon="mini"
                title="This PC"
                sub={hasPc ? "Automatic (Spotify on this computer)" : "Spotify isn't open here yet"}
                current={!preferred}
                onClick={() => void choose(null)}
              />
              {devices.map((d) => (
                <DeviceRow
                  key={d.id ?? d.name}
                  icon={d.type === "Computer" ? "mini" : "speaker"}
                  title={d.name}
                  sub={`${d.type}${isThisPc(d, pcName) && pcName ? " · this PC" : ""}${d.is_active ? " · active" : ""}`}
                  current={!!preferred && preferred === d.id}
                  disabled={!d.id || d.is_restricted}
                  onClick={() => void choose(d)}
                />
              ))}
            </div>
            {!hasPc && (
              <div className="mt-3 rounded-xl border border-white/70 bg-white/50 p-2.5 text-[12px]">
                <p className="mb-2">To hear Spotify through this PC, the Spotify desktop app needs to be open and signed in.</p>
                <button className="gloss w-full py-1.5 text-[12.5px]" disabled={busy} onClick={() => void openSpotify()}>
                  {busy ? "Waiting for Spotify…" : "Open Spotify on this PC"}
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DeviceRow(props: { icon: "mini" | "speaker"; title: string; sub: string; current: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      className="row"
      data-current={props.current}
      disabled={props.disabled}
      onClick={props.onClick}
      style={{ gridTemplateColumns: "22px 1fr 18px", height: 46 }}
    >
      <Icon name={props.icon} size={17} />
      <span className="min-w-0 text-left leading-tight">
        <span className="block truncate text-[13px] font-semibold">{props.title}</span>
        <span className="muted block truncate text-[11px]">{props.sub}</span>
      </span>
      {props.current ? <Icon name="check" size={15} className="text-ocean" /> : <span />}
    </button>
  );
}
