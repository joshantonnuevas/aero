// AERØ's local audio engine.
//
// Two <audio> "decks" feed a Web Audio graph so tracks can crossfade:
//
//   deck A ─ gainA ┐
//                  ├─ preamp ─ 10-band EQ ─ master volume ─ analyser ─ speakers
//   deck B ─ gainB ┘
//
// Files are streamed from disk by WebView2 through Tauri's asset protocol,
// which supports range requests, so seeking works for every format the
// browser engine decodes (MP3, FLAC, WAV, AAC/M4A, OGG Vorbis, Opus, WebM).

export const EQ_BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

type Listener<T> = (v: T) => void;

export interface EngineEvents {
  time: { current: number; duration: number };
  state: "playing" | "paused" | "loading" | "idle";
  ended: void;
  error: string;
}

interface Deck {
  el: HTMLAudioElement;
  gain: GainNode | null;
  source: MediaElementAudioSourceNode | null;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private decks: Deck[];
  private active = 0;
  private preamp: GainNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private master: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private listeners: { [K in keyof EngineEvents]?: Set<Listener<EngineEvents[K]>> } = {};
  private volume = 0.8;
  private muted = false;
  private eqGains: number[] = EQ_BANDS.map(() => 0);
  private eqEnabled = true;
  private loadToken = 0;
  private fadeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.decks = [this.makeDeck(), this.makeDeck()];
  }

  private makeDeck(): Deck {
    const el = new Audio();
    el.preload = "auto";
    el.crossOrigin = "anonymous";
    const deck: Deck = { el, gain: null, source: null };
    el.addEventListener("timeupdate", () => {
      if (this.decks[this.active] === deck) this.emit("time", { current: el.currentTime, duration: el.duration || 0 });
    });
    el.addEventListener("durationchange", () => {
      if (this.decks[this.active] === deck) this.emit("time", { current: el.currentTime, duration: el.duration || 0 });
    });
    el.addEventListener("playing", () => this.decks[this.active] === deck && this.emit("state", "playing"));
    el.addEventListener("pause", () => this.decks[this.active] === deck && !el.ended && this.emit("state", "paused"));
    el.addEventListener("waiting", () => this.decks[this.active] === deck && this.emit("state", "loading"));
    el.addEventListener("ended", () => this.decks[this.active] === deck && this.emit("ended", undefined));
    el.addEventListener("error", () => {
      if (this.decks[this.active] !== deck || !el.src) return;
      const code = el.error?.code;
      const msg =
        code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED
          ? "This file can't be played (missing or unsupported format)."
          : code === MediaError.MEDIA_ERR_DECODE
            ? "This file looks damaged and couldn't be decoded."
            : "The file couldn't be read.";
      this.emit("error", msg);
    });
    return deck;
  }

  /** Builds the Web Audio graph on first use (must follow a user gesture). */
  private ensureGraph() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx({ latencyHint: "playback" });
    this.ctx = ctx;
    this.preamp = ctx.createGain();
    this.filters = EQ_BANDS.map((freq, i) => {
      const f = ctx.createBiquadFilter();
      f.type = i === 0 ? "lowshelf" : i === EQ_BANDS.length - 1 ? "highshelf" : "peaking";
      f.frequency.value = freq;
      f.Q.value = 1.1;
      f.gain.value = 0;
      return f;
    });
    this.master = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.78;

    let node: AudioNode = this.preamp;
    for (const f of this.filters) {
      node.connect(f);
      node = f;
    }
    node.connect(this.master);
    this.master.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    for (const d of this.decks) {
      d.source = ctx.createMediaElementSource(d.el);
      d.gain = ctx.createGain();
      d.source.connect(d.gain);
      d.gain.connect(this.preamp);
    }
    this.decks[this.active].gain!.gain.value = 1;
    this.decks[1 - this.active].gain!.gain.value = 0;
    this.applyVolume();
    this.applyEq();
  }

  on<K extends keyof EngineEvents>(evt: K, fn: Listener<EngineEvents[K]>): () => void {
    const all = this.listeners as Record<string, Set<Listener<EngineEvents[K]>> | undefined>;
    const set = (all[evt] ??= new Set());
    set.add(fn);
    return () => set.delete(fn);
  }

  private emit<K extends keyof EngineEvents>(evt: K, v: EngineEvents[K]) {
    (this.listeners[evt] as Set<Listener<EngineEvents[K]>> | undefined)?.forEach((fn) => fn(v));
  }

  get current(): HTMLAudioElement {
    return this.decks[this.active].el;
  }

  get currentTime(): number {
    return this.current.currentTime || 0;
  }

  get duration(): number {
    return this.current.duration || 0;
  }

  get isPlaying(): boolean {
    return !this.current.paused && !this.current.ended;
  }

  /**
   * Loads a track. With `crossfade > 0` and something already playing, the new
   * track starts on the idle deck and the two are faded over `crossfade` seconds.
   */
  async load(url: string, opts: { autoplay?: boolean; startAt?: number; crossfade?: number } = {}): Promise<void> {
    const token = ++this.loadToken;
    const fade = opts.crossfade ?? 0;
    const canFade = fade > 0 && this.isPlaying && !!this.ctx;
    if (opts.autoplay) this.ensureGraph();
    await this.ctx?.resume().catch(() => undefined);

    if (this.fadeTimer) {
      clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }

    const prev = this.decks[this.active];
    const nextIdx = canFade ? 1 - this.active : this.active;
    const next = this.decks[nextIdx];

    if (!canFade) {
      // Silence and reset the idle deck in case a fade was interrupted.
      const idle = this.decks[1 - this.active];
      idle.el.pause();
      if (idle.gain && this.ctx) idle.gain.gain.setValueAtTime(0, this.ctx.currentTime);
    }

    this.emit("state", "loading");
    next.el.src = url;
    next.el.load();
    if (opts.startAt && opts.startAt > 0) {
      await new Promise<void>((resolve) => {
        const done = () => {
          next.el.removeEventListener("loadedmetadata", done);
          resolve();
        };
        next.el.addEventListener("loadedmetadata", done);
        setTimeout(done, 3000);
      });
      if (token !== this.loadToken) return;
      try {
        next.el.currentTime = opts.startAt;
      } catch {
        /* ignore */
      }
    }
    if (token !== this.loadToken) return;

    this.active = nextIdx;
    if (canFade && this.ctx && prev.gain && next.gain) {
      const now = this.ctx.currentTime;
      next.gain.gain.cancelScheduledValues(now);
      next.gain.gain.setValueAtTime(0.0001, now);
      next.gain.gain.exponentialRampToValueAtTime(1, now + fade);
      prev.gain.gain.cancelScheduledValues(now);
      prev.gain.gain.setValueAtTime(Math.max(prev.gain.gain.value, 0.0001), now);
      prev.gain.gain.linearRampToValueAtTime(0, now + fade);
      this.fadeTimer = setTimeout(() => {
        prev.el.pause();
        prev.el.removeAttribute("src");
        prev.el.load();
      }, fade * 1000 + 100);
    } else if (next.gain && this.ctx) {
      next.gain.gain.cancelScheduledValues(this.ctx.currentTime);
      next.gain.gain.setValueAtTime(1, this.ctx.currentTime);
    }

    if (opts.autoplay) {
      await this.play();
    } else {
      this.emit("state", "paused");
      this.emit("time", { current: next.el.currentTime, duration: next.el.duration || 0 });
    }
  }

  async play(): Promise<void> {
    this.ensureGraph();
    await this.ctx?.resume().catch(() => undefined);
    const el = this.current;
    try {
      await el.play();
    } catch (e) {
      // Load failures are reported by the element's own "error" event; only report other refusals here.
      const name = (e as DOMException)?.name;
      if (name !== "AbortError" && name !== "NotSupportedError" && !el.error) this.emit("error", "Playback couldn't start for this file.");
    }
  }

  pause() {
    this.current.pause();
  }

  stop() {
    for (const d of this.decks) {
      d.el.pause();
      d.el.removeAttribute("src");
      d.el.load();
    }
    this.emit("state", "idle");
    this.emit("time", { current: 0, duration: 0 });
  }

  seek(t: number) {
    const el = this.current;
    if (!isFinite(el.duration)) return;
    el.currentTime = Math.max(0, Math.min(t, el.duration - 0.05));
    this.emit("time", { current: el.currentTime, duration: el.duration });
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    this.applyVolume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.applyVolume();
  }

  private applyVolume() {
    // Perceptual curve: slider position squared.
    const g = this.muted ? 0 : this.volume * this.volume;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(g, this.ctx.currentTime, 0.02);
    else for (const d of this.decks) d.el.volume = g;
  }

  setEq(gains: number[], enabled = this.eqEnabled) {
    this.eqGains = EQ_BANDS.map((_, i) => gains[i] ?? 0);
    this.eqEnabled = enabled;
    this.applyEq();
  }

  private applyEq() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.filters.forEach((f, i) => f.gain.setTargetAtTime(this.eqEnabled ? this.eqGains[i] : 0, t, 0.03));
    // Lower the preamp when bands are boosted so the EQ doesn't clip.
    const maxBoost = this.eqEnabled ? Math.max(0, ...this.eqGains) : 0;
    this.preamp?.gain.setTargetAtTime(Math.pow(10, -maxBoost / 2 / 20), t, 0.03);
  }

  /** Fills `out` with frequency magnitudes (0–255). Returns false when no audio graph exists yet. */
  frequencyData(out: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(out);
    return true;
  }

  waveformData(out: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteTimeDomainData(out);
    return true;
  }

  get binCount(): number {
    return this.analyser?.frequencyBinCount ?? 1024;
  }

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }
}

export const engine = new AudioEngine();
