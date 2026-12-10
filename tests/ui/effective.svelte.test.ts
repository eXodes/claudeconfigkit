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
const add = (...its: Item[]) => {
  app.items = [...app.items, ...its];
  flushSync();
};
const lines = () => [...document.querySelectorAll(".detail .lines .line")];
const texts = () => lines().map((l) => l.querySelector("code")!.textContent);
const line = (text: string) => lines().find((l) => l.querySelector("code")!.textContent === text)!;
const run = (text: string) => line(text).closest(".run")!;
const gutter = (text: string) => run(text).querySelector(".gutter")!;

it("the key button opens and closes the full key and one block of the merged value", () => {
  expect(document.querySelector(".detail")).toBeNull();
  expect(toggle("setting:permissions").getAttribute("aria-expanded")).toBe("false");
  click(toggle("setting:permissions"));
  expect(document.querySelector(".detail .key")!.textContent).toBe("setting:permissions");
  expect(document.querySelectorAll(".detail .lines")).toHaveLength(1);
  const block = document.querySelector(".detail .lines")!;
  expect(block.getAttribute("role")).toBe("region");
  expect(block.getAttribute("aria-label")).toBe("setting:permissions value");
  expect(texts().join("\n")).toBe(JSON.stringify({ allow: ["A", "B"] }, null, 2));
  expect(toggle("setting:permissions").getAttribute("aria-expanded")).toBe("true");
  click(toggle("setting:permissions"));
  expect(document.querySelector(".detail")).toBeNull();
});

it("clicking anywhere on the row opens it, but a source link does not", () => {
  const link = rowOf("setting:permissions").querySelector("a")!;
  link.addEventListener("click", (e) => e.preventDefault());
  click(link);
  expect(document.querySelector(".detail")).toBeNull();
  click(rowOf("setting:permissions").lastElementChild!);
  expect(lines()).toHaveLength(6);
});

it("each line is tinted by the layer that owns it, and structure stays plain", () => {
  click(toggle("setting:permissions"));
  const a = run('    "A",');
  expect(a.classList).toContain("owned");
  expect(a.getAttribute("style")).toContain("--layer-global");
  expect(run('    "B"').getAttribute("style")).toContain("--layer-project");
  for (const t of ["{", '  "allow": [', "  ]", "}"]) {
    expect(run(t).classList, t).not.toContain("owned");
    expect(run(t).classList, t).not.toContain("lost");
    expect(gutter(t).textContent, t).toBe("");
  }
});

it("a run of same-layer lines is one block with one layer mark that says it applies", () => {
  add(item({ kind: "setting", name: "env", value: { X: "1", Y: "2" } }));
  click(toggle("setting:env"));
  const runs = [...document.querySelectorAll(".detail .run")];
  expect(runs).toHaveLength(1);
  expect(runs[0].querySelectorAll(".line")).toHaveLength(4);
  expect(runs[0].querySelectorAll(".gutter")).toHaveLength(1);
  expect(runs[0].querySelectorAll('[role="img"]')).toHaveLength(1);
  expect(runs[0].querySelector('[role="img"]')!.getAttribute("aria-label")).toBe("Global");
  expect(runs[0].querySelectorAll(".sr")).toHaveLength(1);
  expect(runs[0].querySelector(".sr")!.textContent).toBe(", applies");
});

it("a change of layer or of owned versus overridden starts a new run", () => {
  add(item({ kind: "setting", name: "theme", value: "dark" }), item({ kind: "setting", name: "theme", value: "light", ...shared }));
  click(toggle("setting:theme"));
  const runs = [...document.querySelectorAll(".detail .run")];
  expect(runs.map((r) => [r.classList.contains("lost"), r.classList.contains("owned"), r.querySelectorAll(".line").length])).toEqual([
    [true, false, 1],
    [false, true, 1],
  ]);
});

it("a row a managed policy overrides strikes every layer's value and keeps the note", () => {
  click(toggle("setting:model"));
  const mine = run("mine");
  expect(mine.classList).toContain("lost");
  expect(mine.classList).not.toContain("owned");
  expect(mine.querySelector(".sr")!.textContent).toBe(", overridden");
  expect(document.querySelector(".detail")!.textContent).toContain("A managed policy sets this key");
  expect(document.querySelector(".detail")!.textContent).not.toContain("Its entries are not shown");
  expect(document.querySelector(".detail")!.textContent).not.toContain("theirs");
});

it("an overridden value sits struck above the value that beat it", () => {
  add(item({ kind: "setting", name: "theme", value: "dark" }), item({ kind: "setting", name: "theme", value: "light", ...shared }));
  click(toggle("setting:theme"));
  expect(texts()).toEqual(["dark", "light"]);
  expect(run("dark").classList).toContain("lost");
  expect(run("light").classList).toContain("owned");
  expect(run("light").querySelector('[role="img"]')!.getAttribute("aria-label")).toBe("Project");
});

it("a hook row stacks every layer's lines, each owned", () => {
  click(toggle("hook:Stop"));
  expect(texts()).toEqual(["one", "two"]);
  for (const t of ["one", "two"]) {
    expect(run(t).classList).toContain("owned");
    expect(run(t).querySelector(".sr")!.textContent).toBe(", applies");
  }
});

it("a Desktop-only key is owned by Desktop", () => {
  add(item({ kind: "setting", name: "only", value: "d", layer: "desktop" }));
  click(toggle("setting:only"));
  expect(texts()).toEqual(["d"]);
  expect(run("d").querySelector('[role="img"]')!.getAttribute("aria-label")).toBe("Claude Desktop");
});

it("a long unbroken value is one whole line inside the scrolling block", () => {
  const long = "x".repeat(200);
  add(item({ kind: "setting", name: "long", value: long }));
  click(toggle("setting:long"));
  expect(texts()).toEqual([long]);
  expect(line(long).closest(".lines")!.getAttribute("tabindex")).toBe("0");
});

it("false is still a line", () => {
  add(item({ kind: "setting", name: "flag", value: false }));
  click(toggle("setting:flag"));
  expect(texts()).toEqual(["false"]);
});

it("several rows stay open at once", () => {
  click(toggle("setting:permissions"));
  click(toggle("hook:Stop"));
  expect(document.querySelectorAll(".detail")).toHaveLength(2);
});
