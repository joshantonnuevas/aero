import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { useSettings, type ThemeName, type VisualizerStyle } from "@/stores/settings";
import { useSpotify } from "@/stores/spotify";
import { useLibrary } from "@/stores/library";
import { useUi, toast } from "@/stores/ui";
import { usePlayer } from "@/stores/player";
import { api, errorText, isTauri } from "@/lib/ipc";
import { importFilesFlow } from "@/lib/importActions";
import { EQ_BANDS, engine } from "@/engine/AudioEngine";
import { BUILTIN_PRESETS } from "@/engine/eqPresets";
import { SHORTCUTS } from "@/hooks/shortcutList";
import { pickImage } from "@/spotify/api";
import type { AppInfo, EqPreset } from "@/types";
import { Icon } from "@/components/Icon";
import { Cover } from "@/components/Cover";
import { LogoOrb, Wordmark } from "@/components/Logo";
import { Visualizer } from "@/components/Visualizer";
import { FolderList } from "./Library";

const SECTIONS = [
  { id: "appearance", label: "Appearance", icon: "palette" },
  { id: "audio", label: "Audio & EQ", icon: "eq" },
  { id: "library", label: "Music library", icon: "library" },
  { id: "spotify", label: "Spotify", icon: "spotify" },
  { id: "playback", label: "Playback", icon: "play" },
  { id: "shortcuts", label: "Shortcuts", icon: "keyboard" },
  { id: "startup", label: "Startup", icon: "power" },
  { id: "about", label: "About", icon: "info" },
];

function Card({ title, icon, children, desc }: { title: string; icon: string; children: ReactNode; desc?: string }) {
  return (
    <section className="panel mb-5 overflow-hidden">
      <div className="panel-title"><Icon name={icon} size={14} /> {title}</div>
      <div className="p-5">
        {desc && <p className="muted -mt-1 mb-4 text-[12.5px]">{desc}</p>}
        {children}
      </div>
    </section>
  );
}

function Toggle({ label, desc, checked, onChange }: { label: string; desc?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-6 py-2.5">
      <span>
        <span className="block text-[13.5px] font-semibold">{label}</span>
        {desc && <span className="muted block text-[12px]">{desc}</span>}
      </span>
      <button
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="relative h-[24px] w-[46px] shrink-0 rounded-full transition-colors"
        style={{
          border: "1px solid rgb(var(--ocean) / .5)",
          background: checked ? "linear-gradient(180deg, rgb(var(--sky)), rgb(var(--ocean)))" : "linear-gradient(180deg, rgb(var(--silver)), rgb(var(--ice)))",
          boxShadow: "inset 0 1px 3px rgb(var(--navy) / .25)",
        }}
      >
        <motion.span
          layout
          transition={{ type: "spring", stiffness: 600, damping: 35 }}
          className="absolute top-[2px] h-[18px] w-[18px] rounded-full"
          style={{ left: checked ? 24 : 2, background: "radial-gradient(circle at 50% 30%, #fff, rgb(var(--ice)))", boxShadow: "0 1px 3px rgb(var(--navy) / .4)" }}
        />
      </button>
    </label>
  );
}

const THEMES: { id: ThemeName; label: string; swatch: string[] }[] = [
  { id: "sky", label: "Aero Sky", swatch: ["#BDEBFA", "#82CDEB", "#42A5D1", "#263D50"] },
  { id: "frost", label: "Frost", swatch: ["#F4FBFE", "#D6F0FA", "#A0D6EC", "#2C3E50"] },
  { id: "lagoon", label: "Lagoon", swatch: ["#E2F9FA", "#B2ECF0", "#269ABC", "#183A4A"] },
  { id: "twilight", label: "Twilight", swatch: ["#263D50", "#34546C", "#82CDEB", "#E6F7FC"] },
];

