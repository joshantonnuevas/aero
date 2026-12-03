// Minimal shapes of the Spotify Web API objects AERØ uses.
export interface SpImage { url: string; width: number | null; height: number | null }
export interface SpArtistRef { id: string; name: string; uri: string }
export interface SpAlbumRef {
  id: string; name: string; uri: string; images: SpImage[]; artists: SpArtistRef[];
  release_date?: string; album_type?: string; total_tracks?: number;
}
export interface SpTrack {
  id: string; name: string; uri: string; duration_ms: number; explicit?: boolean;
  artists: SpArtistRef[]; album?: SpAlbumRef; is_local?: boolean; type?: string;
  track_number?: number;
  /** Set when Spotify swapped in a regional copy of the track we asked for. */
  linked_from?: { uri: string; id?: string };
}
export interface SpArtist { id: string; name: string; uri: string; images?: SpImage[]; genres?: string[] }
export interface SpPlaylist {
  id: string; name: string; uri: string; description: string | null; images: SpImage[] | null;
  owner: { id: string; display_name?: string };
  items?: { total: number }; tracks?: { total: number };
}
export interface SpAlbum extends SpAlbumRef { tracks: Paging<SpTrack>; label?: string }
export interface Paging<T> { items: T[]; total: number; next: string | null; offset: number; limit: number }
export interface SpUser { id: string; display_name: string | null; images?: SpImage[]; product?: string }
export interface SpDevice { id: string | null; name: string; type: string; is_active: boolean; is_restricted: boolean; volume_percent: number | null }
export interface SpPlaybackState {
  device: SpDevice; is_playing: boolean; progress_ms: number | null; item: SpTrack | null;
  shuffle_state: boolean; repeat_state: string;
}
