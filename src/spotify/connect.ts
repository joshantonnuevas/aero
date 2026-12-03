// Spotify Connect playback: AERØ keeps its own queue and asks the user's
// Spotify app to play each Spotify track (this PC by default, or any device
// picked in the player bar), then
// mirrors progress by polling. Requires Spotify Premium.
import type { PlayableTrack } from "@/types";
import { useSettings } from "@/stores/settings";
import { useSpotify } from "@/stores/spotify";
import { useUi } from "@/stores/ui";
import { api, isTauri } from "@/lib/ipc";
import type { SpDevice } from "./types";
import { SpotifyError, spotify } from "./api";

export interface ConnectTick {
  position: number;
  duration: number;
  playing: boolean;
  deviceName: string | null;
}

interface Handlers {
  tick: (t: ConnectTick) => void;
  ended: () => void;
  takenOver: () => void;
}

let handlers: Handlers | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let currentUri: string | null = null;
let deviceId: string | null = null;
let lastProgress = 0;
let lastDuration = 0;
let ignoreUntil = 0;
// After a seek, Spotify keeps reporting the old position for a moment (and a
// poll may already be in flight). Hold the new position until Spotify catches up.
let lastPollAt = 0;
let lastPlaying = false;
let mismatches = 0;
let seekTarget: number | null = null;
let seekUntil = 0;

function staleAfterSeek(progressMs: number): boolean {
  if (seekTarget === null) return false;
  if (Date.now() > seekUntil || Math.abs(progressMs - seekTarget) < 1500) {
    seekTarget = null;
    return false;
  }
  return true;
}

export function bindConnect(h: Handlers) {
  handlers = h;
}

/** True for the Spotify desktop app (or another Connect target) on this PC. */
export function isThisPc(d: SpDevice, computerName: string): boolean {
  if (d.type !== "Computer") return false;
  return !computerName || d.name.trim().toLowerCase() === computerName.trim().toLowerCase();
}

let computerName: string | null = null;
async function thisComputerName(): Promise<string> {
  if (computerName === null) computerName = await api.appInfo().then((i) => i.computerName ?? "").catch(() => "");
  return computerName;
}

/**
 * Picks where Spotify tracks play. A device the user chose in the device menu
 * wins; otherwise AERØ plays on this PC. If Spotify isn't running here, AERØ
 * starts the desktop app and waits for it to come online.
 */
export function pickDevice(devices: SpDevice[], preferred: string | null, computerName: string): SpDevice | null {
  const usable = devices.filter((d) => d.id && !d.is_restricted);
  const chosen = preferred ? usable.find((d) => d.id === preferred) : undefined;
  if (chosen) return chosen;
  const computers = usable.filter((d) => d.type === "Computer");
  return (
    computers.find((d) => isThisPc(d, computerName) && d.is_active) ??
    computers.find((d) => isThisPc(d, computerName)) ??
    computers.find((d) => d.is_active) ??
    computers[0] ??
    null
  );
}

async function resolveDevice(): Promise<string> {
  const preferred = useSettings.getState().spotifyDeviceId;
  const name = await thisComputerName();
  let pick = pickDevice(await useSpotify.getState().loadDevices(), preferred, name);
  if (!pick && isTauri) {
    useUi.getState().toast("Opening Spotify on this PC…", "info");
    await api.spotifyOpenDesktop().catch(() => undefined);
    for (let i = 0; i < 12 && !pick; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      pick = pickDevice(await useSpotify.getState().loadDevices(), preferred, name);
    }
  }
  if (!pick) {
    throw new SpotifyError(
      404,
      "Spotify isn't open on this PC. Open the Spotify app on your computer (and sign in), then press play again. To play on another device, choose it from the devices button.",
      "NO_ACTIVE_DEVICE",
    );
  }
  return pick.id!;
}

/** Moves Spotify playback to another device (from the player bar's device menu). */
export async function connectTransfer(id: string, play: boolean): Promise<void> {
  deviceId = id;
  ignoreUntil = Date.now() + 2500;
  await spotify.transfer(id, play);
}