function Appearance() {
  const s = useSettings();
  return (
    <Card title="Appearance" icon="palette" desc="Pick a skin. Every theme keeps AERØ's glossy light-blue identity.">
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {THEMES.map((t) => (
          <button key={t.id} onClick={() => s.set("theme", t.id)} className="card-tile text-left" style={s.theme === t.id ? { borderColor: "rgb(var(--ocean))", boxShadow: "0 0 0 3px rgb(var(--sky) / .45)" } : { borderColor: "rgb(var(--silver))" }}>
            <div className="mb-2 flex h-14 overflow-hidden rounded-lg">
              {t.swatch.map((c) => <span key={c} className="flex-1" style={{ background: c }} />)}
            </div>
            <div className="flex items-center justify-between text-[13px] font-bold">
              {t.label}
              {s.theme === t.id && <Icon name="check" size={15} className="text-ocean" />}
            </div>
          </button>
        ))}
      </div>
      <div className="mb-2 text-[13.5px] font-semibold">Visualizer style</div>
      <div className="mb-4 grid grid-cols-3 gap-3">
        {(["bars", "mirror", "wave"] as VisualizerStyle[]).map((v) => (
          <button key={v} onClick={() => s.set("visualizer", v)} className="card-tile" style={s.visualizer === v ? { borderColor: "rgb(var(--ocean))" } : { borderColor: "rgb(var(--silver))" }}>
            <div className="lcd mb-2 h-16 overflow-hidden p-1.5"><Visualizer className="h-full w-full" style={v} bars={24} /></div>
            <div className="text-center text-[12.5px] font-bold capitalize">{v === "bars" ? "LED bars" : v === "mirror" ? "Mirror" : "Oscilloscope"}</div>
          </button>
        ))}
      </div>
      <label className="mb-1 block text-[13.5px] font-semibold">Your name</label>
      <input className="field mb-3 max-w-sm" placeholder="Shown in the Home greeting" value={s.userName} maxLength={40} onChange={(e) => s.set("userName", e.target.value)} />
      <Toggle label="Background animation" desc="Drifting aqua light, rising bubbles and sparkles behind the app. Pauses automatically while AERØ is minimized." checked={s.ambient && !s.reduceMotion} onChange={(v) => s.set("ambient", v)} />
      <Toggle label="Reduce motion" desc="Calmer animations, no background animation and a still visualizer." checked={s.reduceMotion} onChange={(v) => s.set("reduceMotion", v)} />
    </Card>
  );
}

