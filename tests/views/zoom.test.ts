import { describe, expect, it } from "vitest";
import { anchor, clamp, fit, step } from "../../src/lib/views/zoom";

describe("zoom", () => {
  it("clamps to 0.5..2", () => {
    expect(clamp(0.1)).toBe(0.5);
    expect(clamp(9)).toBe(2);
    expect(clamp(1.3)).toBe(1.3);
  });

  it("steps by 10% without drifting or leaving the range", () => {
    expect(step(1, 1)).toBe(1.1);
    expect(step(1.1, 1)).toBe(1.2);
    expect(step(2, 1)).toBe(2);
    expect(step(0.5, -1)).toBe(0.5);
  });

  it("fits content into the view, never above 1", () => {
    expect(fit({ w: 2000, h: 500 }, { w: 1000, h: 800 })).toBe(0.5);
    expect(fit({ w: 500, h: 500 }, { w: 1000, h: 800 })).toBe(1);
    expect(fit({ w: 10000, h: 10000 }, { w: 1000, h: 800 })).toBe(0.5);
  });

  it("keeps the content point under the pointer fixed", () => {
    expect(anchor({ x: 0, y: 0 }, { x: 100, y: 50 }, 1, 2)).toEqual({ x: 100, y: 50 });
    expect(anchor({ x: 40, y: 20 }, { x: 100, y: 50 }, 2, 1)).toEqual({ x: -30, y: -15 });
  });
});
