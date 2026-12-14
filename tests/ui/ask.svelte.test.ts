// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import ToolLine from "../../src/components/ToolLine.svelte";
import { app } from "../../src/lib/state.svelte";
import type { Item } from "../../src/lib/scan/model";
import type { ToolEvent } from "../../src/lib/views/segments";

const item: Item = { id: "i1", kind: "setting", name: "model", layer: "global", file: "/h/.claude/settings.json", keyPath: ["model"], value: "x", readonly: false };
const event = (itemId?: string, ok = true): ToolEvent => ({ name: "read_item", label: "Read model", ok, at: 0, itemId });

let cmp: ReturnType<typeof mount>;
afterEach(() => {
  unmount(cmp);
  document.body.innerHTML = "";
  app.items = [];
});

const render = (e: ToolEvent) => {
  cmp = mount(ToolLine, { target: document.body, props: { e } });
  flushSync();
  return document.querySelector(".tool-line")!;
};

it("a tool line shows the item's layer mark, and none for an unknown id", () => {
  app.items = [item];
  const line = render(event("i1"));
  expect(line.querySelector("[role=img]")).not.toBeNull();
  expect(line.textContent).toContain("Read model");
  unmount(cmp);
  document.body.innerHTML = "";
  const bare = render(event("gone"));
  expect(bare.querySelector("[role=img]")).toBeNull();
  expect(bare.textContent).toContain("Read model");
});

it("a tool line shows the target in mono after the tool name", () => {
  const line = render({ name: "read_item", label: "Read item · model", ok: true, at: 0 });
  expect(line.querySelector("code")?.textContent).toBe("model");
  expect(line.textContent).toContain("Read item");
  unmount(cmp);
  document.body.innerHTML = "";
  expect(render({ name: "list_findings", label: "List findings", ok: true, at: 0 }).querySelector("code")).toBeNull();
});

it("a failed tool line keeps the warn style and says it failed", () => {
  const line = render(event(undefined, false));
  expect(line.classList.contains("bad")).toBe(true);
  expect(line.textContent?.trim().endsWith("failed")).toBe(true);
  unmount(cmp);
  document.body.innerHTML = "";
  expect(render({ name: "read_item", label: "Read item · model", ok: false, at: 0 }).querySelector("code")?.textContent).toBe("model");
  unmount(cmp);
  document.body.innerHTML = "";
  expect(render(event()).textContent).not.toContain("failed");
});
