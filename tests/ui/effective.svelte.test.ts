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
const gutter = (l: Element) => l.querySelector(".gutter")!;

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
  const a = line('    "A",');
  expect(a.classList).toContain("owned");
  expect(a.getAttribute("style")).toContain("--layer-global");
  expect(line('    "B"').getAttribute("style")).toContain("--layer-project");
  for (const t of ["{", '  "allow": [', "  ]", "}"]) {
    expect(line(t).classList, t).not.toContain("owned");
    expect(line(t).classList, t).not.toContain("lost");
    expect(gutter(line(t)).textContent, t).toBe("");
  }
});

it("the first line of a run carries the layer mark and says it applies; the rest of the run has an empty gutter", () => {
  add(item({ kind: "setting", name: "env", value: { X: "1", Y: "2" } }));
  click(toggle("setting:env"));
  const [first, ...rest] = lines();
  expect(first.querySelector('[role="img"]')!.getAttribute("aria-label")).toBe("Global");
  expect(first.querySelector(".sr")!.textContent).toBe(", applies");
  expect(rest).toHaveLength(3);
  for (const l of rest) expect(gutter(l).childElementCount).toBe(0);
});

it("a row a managed policy overrides strikes every layer's value and keeps the note", () => {
  click(toggle("setting:model"));
  const mine = line("mine");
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
  expect(line("dark").classList).toContain("lost");
  expect(line("light").classList).toContain("owned");
  expect(line("light").querySelector('[role="img"]')!.getAttribute("aria-label")).toBe("Project");
});

it("a hook row stacks every layer's lines, each owned", () => {
  click(toggle("hook:Stop"));
  expect(texts()).toEqual(["one", "two"]);
  for (const t of ["one", "two"]) {
    expect(line(t).classList).toContain("owned");
    expect(line(t).querySelector(".sr")!.textContent).toBe(", applies");
  }
});

it("a Desktop-only key is owned by Desktop", () => {
  add(item({ kind: "setting", name: "only", value: "d", layer: "desktop" }));
  click(toggle("setting:only"));
  expect(texts()).toEqual(["d"]);
  expect(line("d").querySelector('[role="img"]')!.getAttribute("aria-label")).toBe("Claude Desktop");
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
