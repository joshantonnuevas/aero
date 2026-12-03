import type { PlayableTrack, Track } from "@/types";
import { localToPlayable, usePlayer } from "@/stores/player";
import { useLibrary } from "@/stores/library";
import { usePlaylists } from "@/stores/playlists";
import { useUi, type MenuItem } from "@/stores/ui";
import { isTauri } from "./ipc";

export function playLocal(list: Track[], index: number, shuffle = false) {
  usePlayer.getState().playTracks(list.map(localToPlayable), index, shuffle ? { shuffle: true } : undefined);
}

/** Context-menu items for one or more local tracks. */
export function localTrackMenu(tracks: Track[], extra: MenuItem[] = []): MenuItem[] {
  const ui = useUi.getState();
  const player = usePlayer.getState();
  const playables = tracks.map(localToPlayable);
  const single = tracks.length === 1 ? tracks[0] : null;
  const playlists = usePlaylists.getState().playlists;
  const ids = tracks.map((t) => t.id);
  const items: MenuItem[] = [
    { label: single ? "Play" : `Play ${tracks.length} songs`, icon: "play", onClick: () => player.playTracks(playables, 0) },
    { label: "Play next", icon: "queue", onClick: () => player.playNext(playables) },
    { label: "Add to queue", icon: "addQueue", onClick: () => player.enqueue(playables) },
    { divider: true, label: "" },
    {
      label: "Add to playlist",
      icon: "playlist",
      submenu: [
        { label: "New playlist…", icon: "plus", onClick: () => ui.openModal({ type: "new-playlist", trackIds: ids }) },
        ...(playlists.length ? [{ divider: true, label: "" } as MenuItem] : []),
        ...playlists.map((p) => ({ label: p.name, icon: "playlist", onClick: () => void usePlaylists.getState().addTracks(p.id, ids) })),
      ],
    },
  ];
  if (single) {
    items.push({
      label: single.liked ? "Remove from Liked Songs" : "Add to Liked Songs",
      icon: single.liked ? "heartFill" : "heart",
      onClick: () => void useLibrary.getState().toggleLike(single.id),
    });
    items.push({ divider: true, label: "" });
    items.push({ label: "Go to album", icon: "disc", onClick: () => ui.navigate({ name: "album", artist: single.albumArtist || single.artist, album: single.album }) });
    items.push({ label: "Go to artist", icon: "mic", onClick: () => ui.navigate({ name: "artist", artist: single.artist }) });
    if (isTauri) {
      items.push({
        label: "Show in folder",
        icon: "folder",
        onClick: async () => {
          const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
          await revealItemInDir(single.path).catch(() => undefined);
        },
      });
    }
  }
  items.push(...extra);
  items.push({ divider: true, label: "" });
  items.push({
    label: single ? "Remove from library" : `Remove ${tracks.length} from library`,
    icon: "trash",
    danger: true,
    onClick: () =>
      ui.openModal({
        type: "confirm",
        title: "Remove from library?",
        body: single
          ? `“${single.title}” will be removed from AERØ and from any playlists. The file on your computer is not deleted.`
          : `${tracks.length} songs will be removed from AERØ and from any playlists. Files on your computer are not deleted.`,
        confirmLabel: "Remove",
        danger: true,
        onConfirm: () => useLibrary.getState().removeTracks(ids),
      }),
  });
  return items;
}

export function spotifyTrackMenu(t: PlayableTrack): MenuItem[] {
  const ui = useUi.getState();
  const player = usePlayer.getState();
  const items: MenuItem[] = [
    { label: "Play", icon: "play", onClick: () => player.playTracks([t], 0) },
    { label: "Play next", icon: "queue", onClick: () => player.playNext([t]) },
    { label: "Add to queue", icon: "addQueue", onClick: () => player.enqueue([t]) },
  ];
  if (t.albumId) items.push({ divider: true, label: "" }, { label: "Go to album", icon: "disc", onClick: () => ui.navigate({ name: "spotify-album", id: t.albumId! }) });
  if (t.artistId) items.push({ label: "Go to artist", icon: "mic", onClick: () => ui.navigate({ name: "spotify-artist", id: t.artistId! }) });
  if (t.spotifyId) {
    items.push({ divider: true, label: "" }, {
      label: "Open in Spotify",
      icon: "external",
      onClick: async () => {
        const url = `https://open.spotify.com/track/${t.spotifyId}`;
        if (isTauri) (await import("@tauri-apps/plugin-opener")).openUrl(url);
        else window.open(url, "_blank");
      },
    });
  }
  return items;
}
