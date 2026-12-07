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
  expect([...document.querySelectorAll("details")].map((d) => d.classList.contains("plugin"))).toEqual([false, true, false]);
});

it("shows one Plugins heading with collapsible Installed and Built-in sections", () => {
  const plugins = [["a@m", true, "marketplace"], ["c@m", false, "marketplace"], ["cc-plugin-e@builtin", true, "builtin"]].map(([id, enabled, source]) => ({
    id: id as string, enabled: enabled as boolean, source: source as "marketplace" | "builtin",
  }));
  cmp = mount(Tree, { target: document.body, props: { items: [], findings: [], projects: ["/a/app"], missing: [], plugins } });
  flushSync();
  expect([...document.querySelectorAll("h3")].map((h) => h.textContent)).toEqual(["Plugins", "Projects"]);
  const top = [...document.querySelectorAll(".tree > details")];
  expect(top.map((d) => d.querySelector("summary")!.textContent)).toEqual(["Installed", "Built-in", "app"]);
  expect(top.slice(0, 2).map((d) => d.querySelectorAll(":scope > details.plugin").length)).toEqual([2, 1]);
  expect(top[0].querySelectorAll("details.off")).toHaveLength(1);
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

it("opens the way to a newly selected item and leaves it alone on a refresh", async () => {
  const props = $state({ items: [item(1)], findings: [], projects: ["/a/app"], missing: [] as string[], selected: undefined as string | undefined });
  cmp = mount(Tree, { target: document.body, props });
  flushSync();
  document.querySelector<HTMLButtonElement>("button.toggle")!.click();
  flushSync();
  const settle = () => new Promise((r) => setTimeout(r));

  props.selected = "/a/app:model";
  flushSync();
  await settle();
  expect([...document.querySelectorAll("details")].every((d) => d.open)).toBe(true);

  document.querySelector<HTMLDetailsElement>("details.group")!.open = false;
  props.items = [item(2)];
  flushSync();
  await settle();
  expect(document.querySelector<HTMLDetailsElement>("details.group")!.open).toBe(false);
});

it("does not reveal when a refresh renames the selected item", async () => {
  const props = $state({ items: [item(1)], findings: [], projects: ["/a/app"], missing: [] as string[], selected: "/a/app:model" });
  cmp = mount(Tree, { target: document.body, props });
  flushSync();
  const group = document.querySelector<HTMLDetailsElement>("details.group")!;
  group.open = false;

  props.items = [{ ...item(1), id: "/a/app:model:moved" }];
  props.selected = "/a/app:model:moved";
  flushSync();
  await new Promise((r) => setTimeout(r));
  expect(document.querySelector<HTMLDetailsElement>("details.group")!.open).toBe(false);
});
