export function LogoOrb({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <radialGradient id="lo-g" cx="38%" cy="28%" r="78%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".35" stopColor="#BDEBFA" />
          <stop offset=".75" stopColor="#42A5D1" />
          <stop offset="1" stopColor="#263D50" />
        </radialGradient>
        <linearGradient id="lo-s" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".95" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="url(#lo-g)" stroke="#E6F7FC" strokeWidth="2.5" />
      <ellipse cx="32" cy="19" rx="19" ry="10" fill="url(#lo-s)" />
      <circle cx="32" cy="34" r="11" fill="none" stroke="#fff" strokeWidth="5" />
      <path d="M23 45 41 23" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-brand font-black tracking-[0.22em] ${className}`}>
      <span className="shine-text">AERØ</span>
    </span>
  );
}
