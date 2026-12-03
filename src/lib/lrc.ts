export interface LyricLine {
  time: number; // seconds
  text: string;
}

const TIME = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

/** Parses LRC text into time-sorted lines. Lines may carry several timestamps. */
export function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  let offset = 0;
  for (const raw of lrc.split(/\r?\n/)) {
    const off = raw.match(/^\[offset:([+-]?\d+)\]/i);
    if (off) {
      offset = parseInt(off[1], 10) / 1000;
      continue;
    }
    const stamps: number[] = [];
    let m: RegExpExecArray | null;
    TIME.lastIndex = 0;
    let lastEnd = 0;
    while ((m = TIME.exec(raw))) {
      const frac = m[3] ? parseInt(m[3].padEnd(3, "0").slice(0, 3), 10) / 1000 : 0;
      stamps.push(parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac);
      lastEnd = TIME.lastIndex;
    }
    if (!stamps.length) continue;
    const text = raw.slice(lastEnd).trim();
    for (const t of stamps) out.push({ time: Math.max(0, t - offset), text });
  }
  return out.sort((a, b) => a.time - b.time);
}

/** Index of the line active at `t`, or -1 before the first line. */
export function activeLine(lines: LyricLine[], t: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= t + 0.15) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}
