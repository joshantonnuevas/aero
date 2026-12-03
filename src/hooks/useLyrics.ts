import { useEffect, useState } from "react";
import { api, errorText } from "@/lib/ipc";
import { parseLrc, type LyricLine } from "@/lib/lrc";
import type { PlayableTrack } from "@/types";

export interface LyricsState {
  loading: boolean;
  lines: LyricLine[] | null;
  plain: string | null;
  instrumental: boolean;
  error: string | null;
  source: string | null;
}

const cache = new Map<string, LyricsState>();
const EMPTY: LyricsState = { loading: false, lines: null, plain: null, instrumental: false, error: null, source: null };

export function useLyrics(track: PlayableTrack | null, enabled: boolean): LyricsState {
  const [state, setState] = useState<LyricsState>(EMPTY);
  useEffect(() => {
    if (!track || !enabled) return;
    const hit = cache.get(track.key);
    if (hit) {
      setState(hit);
      return;
    }
    let alive = true;
    setState({ ...EMPTY, loading: true });
    const artist = track.artist.split(",")[0].trim();
    api
      .lyrics(track.title, artist, track.album || null, track.duration || null)
      .then((l) => {
        const s: LyricsState = {
          ...EMPTY,
          lines: l?.synced ? parseLrc(l.synced) : null,
          plain: l?.plain ?? null,
          instrumental: !!l?.instrumental,
          source: l?.source ?? null,
        };
        cache.set(track.key, s);
        if (alive) setState(s);
      })
      .catch((e) => alive && setState({ ...EMPTY, error: errorText(e) }));
    return () => {
      alive = false;
    };
  }, [track?.key, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return track ? state : EMPTY;
}