function Equalizer() {
  const s = useSettings();
  const [custom, setCustom] = useState<EqPreset[]>([]);
  const [name, setName] = useState("");
  useEffect(() => {
    void api.eqPresets().then(setCustom).catch(() => undefined);
  }, []);
  const presets = [...BUILTIN_PRESETS, ...custom];
  const apply = (gains: number[], preset: string) => {
    s.set("eqGains", gains);
    s.set("eqPreset", preset);
    engine.setEq(gains, s.eqEnabled);
  };
  const setBand = (i: number, v: number) => {
    const g = [...s.eqGains];
    g[i] = Math.round(v * 2) / 2;
    apply(g, "Custom");
  };
  return (
    <Card title="Equalizer" icon="eq" desc="A 10-band equalizer for local playback. (Spotify audio plays in the Spotify app, so use Spotify's own EQ there.)">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Toggle label="Equalizer on" checked={s.eqEnabled} onChange={(v) => { s.set("eqEnabled", v); engine.setEq(s.eqGains, v); }} />
        <select className="field ml-auto w-auto py-1.5 text-[12.5px]" value={presets.some((p) => p.name === s.eqPreset) ? s.eqPreset : "Custom"} onChange={(e) => { const p = presets.find((x) => x.name === e.target.value); if (p) apply(p.gains, p.name); }}>
          {!presets.some((p) => p.name === s.eqPreset) && <option value="Custom">Custom</option>}
          {presets.map((p) => <option key={p.name} value={p.name}>{p.name}{p.builtin ? "" : " (yours)"}</option>)}
        </select>
      </div>
      <div className="lcd mb-4 flex items-end justify-between gap-2 px-4 pb-3 pt-4" style={{ opacity: s.eqEnabled ? 1 : 0.5 }}>
        {EQ_BANDS.map((f, i) => (
          <div key={f} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-[15px] leading-none">{s.eqGains[i] > 0 ? "+" : ""}{s.eqGains[i]}</span>
            <input
              type="range"
              min={-12}
              max={12}
              step={0.5}
              value={s.eqGains[i]}
              onChange={(e) => setBand(i, Number(e.target.value))}
              aria-label={`${f} Hz`}
              className="range range-v h-[130px] w-[18px]"
              style={{ writingMode: "vertical-lr", direction: "rtl", "--fill": `${((s.eqGains[i] + 12) / 24) * 100}%` } as React.CSSProperties}
            />
            <span className="text-[15px] leading-none">{f >= 1000 ? `${f / 1000}k` : f}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className="gloss px-4 py-1.5" onClick={() => apply(BUILTIN_PRESETS[0].gains, "Flat")}>Reset</button>
        <input className="field ml-auto w-48 py-1.5" placeholder="Preset name" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
        <button className="gloss gloss-primary px-4 py-1.5" disabled={!name.trim() || BUILTIN_PRESETS.some((p) => p.name === name.trim())} onClick={async () => {
          try {
            await api.eqPresetSave(name.trim(), s.eqGains);
            setCustom(await api.eqPresets());
            s.set("eqPreset", name.trim());
            toast(`Saved preset “${name.trim()}”`, "success");
            setName("");
          } catch (e) { toast(errorText(e), "error"); }
        }}>Save preset</button>
        {custom.some((p) => p.name === s.eqPreset) && (
          <button className="gloss gloss-danger px-3 py-1.5" onClick={async () => { await api.eqPresetDelete(s.eqPreset); setCustom(await api.eqPresets()); s.set("eqPreset", "Custom"); }}>Delete preset</button>
        )}
      </div>
    </Card>
  );
}

function AudioSection() {
  const s = useSettings();
  return (
    <>
      <Equalizer />
      <Card title="Transitions" icon="wave">
        <div className="flex items-center gap-4">
          <span className="w-28 text-[13.5px] font-semibold">Crossfade</span>
          <input type="range" min={0} max={12} step={1} value={s.crossfade} onChange={(e) => s.set("crossfade", Number(e.target.value))} className="range max-w-sm flex-1" style={{ "--fill": `${(s.crossfade / 12) * 100}%` } as React.CSSProperties} aria-label="Crossfade seconds" />
          <span className="lcd w-16 px-2 text-center text-[18px]">{s.crossfade ? `${s.crossfade}s` : "OFF"}</span>
        </div>
        <p className="muted mt-2 text-[12px]">Blends the end of one local song into the next. Repeat-one and Spotify tracks always play without a crossfade.</p>
      </Card>
      <Card title="Lyrics timing" icon="lyrics">
        <div className="flex items-center gap-4">
          <span className="w-28 text-[13.5px] font-semibold">Lyrics offset</span>
          <input type="range" min={-2} max={2} step={0.1} value={s.lyricsOffset} onChange={(e) => s.set("lyricsOffset", Math.round(Number(e.target.value) * 10) / 10)} className="range max-w-sm flex-1" style={{ "--fill": `${((s.lyricsOffset + 2) / 4) * 100}%` } as React.CSSProperties} aria-label="Lyrics offset seconds" />
          <span className="lcd w-20 px-2 text-center text-[18px]">{s.lyricsOffset > 0 ? "+" : ""}{s.lyricsOffset.toFixed(1)}s</span>
        </div>
        <p className="muted mt-2 text-[12px]">If lyrics feel late, slide right so they appear earlier; slide left if they run ahead. <button className="font-bold text-ocean hover:underline" onClick={() => s.set("lyricsOffset", 0.3)}>Reset</button></p>
      </Card>
    </>
  );
}

function LibrarySection() {
  const tracks = useLibrary((s) => s.tracks);
  const rescan = useLibrary((s) => s.rescan);
  const importing = useLibrary((s) => s.importing);
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => void api.appInfo().then(setInfo).catch(() => undefined), []);
  return (
    <Card title="Music library" icon="library" desc={`${tracks.length.toLocaleString()} songs. Watched folders are rescanned on demand, and new files in them are added.`}>
      <FolderList />
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="gloss px-4 py-1.5" disabled={!!importing} onClick={rescan}><Icon name="refresh" size={14} /> Rescan folders</button>
        <button className="gloss px-4 py-1.5" disabled={!!importing} onClick={importFilesFlow}><Icon name="file" size={14} /> Import files</button>
      </div>
      {info && <p className="muted mt-3 text-[12px]">Supported formats: {info.supportedFormats.map((f) => f.toUpperCase()).join(", ")}. You can also drag files or folders onto the window.</p>}
    </Card>
  );
}

function SpotifySection() {
  const sp = useSpotify();
  const s = useSettings();
  const [clientId, setClientId] = useState(s.spotifyClientId);
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => void api.appInfo().then(setInfo).catch(() => undefined), []);
  useEffect(() => {
    if (sp.status === "connected") void sp.loadDevices();
  }, [sp.status]); // eslint-disable-line react-hooks/exhaustive-deps
  const redirect = info?.redirectUri ?? "http://127.0.0.1:43821/callback";

  return (
    <Card title="Spotify" icon="spotify">
      {sp.status === "connected" && sp.profile ? (
        <>
          <div className="mb-4 flex items-center gap-4">
            <Cover src={pickImage(sp.profile.images, 100)} seed={sp.profile.display_name ?? "me"} size={64} rounded="rounded-full" icon="user" />
            <div className="flex-1">
              <div className="text-[16px] font-bold">{sp.profile.display_name ?? sp.profile.id}</div>
              <div className="muted text-[12.5px]">Connected · {sp.playlists.length} playlists</div>
            </div>
            <button className="gloss gloss-danger px-4 py-1.5" onClick={sp.disconnect}>Disconnect</button>
          </div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[13.5px] font-semibold">Playback device</span>
            <button className="gloss px-3 py-1 text-[12px]" onClick={() => void sp.loadDevices()}><Icon name="refresh" size={13} /> Refresh</button>
          </div>
          <div className="mb-3 grid gap-2">
            <button className="row" data-current={!s.spotifyDeviceId} style={{ gridTemplateColumns: "24px 1fr auto", height: 44 }} onClick={() => s.set("spotifyDeviceId", null)}>
              <Icon name="mini" size={18} />
              <span className="text-left font-semibold">This PC <span className="muted font-normal">· Automatic (Spotify on this computer)</span></span>
            </button>
            {sp.devices.map((d) => (
              <button key={d.id ?? d.name} disabled={!d.id || d.is_restricted} className="row" data-current={s.spotifyDeviceId === d.id} style={{ gridTemplateColumns: "24px 1fr auto", height: 44 }} onClick={() => s.set("spotifyDeviceId", d.id)}>
                <Icon name={d.type === "Computer" ? "mini" : "speaker"} size={18} />
                <span className="text-left font-semibold">{d.name} <span className="muted font-normal">· {d.type}</span></span>
                {d.is_active && <span className="chip" data-active="true">Active</span>}
              </button>
            ))}
            {!sp.devices.length && <p className="muted text-[12.5px]">No devices online. Open the Spotify app on this PC, then press Refresh. AERØ also starts it for you when you press play.</p>}
          </div>
        </>
      ) : (
        <>
          <ol className="mb-4 list-decimal space-y-1.5 pl-5 text-[13px]">
            <li>Go to <ExtLink href="https://developer.spotify.com/dashboard">developer.spotify.com/dashboard</ExtLink> and create an app (choose “Web API”).</li>
            <li>Add this Redirect URI exactly: <CopyField value={redirect} /></li>
            <li>Under User Management, add the email of each Spotify account that will use AERØ.</li>
            <li>Copy the app's <b>Client ID</b> below and press Connect. No client secret is needed.</li>
          </ol>
          <div className="flex gap-2">
            <input className="field font-mono" placeholder="Spotify Client ID" value={clientId} onChange={(e) => setClientId(e.target.value)} spellCheck={false} />
            <button className="gloss gloss-primary shrink-0 px-5" disabled={sp.status === "connecting" || clientId.trim().length < 16} onClick={() => void sp.connect(clientId)}>
              {sp.status === "connecting" ? "Waiting for browser…" : "Connect"}
            </button>
          </div>
          {sp.error && <p className="mt-2 text-[12.5px] text-red-600">{sp.error}</p>}
          {!isTauri && <p className="muted mt-2 text-[12px]">Spotify sign-in runs in the desktop app.</p>}
        </>
      )}
      <div className="mt-5 rounded-xl p-4 text-[12.5px] leading-relaxed" style={{ background: "rgb(var(--baby) / .5)", border: "1px solid rgb(var(--silver))" }}>
        <div className="mb-1 font-bold">What Spotify allows</div>
        <ul className="list-disc space-y-1 pl-5">
          <li>AERØ browses your playlists, Liked Songs, top items and search through Spotify's official Web API.</li>
          <li>Spotify never gives apps the raw audio. Spotify tracks play through <b>Spotify Connect</b>: AERØ tells your Spotify app what to play and mirrors its progress. This needs <b>Spotify Premium</b> and an open Spotify app.</li>
          <li>Apps in development mode need the owner to have Premium, allow up to 5 listed users, and get up to 10 search results per type.</li>
          <li>The EQ, crossfade and visualizer work on local files, since Spotify's audio never passes through AERØ.</li>
        </ul>
      </div>
    </Card>
  );
}

function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <button className="font-bold text-ocean hover:underline" onClick={async () => (isTauri ? (await import("@tauri-apps/plugin-opener")).openUrl(href) : window.open(href, "_blank"))}>
      {children}
    </button>
  );
}

