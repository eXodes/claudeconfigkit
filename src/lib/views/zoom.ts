export const MIN = 0.5;
export const MAX = 2;

type XY = { x: number; y: number };

export const clamp = (z: number) => Math.min(MAX, Math.max(MIN, z));

export const step = (z: number, dir: 1 | -1) => clamp(Math.round((z + dir * 0.1) * 10) / 10);

export const fit = (content: { w: number; h: number }, view: { w: number; h: number }) =>
  clamp(Math.min(1, view.w / content.w, view.h / content.h));

export const anchor = (scroll: XY, pointer: XY, from: number, to: number): XY => ({
  x: ((scroll.x + pointer.x) / from) * to - pointer.x,
  y: ((scroll.y + pointer.y) / from) * to - pointer.y,
});
