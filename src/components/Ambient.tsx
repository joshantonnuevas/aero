// The animated "desktop" behind AERØ: drifting aqua light, a slow aurora
// ribbon, glossy bubbles rising and a few twinkling sparkles. Everything moves
// with CSS transforms and opacity only (GPU-composited, no layout or repaint),
// stops while the window is hidden, and is skipped entirely with reduced motion.
import { memo } from "react";
import { useSettings } from "@/stores/settings";

// Fixed layout so the scene is the same on every launch (and never re-randomises on re-render).
const BUBBLES = [
  { x: 6, s: 34, d: 26, delay: -3 },
  { x: 17, s: 18, d: 21, delay: -14 },
  { x: 29, s: 46, d: 33, delay: -9 },
  { x: 41, s: 14, d: 19, delay: -1 },
  { x: 55, s: 28, d: 28, delay: -20 },
  { x: 66, s: 52, d: 37, delay: -6 },
  { x: 77, s: 20, d: 23, delay: -12 },
  { x: 88, s: 38, d: 30, delay: -25 },
  { x: 95, s: 16, d: 20, delay: -8 },
];
const SPARKLES = [
  { x: 12, y: 18, s: 14, delay: 0 },
  { x: 34, y: 8, s: 10, delay: 1.7 },
  { x: 58, y: 22, s: 16, delay: 3.1 },
  { x: 81, y: 12, s: 12, delay: 0.9 },
  { x: 92, y: 46, s: 10, delay: 2.4 },
  { x: 7, y: 62, s: 12, delay: 4.2 },
  { x: 47, y: 78, s: 14, delay: 1.2 },
  { x: 72, y: 88, s: 10, delay: 3.6 },
];

export const Ambient = memo(function Ambient() {
  const on = useSettings((s) => s.ambient && !s.reduceMotion);
  if (!on) return null;
  return (
    <div className="ambient pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
      <div className="ambient-blob" style={{ left: "-10%", top: "-15%", width: "60vw", height: "60vw", animationDuration: "46s" }} />
      <div className="ambient-blob ambient-blob-b" style={{ right: "-15%", top: "20%", width: "55vw", height: "55vw", animationDuration: "58s", animationDelay: "-20s" }} />
      <div className="ambient-blob ambient-blob-c" style={{ left: "25%", bottom: "-30%", width: "50vw", height: "50vw", animationDuration: "52s", animationDelay: "-35s" }} />
      <svg className="ambient-aurora" viewBox="0 0 1600 300" preserveAspectRatio="none">
        <defs>
          <linearGradient id="aero-aurora" x1="0" x2="1">
            <stop offset="0" stopColor="rgb(var(--sky))" stopOpacity="0" />
            <stop offset=".25" stopColor="rgb(var(--sky))" stopOpacity=".55" />
            <stop offset=".5" stopColor="#ffffff" stopOpacity=".7" />
            <stop offset=".75" stopColor="rgb(var(--ocean))" stopOpacity=".45" />
            <stop offset="1" stopColor="rgb(var(--sky))" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 170 C 200 90 400 250 800 150 S 1400 60 1600 160 L1600 210 C 1400 110 1200 290 800 200 S 200 140 0 220 Z" fill="url(#aero-aurora)" />
      </svg>
      {BUBBLES.map((b, i) => (
        <span key={i} className="ambient-bubble" style={{ left: `${b.x}%`, width: b.s, height: b.s, animationDuration: `${b.d}s`, animationDelay: `${b.delay}s` }} />
      ))}
      {SPARKLES.map((p, i) => (
        <svg key={i} className="ambient-sparkle" viewBox="0 0 20 20" style={{ left: `${p.x}%`, top: `${p.y}%`, width: p.s, height: p.s, animationDelay: `${p.delay}s` }}>
          <path d="M10 0 C11 7 13 9 20 10 C13 11 11 13 10 20 C9 13 7 11 0 10 C7 9 9 7 10 0Z" fill="#fff" />
        </svg>
      ))}
      <div className="ambient-scan" />
    </div>
  );
});