export async function connectPlay(track: PlayableTrack, startAt = 0): Promise<void> {
  if (!track.uri) return;
  deviceId = await resolveDevice();
  currentUri = track.uri;
  mismatches = 0;
  lastPollAt = 0;
  lastPlaying = false;
  seekTarget = startAt > 0 ? startAt * 1000 : null;
  seekUntil = Date.now() + 4000;
  lastProgress = startAt * 1000;
  lastDuration = track.duration * 1000;
  ignoreUntil = Date.now() + 2500;
  await spotify.play({ uris: [track.uri], position_ms: Math.round(startAt * 1000) }, deviceId);
  startPolling();
}

export async function connectResume(): Promise<void> {
  ignoreUntil = Date.now() + 1500;
  await spotify.play(undefined, deviceId);
  startPolling();
}

export async function connectPause(): Promise<void> {
  ignoreUntil = Date.now() + 1500;
  await spotify.pause(deviceId).catch(() => undefined);
}

export async function connectSeek(sec: number): Promise<void> {
  lastProgress = sec * 1000;
  seekTarget = sec * 1000;
  seekUntil = Date.now() + 4000;
  ignoreUntil = Date.now() + 1500;
  await spotify.seek(sec * 1000, deviceId);
}

let volTimer: ReturnType<typeof setTimeout> | null = null;
export function connectVolume(v: number) {
  if (!currentUri) return;
  if (volTimer) clearTimeout(volTimer);
  volTimer = setTimeout(() => void spotify.volume(v * 100, deviceId).catch(() => undefined), 250);
}

export function connectStop() {
  if (timer) clearInterval(timer);
  timer = null;
  currentUri = null;
}

export function isConnectActive() {
  return currentUri !== null;
}

function startPolling() {
  if (timer) return;
  timer = setInterval(() => void poll(), 1000);
}

async function poll() {
  if (!currentUri || !handlers) return;
  let s;
  const sentAt = performance.now();
  try {
    s = await spotify.playback();
  } catch {
    return;
  }
  // The position Spotify reports is from roughly halfway through the request;
  // move it forward by that much so lyrics and the bar aren't running late.
  if (s?.is_playing && s.progress_ms != null) {
    const half = Math.min(1500, (performance.now() - sentAt) / 2);
    s = { ...s, progress_ms: Math.min(s.item?.duration_ms ?? Infinity, s.progress_ms + half) };
  }
  if (s?.item?.uri === currentUri && staleAfterSeek(s.progress_ms ?? 0)) return;
  if (Date.now() < ignoreUntil) {
    if (s?.item?.uri === currentUri) handlers.tick({ position: (s.progress_ms ?? 0) / 1000, duration: s.item.duration_ms / 1000, playing: s.is_playing, deviceName: s.device?.name ?? null });
    return;
  }
  // Where the song should be by now. Windows slows timers right down while
  // AERØ is minimized, so polls can be far apart; without this, Spotify moving
  // on after our song ended looked like someone else taking over.
  const elapsed = lastPlaying && lastPollAt ? Date.now() - lastPollAt : 0;
  const nearEnd = lastDuration > 0 && lastProgress + elapsed >= lastDuration - 4000;
  if (!s || !s.item) {
    if (nearEnd) {
      connectStop();
      handlers.ended();
    }
    return;
  }
  const sameTrack = s.item.uri === currentUri || s.item.linked_from?.uri === currentUri;
  if (!sameTrack) {
    if (nearEnd) {
      connectStop();
      handlers.ended();
      return;
    }
    // Spotify can briefly report the previous item while switching; only
    // treat it as a takeover when it's still different on the next poll.
    if (++mismatches < 2) return;
    connectStop();
    handlers.takenOver();
    return;
  }
  mismatches = 0;
  const progress = s.progress_ms ?? 0;
  const finished = !s.is_playing && (progress === 0 || progress >= s.item.duration_ms - 1500) && nearEnd;
  lastProgress = progress;
  lastDuration = s.item.duration_ms;
  lastPollAt = Date.now();
  lastPlaying = s.is_playing;
  if (finished) {
    connectStop();
    handlers.ended();
    return;
  }
  handlers.tick({ position: progress / 1000, duration: s.item.duration_ms / 1000, playing: s.is_playing, deviceName: s.device?.name ?? null });
}
