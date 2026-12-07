// @vitest-environment happy-dom
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { dur } from "../../src/lib/motion";
import { route } from "../../src/lib/router.svelte";

const visit = (hash: string) => {
  location.hash = hash;
  window.dispatchEvent(new HashChangeEvent("hashchange"));
};

const stubTransitions = () => {
  const queue: (() => void)[] = [];
  const start = vi.fn((update: () => void) => void queue.push(update));
  Object.defineProperty(document, "startViewTransition", { value: start, configurable: true });
  return { start, run: () => queue.splice(0).forEach((update) => update()) };
};

afterEach(() => {
  // First: everything below needs the real document back.
  vi.unstubAllGlobals();
  delete (document as { startViewTransition?: unknown }).startViewTransition;
  delete (document as { getAnimations?: unknown }).getAnimations;
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("style");
  visit("#/home");
});

test("dur reads milliseconds and seconds", () => {
  const { style } = document.documentElement;
  style.setProperty("--dur-fast", "120ms");
  expect(dur("fast")).toBe(120);
  style.setProperty("--dur-fast", ".12s");
  expect(dur("fast")).toBe(120);
  style.removeProperty("--dur-fast");
  expect(dur("fast")).toBe(0);
});

test("dur is zero without a DOM", () => {
  vi.stubGlobal("document", undefined);
  expect(dur("base")).toBe(0);
});

test("a page change runs in a view transition and ends on the last hash", () => {
  const { start, run } = stubTransitions();
  visit("#/map");
  visit("#/map/x");
  expect(start).toHaveBeenCalled();
  expect(route.page).toBe("home");
  run();
  expect(route).toEqual({ page: "map", param: "x" });
});

test("going back before the transition runs does not restore the abandoned page", () => {
  const { run } = stubTransitions();
  visit("#/map");
  visit("#/home");
  run();
  expect(route.page).toBe("home");
});

test("a param change on the same page skips the transition", () => {
  visit("#/map");
  const { start } = stubTransitions();
  visit("#/map/x");
  expect(start).not.toHaveBeenCalled();
  expect(route.param).toBe("x");
});

test("route changes apply without view transition support", () => {
  visit("#/timeline");
  expect(route.page).toBe("timeline");
});

test("reduced motion skips the transition", () => {
  const { start } = stubTransitions();
  vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
  visit("#/ask");
  expect(start).not.toHaveBeenCalled();
  expect(route.page).toBe("ask");
});

test("a page change while a dialog fades out skips the transition", () => {
  const { start } = stubTransitions();
  const fading = { effect: { target: document.createElement("dialog") } } as unknown as Animation;
  Object.defineProperty(document, "getAnimations", { value: () => [fading], configurable: true });
  visit("#/effective");
  expect(start).not.toHaveBeenCalled();
  expect(route.page).toBe("effective");
});

test("reduced motion zeroes every duration", () => {
  const css = readFileSync("src/app.css", "utf8");
  const block = css.match(/@media \(prefers-reduced-motion: reduce\)\s*{\s*:root\s*{([^}]*)}/);
  for (const name of ["fast", "base", "slow"]) expect(block?.[1]).toContain(`--dur-${name}: 0ms;`);
  expect(block!.index).toBeGreaterThan(css.indexOf("prefers-color-scheme: dark"));
});

test("no transition or animation hard-codes a time, which reduced motion could not zero", () => {
  const literal = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((file) => /\.(svelte|css)$/.test(file))
    .flatMap((file) =>
      [...readFileSync(`src/${file}`, "utf8").matchAll(/(?:transition|animation)[\w-]*\s*:[^;}]*/g)]
        .filter(([declaration]) => /(?<![\w-])\d*\.?\d+m?s\b/.test(declaration))
        .map(([declaration]) => `${file}: ${declaration}`),
    );
  expect(literal).toEqual([]);
});
