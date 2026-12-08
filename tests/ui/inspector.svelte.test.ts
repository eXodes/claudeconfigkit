// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Inspector from "../../src/components/Inspector.svelte";
import { href } from "../../src/lib/router.svelte";
import { app } from "../../src/lib/state.svelte";
import type { Item } from "../../src/lib/scan/model";

const state: Item = {
  id: "state", kind: "mcp-state", name: "db", layer: "project-local", project: "/p", file: "/p/.mcp.json",
  value: { origin: "project", enabled: true }, readonly: false,
};
const definition: Item = { id: "def", kind: "mcp", name: "db", layer: "project-shared", project: "/p", file: "/p/.mcp.json", value: {}, readonly: false };

let cmp: ReturnType<typeof mount>;
afterEach(() => {
  unmount(cmp);
  document.body.innerHTML = "";
  app.items = [];
});

function definedIn(items: Item[], item = state) {
  app.items = items;
  cmp = mount(Inspector, { target: document.body, props: { item, onedit: () => {} } });
  flushSync();
  return [...document.querySelectorAll("dt")].find((d) => d.textContent === "Defined in")?.nextElementSibling;
}

it("links a project's server state to the server definition", () => {
  const link = definedIn([state, definition])!.querySelector("a")!;
  expect(link.getAttribute("href")).toBe(href("home", definition.id));
  expect(link.textContent).toBe(definition.file);
});

it("has no definition link when the server is not defined in any tracked file", () => {
  expect(definedIn([state])).toBeUndefined();
});

const pluginState = (value: unknown): Item => ({
  id: "plugin-state", kind: "plugin-state", name: "a@m", layer: "project-local", project: "/p", file: "/p/.claude/settings.local.json", value, readonly: false,
});
const buttons = () => [...document.querySelectorAll("button")].map((b) => b.textContent!.trim());

it("toggles a project's plugin and links the entry that decides it", () => {
  const entry: Item = { id: "entry", kind: "plugin", name: "a@m", layer: "global", file: "/h/.claude/settings.json", value: true, readonly: false };
  const item = pluginState({ enabled: true });
  const link = definedIn([item, entry], item)!.querySelector("a")!;
  expect(link.getAttribute("href")).toBe(href("home", entry.id));
  expect(buttons()).toEqual(["Disable"]);
});

it("says who locked a plugin instead of offering a button", () => {
  const item = pluginState({ enabled: true, locked: "Set by your organization" });
  definedIn([item], item);
  expect(document.querySelector(".callout")?.textContent).toBe("Set by your organization");
  expect(buttons()).toEqual([]);
});

it("says why a server cannot be turned on personally instead of offering a button", () => {
  const item: Item = { ...state, value: { origin: "project", enabled: false, localLocked: "Disabled in shared settings" } };
  definedIn([item], item);
  expect(document.querySelector(".callout")?.textContent).toBe("Disabled in shared settings");
  expect(buttons()).toEqual([]);
});

it("offers to install a plugin the project names but lacks", () => {
  const item: Item = {
    id: "entry", kind: "plugin", name: "a@m", layer: "project-shared", project: "/p", file: "/p/.claude/settings.json",
    keyPath: ["enabledPlugins", "a@m"], value: true, readonly: false, missing: true,
  };
  definedIn([item], item);
  expect(buttons().filter((b) => b !== "Edit")).toEqual(["Install"]);
});

const checkbox = () => document.querySelector<HTMLInputElement>("input[type=checkbox]");
const tick = () => (checkbox()!.click(), flushSync());

it("offers both verbs once the whole project is chosen", () => {
  const item = pluginState({ enabled: true });
  definedIn([item], item);
  expect(checkbox()!.checked).toBe(false);
  expect(checkbox()!.closest("label")!.textContent!.trim()).toBe("Apply to the whole project");
  tick();
  expect(buttons()).toEqual(["Enable", "Disable"]);
  tick();
  expect(buttons()).toEqual(["Disable"]);
});

it("keeps the reason and offers the checkbox when only the project level can change a server", () => {
  const item: Item = { ...state, value: { origin: "project", enabled: false, localLocked: "Disabled in shared settings" } };
  definedIn([item], item);
  tick();
  expect(document.querySelector(".callout")?.textContent).toBe("Disabled in shared settings");
  expect(buttons()).toEqual(["Enable", "Disable"]);
});

it.each([{ locked: "x" }, { homeFolder: true }])("has no checkbox for a state no project file can change (%o)", (more) => {
  const item: Item = { ...state, value: { origin: "user", enabled: true, ...more } };
  definedIn([item], item);
  expect(checkbox()).toBeNull();
});

it("unticks when another item is shown, and stays ticked when the same one is rescanned", () => {
  const props = $state({ item: pluginState({ enabled: true }), onedit: () => {} });
  cmp = mount(Inspector, { target: document.body, props });
  flushSync();
  tick();
  props.item = pluginState({ enabled: false });
  flushSync();
  expect(checkbox()!.checked).toBe(true);
  props.item = { ...state };
  flushSync();
  expect(checkbox()!.checked).toBe(false);
});

const skillFile: Item = { id: "skill", kind: "skill", name: "pdf", layer: "global", file: "/h/.claude/skills/pdf/SKILL.md", value: { frontmatter: {}, body: "Reads PDFs." }, readonly: false };
const skillState = (value: unknown): Item => ({
  id: "skill-state", kind: "skill-state", name: "pdf", layer: "project-local", project: "/p", file: "/p/.claude/settings.local.json", value, readonly: false,
});

it("shows the skill's text, where it is defined, and a toggle for you or the whole project", () => {
  const item = skillState({ mode: "on" });
  const link = definedIn([item, skillFile], item)!.querySelector("a")!;
  expect(link.getAttribute("href")).toBe(href("home", skillFile.id));
  expect(document.querySelector("pre")!.textContent).toBe("Reads PDFs.");
  expect(buttons()).toEqual(["Disable"]);
  tick();
  expect(buttons()).toEqual(["Enable", "Disable"]);
});

it("names a partial skill mode and offers both verbs", () => {
  const item = skillState({ mode: "name-only" });
  definedIn([item, skillFile], item);
  expect([...document.querySelectorAll(".badge")].map((b) => b.textContent)).toContain("name only");
  expect(buttons()).toEqual(["Enable", "Disable"]);
});
