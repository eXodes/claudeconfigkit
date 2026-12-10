import { describe, expect, it } from "vitest";
import { hold, mix, ms } from "../../src/lib/views/motion";

describe("mix", () => {
  it("moves a point part of the way", () => {
    expect(mix({ x: 0, y: 10 }, { x: 100, y: 50 }, 0)).toEqual({ x: 0, y: 10 });
    expect(mix({ x: 0, y: 10 }, { x: 100, y: 50 }, 0.5)).toEqual({ x: 50, y: 30 });
    expect(mix({ x: 0, y: 10 }, { x: 100, y: 50 }, 1)).toEqual({ x: 100, y: 50 });
  });
});

describe("hold", () => {
  const max = { x: 1000, y: 1000 };
  it("scrolls so a node that moved keeps its place in the viewport", () => {
    // at 100% the node sat 40px below the top edge of the view, then moves 200px down the map
    expect(hold({ x: 10, y: 300 }, { x: 10, y: 500 }, { x: 0, y: 260 }, 1, max)).toEqual({ x: 0, y: 460 });
  });
  it("counts zoom", () => {
    expect(hold({ x: 0, y: 100 }, { x: 0, y: 200 }, { x: 0, y: 80 }, 2, max)).toEqual({ x: 0, y: 280 });
  });
  it("stays inside what can scroll", () => {
    expect(hold({ x: 0, y: 300 }, { x: 0, y: 100 }, { x: 0, y: 50 }, 1, max).y).toBe(0);
    expect(hold({ x: 0, y: 300 }, { x: 0, y: 900 }, { x: 0, y: 50 }, 1, { x: 0, y: 400 }).y).toBe(400);
  });
});

describe("ms", () => {
  it("reads a duration in either unit, as the build minifies 260ms to .26s", () => {
    expect(ms("260ms")).toBe(260);
    expect(ms(" .26s")).toBe(260);
    expect(ms("0s")).toBe(0);
    expect(ms("")).toBe(0);
  });
});
