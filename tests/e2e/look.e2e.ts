import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const PAGES = [
  { path: "home", title: /error|warning|All clear/ },
  { path: "map", title: "Map" },
  { path: "effective", title: "Effective" },
  { path: "timeline", title: "Timeline" },
  { path: "ask", title: "Ask Claude" },
  { path: "preferences", title: "Preferences" },
];

const SCHEMES = [
  { colorScheme: "light", text: "rgb(31, 30, 28)" },
  { colorScheme: "dark", text: "rgb(242, 240, 233)" },
] as const;

// The shell is position: fixed, so the document never scrolls sideways; the panes inside it can.
// The map canvas is left out: it pans by scrolling, both ways.
const overflowing = (page: Page) =>
  page.evaluate(() => {
    const boxes = new Set<Element>([document.documentElement]);
    for (let el: Element | null = document.querySelector("h1"); el; el = el.parentElement) boxes.add(el);
    for (const el of document.querySelectorAll("body *:not(pre, textarea)"))
      if (/auto|scroll/.test(getComputedStyle(el).overflowY) && !el.getAttribute("aria-label")?.startsWith("Map.")) boxes.add(el);
    return [...boxes].filter((el) => el.scrollWidth > el.clientWidth).map((el) => `${el.tagName}.${el.className} ${el.scrollWidth}>${el.clientWidth}`);
  });

for (const { colorScheme, text } of SCHEMES) {
  for (const width of [900, 1280]) {
    test.describe(`${colorScheme} at ${width}px`, () => {
      test.use({ colorScheme, viewport: { width, height: 800 } });

      for (const { path, title } of PAGES) {
        test(`${path} fits without horizontal scroll`, async ({ page, open }) => {
          await open({}, `#/${path}`);
          await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
          expect(await page.evaluate(() => innerWidth)).toBe(width);
          expect(await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches)).toBe(colorScheme === "dark");
          await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("color", text);
          expect(await overflowing(page)).toEqual([]);
        });
      }
    });
  }
}

for (const { reducedMotion, transitions } of [
  { reducedMotion: "no-preference", transitions: 2 },
  { reducedMotion: "reduce", transitions: 0 },
] as const) {
  test.describe(`motion ${reducedMotion}`, () => {
    test.use({ reducedMotion });

    test(`Map then Timeline settles after ${transitions} view transitions`, async ({ page, open }) => {
      await page.addInitScript(() => {
        const start = document.startViewTransition.bind(document);
        document.startViewTransition = (update) => {
          document.documentElement.dataset.transitions = String(Number(document.documentElement.dataset.transitions ?? 0) + 1);
          return start(update);
        };
      });
      await open();
      expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(reducedMotion === "reduce");
      const nav = page.getByRole("navigation");
      await nav.getByRole("link", { name: /^Map/ }).click();
      await nav.getByRole("link", { name: /^Timeline/ }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Timeline" })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page).toHaveURL(/#\/timeline$/);
      expect(await page.evaluate(() => Number(document.documentElement.dataset.transitions ?? 0))).toBe(transitions);
    });
  });
}
