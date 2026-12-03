/** Fisher–Yates shuffle that keeps `pinned` (if present) at index 0. */
export function shuffled<T>(items: T[], pinned?: T, rand: () => number = Math.random): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (pinned !== undefined) {
    const idx = arr.indexOf(pinned);
    if (idx > 0) {
      arr.splice(idx, 1);
      arr.unshift(pinned);
    }
  }
  return arr;
}
