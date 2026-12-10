export type XY = { x: number; y: number };

export const mix = (a: XY, b: XY, t: number): XY => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

// The scroll that keeps a node that moved from `was` to `now` at the same place in the viewport.
export function hold(was: XY, now: XY, scroll: XY, zoom: number, max: XY): XY {
  const at = (w: number, n: number, s: number, m: number) => Math.min(Math.max(0, n * zoom - (w * zoom - s)), Math.max(0, m));
  return { x: at(was.x, now.x, scroll.x, max.x), y: at(was.y, now.y, scroll.y, max.y) };
}

// A CSS time, which the build may write as `.26s` rather than `260ms`.
export const ms = (css: string) => {
  const n = parseFloat(css);
  return Number.isNaN(n) ? 0 : /ms\s*$/.test(css) ? n : n * 1000;
};
