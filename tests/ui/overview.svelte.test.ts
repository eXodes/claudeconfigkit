// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Overview from "../../src/components/Overview.svelte";
import { href } from "../../src/lib/router.svelte";
import { app } from "../../src/lib/state.svelte";
import type { Item } from "../../src/lib/scan/model";
import type { Entry } from "../../src/lib/history/store";

const item: Item = { id: "i1", kind: "setting", name: "model", layer: "global", file: "/h/.claude/settings.json", value: "x", readonly: false };
const finding = (itemId: string) => ({ check: "c", itemId, severity: "warning" as const, message: "msg" });
const entry: Entry = {
  id: "e1", ts: Date.now(), source: "drift",
  files: [{ path: "/h/.claude/settings.json", before: null, after: "h" }],
};

let cmp: ReturnType<typeof mount>;
beforeEach(() => {
  vi.stubGlobal("claude", { use: () => Promise.reject(new Error("no access")) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  unmount(cmp);
  document.body.innerHTML = "";
  app.items = [];
  app.findings = [];
});

async function render(items: Item[], findings: ReturnType<typeof finding>[], entries: Entry[] = []) {
  app.items = items;
  app.findings = findings;
  app.store = { entries: async () => entries } as unknown as typeof app.store;
  app.host = { home: "/h" } as unknown as typeof app.host;
  cmp = mount(Overview, { target: document.body });
  flushSync();
  await new Promise((r) => setTimeout(r));
  flushSync();
}

it("a finding row ends with the mark and the short file name", async () => {
  await render([item], [finding("i1")]);
  const kids = [...document.querySelector("li.finding")!.children];
  expect(kids.at(-2)!.getAttribute("role")).toBe("img");
  expect(kids.at(-1)!.textContent).toBe("settings.json");
  expect(kids.at(-1)!.getAttribute("title")).toBe("~/.claude/settings.json");
});

it("a finding for an untracked file shows the name and no mark", async () => {
  await render([item], [finding("gone")]);
  const row = document.querySelector("li.finding")!;
  expect(row.querySelector("[role=img].layer-chip")).toBeNull();
  expect(row.querySelector(".name")!.textContent).toBe("(removed item)");
});

it("recent changes render as cards linking to the timeline for the first file", async () => {
  await render([item], [], [entry]);
  const card = document.querySelector("a.card")!;
  expect(card.getAttribute("href")).toBe(href("timeline", entry.files[0].path));
  expect(card.querySelector(".badge.warn")).not.toBeNull();
  expect(card.textContent).toContain("settings.json");
});

it("an entry with no files is skipped and the other cards still render", async () => {
  await render([item], [], [{ id: "e0", ts: Date.now(), source: "editor", files: [] }, entry]);
  const cards = document.querySelectorAll("a.card");
  expect(cards.length).toBe(1);
  expect(cards[0].textContent).toContain("settings.json");
});
