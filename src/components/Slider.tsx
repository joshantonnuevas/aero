import { useRef, useState } from "react";

interface Props {
  value: number;
  max: number;
  onChange: (v: number) => void;
  onCommit?: (v: number) => void;
  label: string;
  className?: string;
  step?: number;
  disabled?: boolean;
  vertical?: boolean;
  format?: (v: number) => string;
}

/** Glossy track slider. Shows a hover preview and only commits on release when onCommit is given. */
export function Slider({ value, max, onChange, onCommit, label, className = "", step = 0.01, disabled, format }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const shown = drag ?? value;
  const pct = max > 0 ? Math.max(0, Math.min(100, (shown / max) * 100)) : 0;

  const at = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * max;
  };

  return (
    <div
      ref={ref}
      role="slider"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={format ? format(shown) : undefined}
      tabIndex={disabled ? -1 : 0}
      className={`group relative flex h-4 cursor-pointer items-center ${disabled ? "pointer-events-none opacity-50" : ""} ${className}`}
      onPointerDown={(e) => {
        if (max <= 0) return;
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        const v = at(e.clientX);
        setDrag(v);
        if (!onCommit) onChange(v);
      }}
      onPointerMove={(e) => {
        if (max <= 0) return;
        const v = at(e.clientX);
        setHover(v);
        if (drag !== null) {
          setDrag(v);
          if (!onCommit) onChange(v);
        }
      }}
      onPointerLeave={() => setHover(null)}
      onPointerUp={(e) => {
        if (drag === null) return;
        const v = at(e.clientX);
        setDrag(null);
        if (onCommit) onCommit(v);
        else onChange(v);
      }}
      onKeyDown={(e) => {
        const big = max > 10 ? 5 : step * 10;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); (onCommit ?? onChange)(Math.min(max, value + big)); }
        if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); (onCommit ?? onChange)(Math.max(0, value - big)); }
      }}
    >
      <div className="relative h-[7px] w-full overflow-hidden rounded-full" style={{ background: "rgb(var(--silver))", boxShadow: "inset 0 1px 2px rgb(var(--navy) / .3)" }}>
        <div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{
            width: `${pct}%`,
            background: "linear-gradient(180deg, #bfeefc 0%, rgb(var(--sky)) 45%, rgb(var(--ocean)) 55%, #3790bd 100%)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,.7)",
          }}
        />
      </div>
      <div
        className="absolute top-1/2 h-[15px] w-[15px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        style={{
          left: `${pct}%`,
          opacity: drag !== null ? 1 : undefined,
          border: "1px solid rgb(var(--ocean))",
          background: "radial-gradient(circle at 50% 30%, #fff, rgb(var(--baby)) 60%, rgb(var(--sky)))",
          boxShadow: "0 1px 4px rgb(var(--navy) / .4)",
        }}
      />
      {format && hover !== null && (
        <div
          className="lcd pointer-events-none absolute -top-8 -translate-x-1/2 px-2 py-0.5 text-[16px] leading-none"
          style={{ left: `${(hover / max) * 100}%` }}
        >
          {format(hover)}
        </div>
      )}
    </div>
  );
}
