import { motion } from "framer-motion";
import { useUi } from "@/stores/ui";
import { usePlaylists } from "@/stores/playlists";
import { useSpotify } from "@/stores/spotify";
import { useLibrary } from "@/stores/library";
import type { Route } from "@/types";
import { Icon } from "@/components/Icon";
import { LogoOrb, Wordmark } from "@/components/Logo";
import { Cover, Mosaic } from "@/components/Cover";

const NAV: { label: string; icon: string; route: Route; match: Route["name"][] }[] = [
  { label: "Home", icon: "home", route: { name: "home" }, match: ["home"] },
  { label: "Search", icon: "search", route: { name: "search" }, match: ["search"] },
  { label: "Your Library", icon: "library", route: { name: "library" }, match: ["library", "album", "artist", "mix"] },
  { label: "Liked Songs", icon: "heart", route: { name: "liked" }, match: ["liked"] },
  { label: "Recently Played", icon: "clock", route: { name: "recent" }, match: ["recent"] },
  { label: "My Playlists", icon: "playlist", route: { name: "playlists" }, match: ["playlists", "spotify-playlist"] },
];

export function Sidebar() {
  const route = useUi((s) => s.route);
  const navigate = useUi((s) => s.navigate);
  const openModal = useUi((s) => s.openModal);
  const playlists = usePlaylists((s) => s.playlists);
  const spotifyStatus = useSpotify((s) => s.status);
  const profile = useSpotify((s) => s.profile);
  const importing = useLibrary((s) => s.importing);

  return (
    <aside className="panel flex w-[232px] shrink-0 flex-col overflow-hidden">
      <button className="flex items-center gap-2.5 px-4 pb-3 pt-4 text-left" onClick={() => navigate({ name: "home" })} aria-label="AERØ home">
        <motion.div whileHover={{ rotate: 25 }} transition={{ type: "spring", stiffness: 300 }}>
          <LogoOrb size={36} />
        </motion.div>
        <div>
          <Wordmark className="block text-[22px] leading-none" />
          <span className="text-[9.5px] font-bold uppercase tracking-[0.32em] text-ocean">Media Station</span>
        </div>
      </button>

      <nav className="flex flex-col gap-1 px-2" aria-label="Main">
        {NAV.map((n) => {
          const active = n.match.includes(route.name);
          return (
            <button key={n.label} className="nav-item" data-active={active} onClick={() => navigate(n.route)} aria-current={active ? "page" : undefined}>
              {active && (
                <motion.span
                  layoutId="nav-pill"
                  className="absolute inset-0 rounded-xl"
                  style={{
                    background: "linear-gradient(180deg, #fff 0%, rgb(var(--baby)) 55%, rgb(var(--sky) / .7) 100%)",
                    border: "1px solid rgb(var(--sky))",
                    boxShadow: "inset 0 1px 0 #fff, 0 2px 6px rgb(var(--ocean) / .25)",
                  }}
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
              <span className={`relative ${active ? "text-ocean" : ""}`}><Icon name={n.icon} size={19} /></span>
              <span className="relative">{n.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="mx-4 mb-1 mt-3 flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-60">Playlists</span>
        <button className="icon-btn h-6 w-6" onClick={() => openModal({ type: "new-playlist" })} aria-label="New playlist" title="New playlist">
          <Icon name="plus" size={14} />
        </button>
      </div>
      <div className="scroll-area flex min-h-0 flex-1 flex-col gap-1 px-2 pb-2">
        {playlists.map((p) => {
          const active = route.name === "playlist" && route.id === p.id;
          return (
            <button
              key={p.id}
              className="nav-item gap-2.5 py-1.5"
              data-active={active}
              style={active ? { background: "rgb(var(--baby) / .8)" } : undefined}
              onClick={() => navigate({ name: "playlist", id: p.id })}
            >
              {p.artwork ? <Cover src={p.artwork} seed={p.name} size={30} rounded="rounded-md" /> : <Mosaic images={p.mosaic} seed={p.name} size={30} rounded="rounded-md" />}
              <span className="min-w-0">
                <span className="block truncate text-[12.5px]">{p.name}</span>
                <span className="block text-[11px] font-normal opacity-60">{p.trackCount} songs</span>
              </span>
            </button>
          );
        })}
        {!playlists.length && (
          <button className="muted w-full rounded-xl border border-dashed px-3 py-3 text-[12px]" style={{ borderColor: "rgb(var(--sky))" }} onClick={() => openModal({ type: "new-playlist" })}>
            Create your first playlist
          </button>
        )}
      </div>

      {importing && (
        <div className="mx-3 mb-2 rounded-xl px-3 py-2 text-[11px]" style={{ background: "rgb(var(--baby) / .7)" }}>
          <div className="mb-1 flex justify-between font-bold">
            <span>Importing</span>
            <span>{importing.total ? `${importing.done}/${importing.total}` : "…"}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white">
            <div className="h-full rounded-full bg-ocean transition-all" style={{ width: importing.total ? `${(importing.done / importing.total) * 100}%` : "15%" }} />
          </div>
          <div className="muted mt-1 truncate">{importing.current}</div>
        </div>
      )}

      <div className="border-t px-2 py-2" style={{ borderColor: "rgb(var(--silver))" }}>
        <button className="nav-item py-1.5" onClick={() => navigate({ name: "settings", section: "spotify" })}>
          <span className={spotifyStatus === "connected" ? "text-ocean" : "opacity-60"}><Icon name="spotify" size={18} /></span>
          <span className="min-w-0 flex-1 truncate text-[12px]">
            {spotifyStatus === "connected" ? profile?.display_name ?? "Spotify connected" : spotifyStatus === "connecting" ? "Connecting…" : "Connect Spotify"}
          </span>
          <span className={`h-2 w-2 rounded-full ${spotifyStatus === "connected" ? "bg-emerald-400 shadow-[0_0_6px_#34d399]" : "bg-slate-300"}`} />
        </button>
        <button className="nav-item py-1.5" data-active={route.name === "settings"} onClick={() => navigate({ name: "settings" })}>
          <Icon name="settings" size={18} />
          <span>Settings</span>
        </button>
      </div>
    </aside>
  );
}
