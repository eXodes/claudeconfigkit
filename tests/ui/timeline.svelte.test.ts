// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Timeline from "../../src/pages/Timeline.svelte";
import RestoreDialog from "../../src/components/RestoreDialog.svelte";
import { app } from "../../src/lib/state.svelte";
import { route } from "../../src/lib/router.svelte";
import type { Item } from "../../src/lib/scan/model";
import type { Entry } from "../../src/lib/history/store";

const SETTINGS = "/h/.claude/settings.json";
const item: Item = { id: "i1", kind: "setting", name: "model", layer: "global", file: SETTINGS, value: "x", readonly: false };
const entry = (files: Entry["files"], id = "e1"): Entry => ({ id, ts: Date.now(), source: "editor", files });

let cmp: ReturnType<typeof mount>;
beforeEach(() => {
  vi.stubGlobal("claude", { use: () => Promise.reject(new Error("no access")) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  unmount(cmp);
  document.body.innerHTML = "";
  app.items = [];
  route.param = undefined;
});

const settle = async () => {
  flushSync();
  await new Promise((r) => setTimeout(r));
  flushSync();
};

function setup(entries: Entry[]) {
  app.items = [item];
  app.store = { entries: async () => entries, get: async (h: string) => `blob ${h}\n` } as unknown as typeof app.store;
  app.host = { home: "/h" } as unknown as typeof app.host;
}

async function renderTimeline(entries: Entry[]) {
  setup(entries);
  cmp = mount(Timeline, { target: document.body });
  await settle();
}

it("a one-file entry shows the file's layer mark in its summary", async () => {
  await renderTimeline([entry([{ path: SETTINGS, before: null, after: "h" }])]);
  const summary = document.querySelector(".entry .summary")!;
  expect(summary.querySelector("[role=img].layer-chip")).not.toBeNull();
  expect(summary.querySelector(".files")!.textContent).toContain("settings.json");
});

it("a multi-file entry shows the count and no mark", async () => {
  await renderTimeline([entry([{ path: SETTINGS, before: null, after: "h" }, { path: "/h/.claude/CLAUDE.md", before: null, after: "h" }])]);
  const summary = document.querySelector(".entry .summary")!;
  expect(summary.querySelector(".layer-chip")).toBeNull();
  expect(summary.textContent).toContain("2 files");
});

it("a file no longer tracked shows no mark and its diff still opens", async () => {
  await renderTimeline([entry([{ path: "/h/gone.json", before: "a", after: "b" }])]);
  const summary = document.querySelector<HTMLElement>(".entry .summary")!;
  expect(summary.querySelector(".layer-chip")).toBeNull();
  summary.click();
  await settle();
  await settle();
  expect(document.querySelector(".entry .file")!.textContent).toContain("Changed");
  expect(document.querySelector(".entry .file pre.diff")).not.toBeNull();
});

it("each change row in the restore panel shows its layer mark", async () => {
  setup([]);
  app.planRestore = async () => ({
    changes: [
      { path: SETTINGS, current: "a", target: "t1", touchesSecret: false },
      { path: "/h/gone.json", current: "a", target: "t2", touchesSecret: false },
    ],
    skipped: [],
  });
  app.currentText = async () => "now\n";
  cmp = mount(RestoreDialog, { target: document.body, props: { entryId: "e1", scope: "all", title: "Restore", onclose: () => {} } });
  await settle();
  const rows = document.querySelectorAll(".change .label");
  expect(rows).toHaveLength(2);
  expect(rows[0].querySelector("[role=img].layer-chip")).not.toBeNull();
  expect(rows[1].querySelector(".layer-chip")).toBeNull();
});

it("the page limit resets when the file filter changes", async () => {
  await renderTimeline(Array.from({ length: 60 }, (_, i) => entry([{ path: SETTINGS, before: null, after: "h" }], `e${i}`)));
  (document.querySelector(".more") as HTMLButtonElement).click();
  flushSync();
  expect(document.querySelectorAll(".entry")).toHaveLength(60);
  route.param = SETTINGS;
  flushSync();
  expect(document.querySelectorAll(".entry")).toHaveLength(50);
});