function CopyField({ value }: { value: string }) {
  return (
    <span className="ml-1 inline-flex items-center gap-1">
      <code className="lcd px-2 py-0.5 text-[15px]">{value}</code>
      <button className="icon-btn h-6 w-6" aria-label="Copy" onClick={async () => { await navigator.clipboard.writeText(value).catch(() => undefined); toast("Copied"); }}>
        <Icon name="file" size={13} />
      </button>
    </span>
  );
}

function PlaybackSection() {
  const s = useSettings();
  return (
    <Card title="Playback" icon="play">
      <Toggle label="Resume where I left off" desc="Reopen AERØ on the last song, position and queue." checked={s.resumeOnStartup} onChange={(v) => s.set("resumeOnStartup", v)} />
      <Toggle label="Song change notifications" desc="Show a Windows notification when a new song starts while AERØ is in the background." checked={s.notifications} onChange={(v) => s.set("notifications", v)} />
      <Toggle label="Mini player stays on top" desc="Keep the compact player above other windows." checked={s.miniAlwaysOnTop} onChange={(v) => s.set("miniAlwaysOnTop", v)} />
    </Card>
  );
}

function ShortcutSection() {
  const taken = useUi((u) => u.takenShortcuts);
  const s = useSettings();
  return (
    <Card title="Keyboard shortcuts" icon="keyboard">
      <Toggle label="Global shortcuts" desc="Control AERØ with Ctrl+Alt shortcuts even when it isn't focused. Media keys also work through Windows media controls." checked={s.globalShortcuts} onChange={(v) => s.set("globalShortcuts", v)} />
      {s.globalShortcuts && taken.length > 0 && (
        <p className="muted -mt-1 mb-3 text-[12px]">
          <Icon name="info" size={12} className="mr-1 inline text-ocean" />
          {taken.join(", ")} {taken.length === 1 ? "is" : "are"} already used by another app, so AERØ left {taken.length === 1 ? "it" : "them"} alone. The other shortcuts and your media keys still work.
        </p>
      )}
      <table className="mt-3 w-full text-[13px]">
        <tbody>
          {SHORTCUTS.map((sc) => (
            <tr key={sc.label} className="border-b last:border-0" style={{ borderColor: "rgb(var(--silver))" }}>
              <td className="py-1.5">{sc.label}</td>
              <td className="py-1.5 text-right">{sc.keys.map((k) => <kbd key={k} className="lcd ml-1 inline-block px-2 py-0.5 text-[15px] leading-none">{k}</kbd>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function StartupSection() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isTauri) return;
    void import("@tauri-apps/plugin-autostart").then((m) => m.isEnabled()).then(setEnabled).catch(() => setEnabled(false));
  }, []);
  return (
    <Card title="Startup" icon="power">
      <Toggle
        label="Launch AERØ when Windows starts"
        desc={isTauri ? "Adds AERØ to your startup apps." : "Available in the desktop app."}
        checked={!!enabled}
        onChange={async (v) => {
          if (!isTauri) return;
          try {
            const m = await import("@tauri-apps/plugin-autostart");
            if (v) await m.enable();
            else await m.disable();
            setEnabled(await m.isEnabled());
          } catch (e) {
            toast(errorText(e), "error");
          }
        }}
      />
    </Card>
  );
}

function About() {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const openModal = useUi((s) => s.openModal);
  const queue = usePlayer((s) => s.queue.length);
  useEffect(() => void api.appInfo().then(setInfo).catch(() => undefined), []);
  return (
    <Card title="About AERØ" icon="info">
      <div className="mb-4 flex items-center gap-4">
        <LogoOrb size={64} />
        <div>
          <Wordmark className="text-[28px]" />
          <div className="muted text-[12.5px]">Version {info?.version ?? "1.0.0"} · Tauri {info?.tauriVersion ?? "2"} · {queue} in queue</div>
        </div>
      </div>
      <p className="mb-3 text-[13px] leading-relaxed">A retro-futuristic media station: early-2000s desktop gloss, rebuilt with a Rust core, SQLite storage and a Web Audio engine.</p>
      {info && <p className="muted mb-3 break-all text-[12px]">Data folder: {info.dataDir}</p>}
      <p className="muted text-[12px]">Lyrics by LRCLIB. Spotify data via the Spotify Web API; Spotify is a trademark of Spotify AB and AERØ is not affiliated with it.</p>
      <button className="gloss mt-4 px-4 py-1.5" onClick={() => openModal({ type: "shortcuts" })}><Icon name="keyboard" size={14} /> Shortcuts</button>
    </Card>
  );
}

export function Settings() {
  const route = useUi((s) => s.route);
  const [section, setSection] = useState(route.name === "settings" ? route.section ?? "appearance" : "appearance");
  useEffect(() => {
    if (route.name === "settings" && route.section) setSection(route.section);
  }, [route]);
  return (
    <div className="flex gap-5 pt-2">
      <nav className="sticky top-0 w-[190px] shrink-0 self-start" aria-label="Settings sections">
        <h1 className="font-brand mb-3 px-2 text-[24px] font-bold tracking-wide">Settings</h1>
        {SECTIONS.map((s) => (
          <button key={s.id} className="nav-item mb-0.5" data-active={section === s.id} style={section === s.id ? { background: "rgb(var(--surface) / .85)", boxShadow: "inset 3px 0 0 rgb(var(--ocean))" } : undefined} onClick={() => setSection(s.id)}>
            <Icon name={s.icon} size={17} /> {s.label}
          </button>
        ))}
      </nav>
      <motion.div key={section} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="min-w-0 flex-1">
        {section === "appearance" && <Appearance />}
        {section === "audio" && <AudioSection />}
        {section === "library" && <LibrarySection />}
        {section === "spotify" && <SpotifySection />}
        {section === "playback" && <PlaybackSection />}
        {section === "shortcuts" && <ShortcutSection />}
        {section === "startup" && <StartupSection />}
        {section === "about" && <About />}
      </motion.div>
    </div>
  );
}
