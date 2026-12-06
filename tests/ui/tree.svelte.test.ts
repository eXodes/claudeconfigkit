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
