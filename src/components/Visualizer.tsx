import { useEffect, useRef } from "react";
import { engine } from "@/engine/AudioEngine";
import { usePlayer } from "@/stores/player";
import { useSettings, type VisualizerStyle } from "@/stores/settings";

interface Props {
  className?: string;
  bars?: number;
  style?: VisualizerStyle;
  /** Draw a peak cap above each bar (Winamp-style LEDs). */
  peaks?: boolean;
  segmented?: boolean;
}

function css(name: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v ? `rgb(${v.split(" ").join(",")})` : "#42A5D1";
}

/**
 * Music-reactive visualizer fed by the Web Audio analyser. Spotify Connect
 * audio plays outside AERØ, so for Spotify tracks it shows a calm ambient
 * pattern instead of pretending to react.
 */
export function Visualizer({ className = "", bars = 48, style, peaks = true, segmented = true }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const chosen = useSettings((s) => s.visualizer);
  const mode = style ?? chosen;
  const reduce = useSettings((s) => s.reduceMotion);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    let raf = 0;
    let w = 0;
    let h = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      w = c.clientWidth;
      h = c.clientHeight;
      c.width = Math.max(1, w * dpr);
      c.height = Math.max(1, h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(c);

    const freq = new Uint8Array(engine.binCount) as Uint8Array<ArrayBuffer>;
    const wave = new Uint8Array(2048) as Uint8Array<ArrayBuffer>;
    const levels = new Float32Array(bars);
    const caps = new Float32Array(bars);
    let ocean = css("--ocean");
    let sky = css("--sky");
    let navy = css("--navy");
    let frame = 0;
    let idleDrawn = false;
    let last = 0;

    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      // ~30 fps is plenty for this look and halves the work on the UI thread.
      if (t - last < 30) return;
      last = t;
      frame++;
      if (frame % 90 === 0) {
        ocean = css("--ocean");
        sky = css("--sky");
        navy = css("--navy");
      }
      const p = usePlayer.getState();
      const cur = p.queue[p.index];
      const playing = p.status === "playing";
      // Once paused and the bars have settled, draw one still frame and rest.
      let settled = !playing;
      for (let i = 0; settled && i < bars; i++) settled = levels[i] < 0.004 && caps[i] < 0.004;
      if (settled && idleDrawn) return;
      idleDrawn = settled;
      if (w < 2 || h < 2) return;
      const live = cur?.source === "local" && engine.frequencyData(freq);
      ctx.clearRect(0, 0, w, h);

      // Map FFT bins to log-spaced bars.
      const nyquist = engine.sampleRate / 2;
      for (let i = 0; i < bars; i++) {
        let target = 0;
        if (live && playing) {
          const lo = 40 * Math.pow(16000 / 40, i / bars);
          const hi = 40 * Math.pow(16000 / 40, (i + 1) / bars);
          const a = Math.floor((lo / nyquist) * freq.length);
          const b = Math.max(a + 1, Math.floor((hi / nyquist) * freq.length));
          let sum = 0;
          for (let k = a; k < b; k++) sum += freq[k];
          target = Math.pow(sum / (b - a) / 255, 1.4) * (0.85 + i / bars / 2);
        } else if (playing && cur?.source === "spotify") {
          target = 0.18 + 0.12 * Math.sin(t / 700 + i * 0.45) * Math.sin(t / 1300 + i * 0.2) + 0.06;
        }
        levels[i] += (Math.min(1, target) - levels[i]) * (target > levels[i] ? 0.55 : 0.12);
        caps[i] = Math.max(levels[i], caps[i] - 0.012);
      }

      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, ocean);
      grad.addColorStop(0.6, sky);
      grad.addColorStop(1, "#ffffff");

      if (mode === "wave") {
        ctx.lineWidth = 2;
        ctx.strokeStyle = ocean;
        ctx.shadowColor = sky;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        const ok = live && playing && engine.waveformData(wave);
        const n = 256;
        for (let i = 0; i < n; i++) {
          const x = (i / (n - 1)) * w;
          const v = ok ? (wave[Math.floor((i / n) * wave.length)] - 128) / 128 : playing ? 0.12 * Math.sin(t / 300 + i / 8) : 0;
          const y = h / 2 + v * (h / 2) * 0.9;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      } else {
        const gap = Math.max(1, w / bars / 5);
        const bw = w / bars - gap;
        const mirror = mode === "mirror";
        for (let i = 0; i < bars; i++) {
          const x = i * (bw + gap) + gap / 2;
          const bh = Math.max(2, levels[i] * (mirror ? h / 2 : h) * 0.95);
          ctx.fillStyle = grad;
          if (mirror) {
            ctx.globalAlpha = 1;
            ctx.fillRect(x, h / 2 - bh, bw, bh);
            ctx.globalAlpha = 0.35;
            ctx.fillRect(x, h / 2, bw, bh * 0.8);
            ctx.globalAlpha = 1;
          } else if (segmented && h > 30) {
            const seg = 4;
            for (let y = h - seg; y > h - bh; y -= seg + 1.5) ctx.fillRect(x, y, bw, seg);
          } else {
            ctx.fillRect(x, h - bh, bw, bh);
          }
          if (peaks && !mirror) {
            ctx.fillStyle = navy;
            ctx.globalAlpha = 0.65;
            ctx.fillRect(x, h - caps[i] * h * 0.95 - 3, bw, 2);
            ctx.globalAlpha = 1;
          }
        }
      }
    };
    if (reduce) {
      draw(1000);
      cancelAnimationFrame(raf);
    } else raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [bars, mode, peaks, segmented, reduce]);

  return <canvas ref={canvas} className={className} aria-hidden />;
}
