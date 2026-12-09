// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Effective from "../../src/pages/Effective.svelte";
import { app } from "../../src/lib/state.svelte";
import type { Item } from "../../src/lib/scan/model";

let n = 0;
const item = (o: Partial<Item> & Pick<Item, "kind" | "name">): Item => ({ id: `i${n++}`, layer: "global", file: "/f", value: null, readonly: false, ...o });
const shared = { layer: "project-shared", project: "/p" } as const;

let cmp: ReturnType<typeof mount>;
beforeEach(() => {
  app.prefs.projects = ["/p"];
  app.items = [
    item({ kind: "setting", name: "permissions", value: { allow: ["A"] } }),
    item({ kind: "setting", name: "permissions", value: { allow: ["B"] }, ...shared }),
    item({ kind: "hook", name: "Stop", value: "one" }),
    item({ kind: "hook", name: "Stop", value: "two", ...shared }),
    item({ kind: "setting", name: "model", value: "mine" }),
    item({ kind: "setting", name: "model", value: "theirs", layer: "managed" }),
  ];
  cmp = mount(Effective, { target: document.body });
  flushSync();
});
afterEach(() => {
  unmount(cmp);
  document.body.innerHTML = "";
});

const rowOf = (key: string) => document.querySelector(`th[title="${key}"]`)!.parentElement!;
const toggle = (key: string) => rowOf(key).querySelector("button")!;
const click = (el: Element) => {
  (el as HTMLElement).click();
  flushSync();
};
const blocks = () => [...document.querySelectorAll(".detail .block")].map((b) => [b.querySelector("h2")!.firstChild!.textContent, b.querySelector("pre")?.textContent ?? b.querySelector(".value, .dash")?.textContent]);
const block = (label: string) => [...document.querySelectorAll(".detail .block")].find((b) => b.querySelector("h2")!.firstChild!.textContent === label)!;

it("the key button opens and closes the full merged value", () => {
  expect(blocks()).toEqual([]);
  expect(toggle("setting:permissions").getAttribute("aria-expanded")).toBe("false");
  click(toggle("setting:permissions"));
  expect(block("Effective").querySelector("pre")!.textContent).toBe(JSON.stringify({ allow: ["A", "B"] }, null, 2));
  expect(toggle("setting:permissions").getAttribute("aria-expanded")).toBe("true");
  click(toggle("setting:permissions"));
  expect(blocks()).toEqual([]);
});

it("clicking anywhere on the row opens it, but a source link does not", () => {
  const link = rowOf("setting:permissions").querySelector("a")!;
  link.addEventListener("click", (e) => e.preventDefault());
  click(link);
  expect(blocks()).toEqual([]);
  click(rowOf("setting:permissions").lastElementChild!);
  expect(blocks()).toHaveLength(6);
});

it("every layer shows its own full value under its column, with its state", () => {
  click(toggle("setting:permissions"));
  expect(blocks().map(([h]) => h)).toEqual(["Key", "Desktop", "Global", "Project shared", "Project local", "Effective"]);
  expect(block("Key").querySelector("pre")!.textContent).toBe("setting:permissions");
  expect(block("Global").className).toContain("applies");
  expect(block("Global").querySelector("pre")!.textContent).toBe(JSON.stringify({ allow: ["A"] }, null, 2));
  expect(block("Project shared").querySelector("pre")!.textContent).toBe(JSON.stringify({ allow: ["B"] }, null, 2));
  expect(block("Desktop").className).toContain("empty");
  expect(block("Desktop").querySelector("pre")).toBeNull();
});

it("block headings say which layer applies or is overridden", () => {
  click(toggle("setting:model"));
  expect(block("Global").querySelector("h2")!.textContent).toContain("overridden");
  click(toggle("setting:model"));
  click(toggle("setting:permissions"));
  expect(block("Global").querySelector("h2")!.textContent).toContain("applies");
});

it("a beaten layer keeps its full value and is marked beaten", () => {
  click(toggle("setting:model"));
  expect(block("Global").className).toContain("beaten");
  expect(block("Global").querySelector("pre")!.textContent).toBe("mine");
});

it("a hook row says how many apply and never renders an empty value block", () => {
  click(toggle("hook:Stop"));
  expect(block("Effective").querySelector("pre")).toBeNull();
  expect(block("Effective").textContent).toContain("all 2 apply");
  expect(block("Global").querySelector("pre")!.textContent).toBe("one");
  expect(block("Project shared").querySelector("pre")!.textContent).toBe("two");
  expect([...document.querySelectorAll(".detail pre")].every((p) => p.textContent)).toBe(true);
});

it("a Desktop-only key shows its value under Desktop and nowhere else", () => {
  app.items = [...app.items, item({ kind: "setting", name: "only", value: "d", layer: "desktop" })];
  flushSync();
  click(toggle("setting:only"));
  expect(block("Desktop").querySelector("pre")!.textContent).toBe("d");
  expect(block("Global").querySelector("pre")).toBeNull();
});

it("a long unbroken value is shown whole", () => {
  const long = "x".repeat(200);
  app.items = [...app.items, item({ kind: "setting", name: "long", value: long })];
  flushSync();
  click(toggle("setting:long"));
  expect(block("Global").querySelector("pre")!.textContent).toBe(long);
});

it("a row a managed policy overrides has no effective value block, only the managed note", () => {
  click(toggle("setting:model"));
  expect(block("Effective").querySelector("pre")).toBeNull();
  expect(document.querySelector(".detail")!.textContent).toContain("A managed policy sets this key");
  expect(document.querySelector(".detail")!.textContent).not.toContain("Its entries are not shown");
});

it("a managed row says a policy sets it, without showing the managed value", () => {
  click(toggle("setting:model"));
  expect(document.querySelector(".detail")!.textContent).toContain("A managed policy sets this key");
  expect(document.querySelector(".detail")!.textContent).not.toContain("theirs");
});

it("several rows stay open at once", () => {
  click(toggle("setting:permissions"));
  click(toggle("hook:Stop"));
  expect(document.querySelectorAll(".detail")).toHaveLength(2);
});
