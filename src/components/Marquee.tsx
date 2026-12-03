import { useLayoutEffect, useRef, useState } from "react";

/** Scrolls text back and forth when it doesn't fit, like an old player display. */
export function Marquee({ text, className = "" }: { text: string; className?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      const o = outer.current?.clientWidth ?? 0;
      const i = inner.current?.scrollWidth ?? 0;
      setShift(i > o ? o - i - 8 : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (outer.current) ro.observe(outer.current);
    return () => ro.disconnect();
  }, [text]);
  return (
    <div ref={outer} className={`overflow-hidden whitespace-nowrap ${className}`} title={text}>
      <span
        ref={inner}
        className={`inline-block ${shift ? "marquee-run" : ""}`}
        style={shift ? ({ "--marquee-shift": `${shift}px`, "--marquee-duration": `${Math.max(5, -shift / 18)}s` } as React.CSSProperties) : undefined}
      >
        {text}
      </span>
    </div>
  );
}
