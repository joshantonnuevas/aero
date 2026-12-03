// Shared types for AERØ. Backend structs serialize as camelCase.

export interface Track {
  id: number;
  path: string;
  title: string;
  artist: string;
  album: string;
  albumArtist: string | null;
  genre: string | null;
  year: number | null;
  trackNo: number | null;
  discNo: number | null;
  duration: number;
  artwork: string | null;
  format: string;
  bitrate: number | null;
  sampleRate: number | null;
  fileSize: number;
  liked: boolean;
  likedAt: number | null;
  playCount: number;
  lastPlayed: number | null;
  addedAt: number;
}

export interface Playlist {
  id: number;
  name: string;
  description: string;
  artwork: string | null;
  createdAt: number;
  updatedAt: number;
  trackCount: number;
  duration: number;
  mosaic: string[];
}

export interface PlaylistEntry {
  entryId: number;
  position: number;
  addedAt: number;
  track: Track;
}

export interface HistoryEntry {
  id?: number;
  source: "local" | "spotify";
  trackId: number | null;
  uri: string | null;
  title: string;
  artist: string;
  album: string | null;
  artwork: string | null;
  duration: number | null;
  playedAt?: number;
}

export interface ImportSummary {
  added: number;
  updated: number;
  failed: number;
  removed: number;
  errors: string[];
}

export interface LibraryFolder {
  path: string;
  addedAt: number;
  trackCount: number;
}

export interface EqPreset {
  name: string;
  gains: number[];
  builtin?: boolean;
}

export interface Lyrics {
  synced: string | null;
  plain: string | null;
  instrumental: boolean;
  source: string;
}

export interface TokenSet {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scope: string;
}

export interface AppInfo {
  version: string;
  dataDir: string;
  tauriVersion: string;
  redirectUri: string;
  supportedFormats: string[];
  computerName: string;
}

/** A queue item. Local files play in AERØ; Spotify items play through Spotify Connect. */
export interface PlayableTrack {
  key: string;
  source: "local" | "spotify";
  localId?: number;
  path?: string;
  uri?: string;
  spotifyId?: string;
  title: string;
  artist: string;
  album: string;
  albumId?: string;
  artistId?: string;
  artwork: string | null;
  duration: number;
}

export type RepeatMode = "off" | "all" | "one";

export type Route =
  | { name: "home" }
  | { name: "search"; q?: string }
  | { name: "library"; tab?: LibraryTab }
  | { name: "liked" }
  | { name: "recent" }
  | { name: "playlists" }
  | { name: "playlist"; id: number }
  | { name: "mix"; id: string }
  | { name: "album"; artist: string; album: string }
  | { name: "artist"; artist: string }
  | { name: "spotify-playlist"; id: string }
  | { name: "spotify-album"; id: string }
  | { name: "spotify-artist"; id: string }
  | { name: "settings"; section?: string }
  | { name: "now-playing" };

export type LibraryTab = "songs" | "albums" | "artists" | "genres" | "folders";

export interface Album {
  key: string;
  title: string;
  artist: string;
  year: number | null;
  artwork: string | null;
  tracks: Track[];
}

export interface ArtistSummary {
  name: string;
  artwork: string | null;
  trackCount: number;
  albumCount: number;
  playCount: number;
}
