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

it("has no quick open button", () => {
  setup();
  expect([...document.querySelectorAll("button")].filter((b) => /Quick open|Find config/.test(b.textContent!))).toEqual([]);
});

it("starts collapsed; expand and collapse all drive every section and group", () => {
  const { toggle, all } = setup();
  expect(all().length).toBeGreaterThan(1);
  expect(all().every((d) => !d.open)).toBe(true);
  expect(toggle.textContent!.trim()).toBe("Expand all");
  toggle.click();
  flushSync();
  expect(all().every((d) => d.open)).toBe(true);
  toggle.click();
  flushSync();
  expect(all().every((d) => !d.open)).toBe(true);
});

it("opens the way to an item already selected when the tree appears", async () => {
  cmp = mount(Tree, { target: document.body, props: { items: [item(1)], findings: [], projects: ["/a/app"], missing: [], selected: "/a/app:model" } });
  flushSync();
  await new Promise((r) => setTimeout(r));
  expect([...document.querySelectorAll("details")].every((d) => d.open)).toBe(true);
});

const settle = () => new Promise((r) => setTimeout(r, 10));

it("offers to collapse all as soon as one section is opened by hand", async () => {
  const { toggle, all } = setup();
  const section = document.querySelector<HTMLDetailsElement>(".tree > details")!;
  section.open = true;
  await settle();
  expect(toggle.textContent!.trim()).toBe("Collapse all");
  toggle.click();
  flushSync();
  expect(all().every((d) => !d.open)).toBe(true);
  expect(toggle.textContent!.trim()).toBe("Expand all");
});

it("offers to expand all again once the last section is closed by hand", async () => {
  const { toggle } = setup();
  const section = document.querySelector<HTMLDetailsElement>(".tree > details")!;
  section.open = true;
  await settle();
  section.open = false;
  await settle();
  expect(toggle.textContent!.trim()).toBe("Expand all");
});

it("offers to collapse all when selecting an item opened the way to it", async () => {
  cmp = mount(Tree, { target: document.body, props: { items: [item(1)], findings: [], projects: ["/a/app"], missing: [], selected: "/a/app:model" } });
  flushSync();
  await settle();
  expect(document.querySelector("button.toggle")!.textContent!.trim()).toBe("Collapse all");
});

it("offers to expand all when a refresh removes the only open section", async () => {
  const { props, toggle } = setup();
  document.querySelector<HTMLDetailsElement>(".tree > details")!.open = true;
  await settle();
  props.items = [];
  props.projects = [];
  flushSync();
  await settle();
  expect(toggle.textContent!.trim()).toBe("Expand all");
});

it("keeps a new section closed after every section was closed by hand", async () => {
  const { props, toggle } = setup();
  toggle.click();
  await settle();
  for (const d of document.querySelectorAll<HTMLDetailsElement>(".tree > details")) d.open = false;
  await settle();
  props.projects = ["/a/app", "/a/new"];
  flushSync();
  await settle();
  expect([...document.querySelectorAll<HTMLDetailsElement>(".tree > details")].every((d) => !d.open)).toBe(true);
});

it("stays on expand all when there is nothing to expand", () => {
  cmp = mount(Tree, { target: document.body, props: { items: [], findings: [], projects: [], missing: [] } });
  flushSync();
  const toggle = document.querySelector<HTMLButtonElement>("button.toggle")!;
  toggle.click();
  flushSync();
  expect(toggle.textContent!.trim()).toBe("Expand all");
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
  const { props, all } = setup();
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

it("leaves other copies closed when one copy of the selected item is already visible", async () => {
  const skill: Item = { id: "s", kind: "skill", name: "lean", layer: "global", file: "/h/.claude/skills/lean/SKILL.md", value: {}, readonly: false };
  const props = $state({ items: [skill], findings: [], projects: ["/a/app"], missing: [] as string[], selected: undefined as string | undefined });
  cmp = mount(Tree, { target: document.body, props });
  flushSync();
  document.querySelector<HTMLButtonElement>("button.toggle")!.click();
  flushSync();
  const global = document.querySelector<HTMLDetailsElement>(".tree > details")!;
  global.open = false;

  props.selected = "s";
  flushSync();
  await new Promise((r) => setTimeout(r));
  expect(document.querySelectorAll('a[aria-current="true"]')).toHaveLength(2);
  expect(global.open).toBe(false);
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

it("selects and flags a server's state row for its own definition", () => {
  const base = { name: "db", project: "/a/app", layer: "project-local" as const, file: "/h/.claude.json", readonly: false };
  const items: Item[] = [
    { ...base, id: "def", kind: "mcp", value: {} },
    { ...base, id: "state", kind: "mcp-state", detail: "local", value: { origin: "local", enabled: true } },
  ];
  const findings = [
    { check: "x", itemId: "state", severity: "info" as const, message: "m" },
    { check: "x", itemId: "def", severity: "error" as const, message: "m" },
  ];
  cmp = mount(Tree, { target: document.body, props: { items, findings, projects: ["/a/app"], missing: [], selected: "def" } });
  flushSync();
  const links = [...document.querySelectorAll("a")];
  expect(links).toHaveLength(1);
  expect(links[0].getAttribute("aria-current")).toBe("true");
  expect(document.querySelectorAll("a.sel")).toHaveLength(0);
  expect(links[0].querySelector(".dot")!.classList.contains("error")).toBe(true);
});

it("shows a plugin with no enabledPlugins entry as text, not a link", () => {
  const plugins = [{ id: "a@m", source: "marketplace" as const, enabled: true }];
  cmp = mount(Tree, { target: document.body, props: { items: [], findings: [], projects: ["/a/app"], missing: [], plugins } });
  flushSync();
  const row = document.querySelector(".group .row")!;
  expect(row.querySelector(".name")!.textContent).toBe("a");
  expect(document.querySelector(".group a")).toBeNull();
});

it("marks a global plugin state row for its global entry, but not a project's row", async () => {
  const base = { name: "g@m", readonly: false, file: "/h/.claude/settings.json" };
  const entry: Item = { ...base, id: "entry", kind: "plugin", layer: "global", value: true };
  const global: Item = { ...base, id: "gs", kind: "plugin-state", layer: "global", value: { enabled: true } };
  const mine: Item = { ...base, id: "ps", kind: "plugin-state", layer: "project-local", project: "/a/app", file: "/a/app/.claude/settings.local.json", value: { enabled: true } };
  cmp = mount(Tree, { target: document.body, props: { items: [entry, global, mine], findings: [], projects: ["/a/app"], missing: [], plugins: [{ id: "g@m", source: "marketplace", enabled: true }], selected: "entry" } });
  flushSync();
  await settle();
  expect([...document.querySelectorAll('a[aria-current="true"]')].map((a) => a.getAttribute("href"))).toEqual([expect.stringContaining("gs")]);
});

it("labels a mark in a mixed section with where it applies from", () => {
  const base = { layer: "global" as const, file: "/h/.claude/x", readonly: false };
  const items: Item[] = [
    { ...base, id: "g-skill", kind: "skill", name: "mine", value: {} },
    { ...base, id: "g-synced", kind: "skill", name: "anthropic-skills:docx", value: {}, detail: "claude.ai" },
  ];
  cmp = mount(Tree, { target: document.body, props: { items, findings: [], projects: [], missing: [] } });
  flushSync();
  const labels = [...document.querySelectorAll(".layer-chip[aria-label]")].map((c) => c.getAttribute("aria-label"));
  expect(labels).toContain("Applies from: Global");
  expect(labels).toContain("Applies from: claude.ai");
});
