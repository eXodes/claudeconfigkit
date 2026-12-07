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
const blocks = () => [...document.querySelectorAll("pre")].map((p) => p.textContent);

it("the key button opens and closes the full merged value", () => {
  expect(blocks()).toEqual([]);
  expect(toggle("setting:permissions").getAttribute("aria-expanded")).toBe("false");
  click(toggle("setting:permissions"));
  expect(blocks()).toEqual([JSON.stringify({ allow: ["A", "B"] }, null, 2)]);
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
  expect(blocks()).toHaveLength(1);
});

it("a row with no single value shows each layer, labelled", () => {
  click(toggle("hook:Stop"));
  expect([...document.querySelectorAll(".detail h2")].map((h) => h.textContent)).toEqual(["Project shared", "Global"]);
  expect(blocks()).toEqual(["two", "one"]);
});

it("a managed row says a policy sets it, without showing a value", () => {
  click(toggle("setting:model"));
  expect(blocks()).toEqual([]);
  expect(document.querySelector(".detail")!.textContent).toContain("A managed policy sets this key");
});

it("several rows stay open at once", () => {
  click(toggle("setting:permissions"));
  click(toggle("hook:Stop"));
  expect(document.querySelectorAll(".detail")).toHaveLength(2);
});
