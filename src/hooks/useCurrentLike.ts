import { useEffect, useState } from "react";
import { usePlayer } from "@/stores/player";
import { useLibrary } from "@/stores/library";
import { spotify } from "@/spotify/api";
import { toast } from "@/stores/ui";
import { errorText } from "@/lib/ipc";

/** Liked state + toggle for the current track, local or Spotify. */
export function useCurrentLike() {
  const cur = usePlayer((s) => s.queue[s.index] ?? null);
  const localLiked = useLibrary((s) => (cur?.localId != null ? s.byId.get(cur.localId)?.liked ?? false : false));
  const toggleLocal = useLibrary((s) => s.toggleLike);
  const [spLiked, setSpLiked] = useState(false);

  useEffect(() => {
    setSpLiked(false);
    if (cur?.source !== "spotify" || !cur.uri || !cur.spotifyId) return;
    let alive = true;
    spotify.isSaved(cur.uri, cur.spotifyId).then((v) => alive && setSpLiked(v)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [cur?.key, cur?.source, cur?.uri, cur?.spotifyId]);

  const liked = cur?.source === "spotify" ? spLiked : localLiked;
  const toggle = async () => {
    if (!cur) return;
    if (cur.source === "local" && cur.localId != null) return toggleLocal(cur.localId);
    if (cur.uri && cur.spotifyId) {
      try {
        await spotify.setSaved(cur.uri, cur.spotifyId, !spLiked);
        setSpLiked(!spLiked);
        toast(!spLiked ? "Saved to your Spotify Liked Songs" : "Removed from your Spotify Liked Songs", "success");
      } catch (e) {
        toast(errorText(e), "error");
      }
    }
  };
  return { liked, toggle, track: cur };
}
