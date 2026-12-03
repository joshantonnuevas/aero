import { useMemo, useState } from "react";
import { useLibrary } from "@/stores/library";
import { useSpotify } from "@/stores/spotify";
import { usePlayer, localToPlayable } from "@/stores/player";
import { localTrackMenu, playLocal, spotifyTrackMenu } from "@/lib/trackActions";
import { formatDuration, plural } from "@/lib/format";
import { spotify, toPlayable } from "@/spotify/api";
import { errorText } from "@/lib/ipc";
import { toast } from "@/stores/ui";
import type { PlayableTrack } from "@/types";
import { PageHeader } from "@/components/PageHeader";
import { TrackList } from "@/components/TrackList";
import { Icon } from "@/components/Icon";
import { PlayActions } from "./Collections";
import { useAsync } from "@/hooks/useAsync";

export function Liked() {
  const tracks = useLibrary((s) => s.tracks);
  const connected = useSpotify((s) => s.status === "connected");
  const [tab, setTab] = useState<"local" | "spotify">("local");
  const liked = useMemo(() => tracks.filter((t) => t.liked).sort((a, b) => (b.likedAt ?? 0) - (a.likedAt ?? 0)), [tracks]);
  const total = liked.reduce((s, t) => s + t.duration, 0);

  return (
    <div className="pt-2">
      <PageHeader
        kicker="Collection"
        title="Liked Songs"
        art={<div className="orb flex h-[176px] w-[176px] items-center justify-center rounded-2xl text-white" style={{ borderRadius: 18 }}><Icon name="heartFill" size={72} style={{ filter: "drop-shadow(0 2px 4px rgb(38 61 80 / .4))" }} /></div>}
        meta={tab === "local" ? `${plural(liked.length, "song")}, ${formatDuration(total)}` : "Saved on your Spotify account"}
        actions={tab === "local" ? <PlayActions tracks={liked} /> : undefined}
      />
      {connected && (
        <div className="mb-3 flex gap-2">
          <button className="chip" data-active={tab === "local"} onClick={() => setTab("local")}><Icon name="file" size={13} /> Local favourites</button>
          <button className="chip" data-active={tab === "spotify"} onClick={() => setTab("spotify")}><Icon name="spotify" size={13} /> Spotify Liked Songs</button>
        </div>
      )}
      {tab === "local" ? (
        <div className="panel p-2">
          <TrackList
            rows={liked.map((t) => ({ track: localToPlayable(t), local: t, addedAt: t.likedAt ?? undefined }))}
            showAdded
            onPlay={(i) => playLocal(liked, i)}
            menu={(rows) => localTrackMenu(rows.map((r) => r.local!))}
            emptyText="Tap the heart on any song to keep it here."
          />
        </div>
      ) : (
        <SpotifySaved />
      )}
    </div>
  );
}

function SpotifySaved() {
  const playTracks = usePlayer((s) => s.playTracks);
  const [extra, setExtra] = useState<{ tracks: PlayableTrack[]; added: number[] }>({ tracks: [], added: [] });
  const [loadingMore, setLoadingMore] = useState(false);
  const first = useAsync(async () => {
    const p = await spotify.savedTracks(0);
    return { tracks: p.items.map((i) => toPlayable(i.track)), added: p.items.map((i) => Date.parse(i.added_at)), total: p.total };
  }, []);
  if (first.loading) return <div className="panel skeleton h-60" />;
  if (first.error) return <p className="muted p-4">{first.error}</p>;
  const all = [...(first.data?.tracks ?? []), ...extra.tracks];
  const added = [...(first.data?.added ?? []), ...extra.added];
  const more = (first.data?.total ?? 0) > all.length;
  return (
    <div className="panel p-2">
      <TrackList rows={all.map((t, i) => ({ track: t, addedAt: added[i] }))} showAdded onPlay={(i) => playTracks(all, i)} menu={(rows) => spotifyTrackMenu(rows[0].track)} emptyText="No saved tracks on Spotify yet." />
      {more && (
        <div className="flex justify-center p-3">
          <button
            className="gloss px-5 py-1.5"
            disabled={loadingMore}
            onClick={async () => {
              setLoadingMore(true);
              try {
                const p = await spotify.savedTracks(all.length);
                setExtra((e) => ({ tracks: [...e.tracks, ...p.items.map((i) => toPlayable(i.track))], added: [...e.added, ...p.items.map((i) => Date.parse(i.added_at))] }));
              } catch (e) {
                toast(errorText(e), "error");
              } finally {
                setLoadingMore(false);
              }
            }}
          >
            {loadingMore ? "Loading…" : `Load more (${(first.data?.total ?? 0) - all.length} left)`}
          </button>
        </div>
      )}
    </div>
  );
}
