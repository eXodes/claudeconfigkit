// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Tree from "../../src/components/Tree.svelte";
import type { Item } from "../../src/lib/scan/model";

const item = (value: number): Item => ({
  id: "/a/app:model", kind: "setting", name: "model", layer: "project-shared", project: "/a/app", file: "/a/app/.claude/settings.json", value, readonly: false,
});

let cmp: ReturnType<typeof mount>;
afterEach(() => {
  unmount(cmp);
  document.body.innerHTML = "";
});

function setup() {
  const props = $state({ items: [item(1)], findings: [], projects: ["/a/app"], missing: [] as string[] });
  cmp = mount(Tree, { target: document.body, props });
  flushSync();
  const toggle = document.querySelector<HTMLButtonElement>("button.toggle")!;
  const all = () => [...document.querySelectorAll("details")];
  return { props, toggle, all };
}

it("collapse and expand all drive every section and group", () => {
  const { toggle, all } = setup();
  expect(all().length).toBeGreaterThan(1);
  expect(all().every((d) => d.open)).toBe(true);
  toggle.click();
  flushSync();
  expect(all().every((d) => !d.open)).toBe(true);
  toggle.click();
  flushSync();
  expect(all().every((d) => d.open)).toBe(true);
});

it("says a plugin has no components, and does not repeat its id on its items", () => {
  const skill: Item = { id: "s", kind: "skill", name: "tdd", layer: "plugin", file: "/i/a/SKILL.md", value: {}, readonly: true, fromPlugin: "a@m" };
  const plugins = ["a@m", "b@m"].map((id) => ({ id, source: "marketplace" as const, enabled: true }));
  cmp = mount(Tree, { target: document.body, props: { items: [skill], findings: [], projects: [], missing: [], plugins } });
  flushSync();
  expect(document.querySelector("a")!.textContent!.trim()).toBe("tdd");
  expect(document.querySelector(".none")!.textContent).toBe("No components");
});

it("marks only plugin sections for plain-case, muted styling", () => {
  const plugins = [{ id: "a@m", source: "marketplace" as const, enabled: true }];
  cmp = mount(Tree, { target: document.body, props: { items: [], findings: [], projects: [], missing: ["/d/gone"], plugins } });
  flushSync();
  expect([...document.querySelectorAll("details")].map((d) => d.classList.contains("plugin"))).toEqual([true, false]);
});

it("shows one Plugins heading with a sub-heading per state", () => {
  const plugins = [["a@m", true], ["b@m", true], ["c@m", false]].map(([id, enabled]) => ({ id: id as string, source: "marketplace" as const, enabled: enabled as boolean }));
  cmp = mount(Tree, { target: document.body, props: { items: [], findings: [], projects: ["/a/app"], missing: [], plugins } });
  flushSync();
  expect([...document.querySelectorAll("h3, h4")].map((h) => `${h.tagName} ${h.textContent}`)).toEqual(["H3 Plugins", "H4 On", "H4 Off", "H3 Projects"]);
});

it("keeps a manually opened group when items refresh", () => {
  const { props, toggle, all } = setup();
  toggle.click();
  flushSync();
  const group = document.querySelector<HTMLDetailsElement>("details.group")!;
  group.open = true;
  props.items = [item(2)];
  flushSync();
  expect(document.querySelector<HTMLDetailsElement>("details.group")!.open).toBe(true);
  expect(all().filter((d) => d.open)).toEqual([group]);
});
