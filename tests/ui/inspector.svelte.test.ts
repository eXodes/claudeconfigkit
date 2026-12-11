// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Inspector from "../../src/components/Inspector.svelte";
import { href } from "../../src/lib/router.svelte";
import { app } from "../../src/lib/state.svelte";
import type { Item } from "../../src/lib/scan/model";
import type { ActionResult } from "../../src/lib/actions";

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
  app.notice = null;
  vi.restoreAllMocks();
});

function definedIn(items: Item[], item = state) {
  app.items = items;
  cmp = mount(Inspector, { target: document.body, props: { item, onedit: () => {} } });
  flushSync();
  return [...document.querySelectorAll("dt")].find((d) => d.textContent === "Defined in")?.nextElementSibling;
}

it("reads the applying layer row with a pause before applies", () => {
  const setting = (layer: Item["layer"], value: string): Item => ({
    id: layer, kind: "setting", name: "model", layer, file: `/${layer}`, value, readonly: false, ...(layer === "global" ? {} : { project: "/p" }),
  });
  const shared = setting("project-shared", "opus");
  definedIn([setting("global", "sonnet"), shared], shared);
  expect(document.querySelector("li.applies .name")!.textContent).toBe("Project, applies");
  expect(document.querySelector("li.beaten .name")!.textContent).toBe("Global, overridden");
});

it("keeps the layer mark and its space out of the Overridden by link", () => {
  const setting = (layer: Item["layer"], value: string): Item => ({
    id: layer, kind: "setting", name: "model", layer, file: `/${layer}`, value, readonly: false, ...(layer === "global" ? {} : { project: "/p" }),
  });
  const before = app.prefs.projects;
  app.prefs.projects = ["/p"];
  try {
    definedIn([setting("global", "sonnet"), setting("project-shared", "opus")], setting("global", "sonnet"));
  } finally {
    app.prefs.projects = before;
  }
  const dd = [...document.querySelectorAll("dt")].find((d) => d.textContent === "Overridden by")!.nextElementSibling!;
  const link = dd.querySelector("a")!;
  expect(link.querySelector(".layer-chip")).toBeNull();
  expect(link.textContent).toBe(link.textContent!.trim());
  expect(dd.querySelector(".layer-chip")!.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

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
  expect(document.querySelector(".md")!.textContent).toBe("Reads PDFs.");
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

const show = (item: Item, more: Item[] = []) => {
  app.items = [item, ...more];
  cmp = mount(Inspector, { target: document.body, props: { item, onedit: () => {} } });
  flushSync();
};
const labels = () => [...document.querySelectorAll("dt")].map((d) => d.textContent);

it("badge shows the kind in Title Case", () => {
  show(state);
  const badges = [...document.querySelectorAll(".badge")].map((b) => b.textContent);
  expect(badges).toContain("MCP State");
  expect(badges).not.toContain("mcp-state");
});

it("shows details and keeps the raw value closed", () => {
  show({ ...definition, value: { command: "npx" } });
  expect(labels()).toContain("Command");
  const raw = document.querySelector("details")!;
  expect(raw.open).toBe(false);
  expect(raw.querySelector("summary")!.textContent).toBe("Raw value");
});

it("keeps the value open when there are no details", () => {
  show({ ...definition, kind: "setting", name: "model", value: "opus" });
  expect(document.querySelector("details")).toBeNull();
  expect(document.querySelector("pre")!.textContent).toBe("opus");
});

it("keeps the value open for an item with an error", () => {
  show({ ...skillFile, error: "Bad frontmatter" });
  expect(document.querySelector("details")).toBeNull();
  expect(document.querySelector(".md")).toBeNull();
  expect(document.querySelector("pre")!.textContent).toBe("Reads PDFs.");
});

it("puts the item's own description under the name and renders its text", () => {
  show({ ...skillFile, value: { frontmatter: { description: "Read PDF files" }, body: "# Usage" } });
  expect(document.querySelector("header .desc")!.textContent).toBe("Read PDF files");
  expect(labels()).not.toContain("description");
  expect(document.querySelector(".md h3")!.textContent).toBe("Usage");
});

it("lists every hook entry, even when their labels repeat", () => {
  const hooks = [{ command: "one" }, { command: "two" }];
  show({ ...definition, kind: "hook", name: "Stop:0", value: { hooks } });
  expect(labels().filter((l) => l === "Command")).toHaveLength(2);
});

it("links what a plugin ships", () => {
  const plugin: Item = { id: "entry", kind: "plugin", name: "a@m", layer: "global", file: "/h/.claude/settings.json", value: true, readonly: false };
  show(plugin, [{ ...skillFile, fromPlugin: "a@m" }]);
  const link = [...document.querySelectorAll("dt")].find((d) => d.textContent === "Skills")!.nextElementSibling!.querySelector("a")!;
  expect(link.getAttribute("href")).toBe(href("home", skillFile.id));
  expect(link.textContent).toBe("pdf");
});

it("puts Remove after the other actions", () => {
  show({ id: "entry", kind: "plugin", name: "a@m", layer: "global", file: "/h/.claude/settings.json", keyPath: ["enabledPlugins", "a@m"], value: true, readonly: false });
  expect(buttons().at(-1)).toBe("Remove");
});

it("closes the raw value again when another item is shown", () => {
  const server = { ...definition, value: { command: "npx" } };
  const props = $state({ item: server, onedit: () => {} });
  cmp = mount(Inspector, { target: document.body, props });
  flushSync();
  document.querySelector("details")!.open = true;
  props.item = { ...server, id: "other" };
  flushSync();
  expect(document.querySelector("details")!.open).toBe(false);
});

it("labels the meta mark with where the item is stored", () => {
  const skill: Item = { id: "s", kind: "skill", name: "anthropic-skills:docx", layer: "global", file: "/h/.claude/skills/docx", value: {}, readonly: false };
  app.items = [skill];
  cmp = mount(Inspector, { target: document.body, props: { item: skill, onedit: () => {} } });
  flushSync();
  expect(document.querySelector(".meta .layer-chip")!.getAttribute("aria-label")).toBe("Stored in: Global");
});

it("says Project once the whole-project box is ticked on a state item", () => {
  app.items = [state];
  cmp = mount(Inspector, { target: document.body, props: { item: state, onedit: () => {} } });
  flushSync();
  expect(document.querySelector(".meta .layer-chip")!.getAttribute("aria-label")).toBe("Stored in: Project local");
  document.querySelector<HTMLInputElement>(".check input")!.click();
  flushSync();
  expect(document.querySelector(".meta .layer-chip")!.getAttribute("aria-label")).toBe("Stored in: Project");
});

function hold() {
  let finish!: (r: ActionResult) => void;
  let fail!: (e: unknown) => void;
  const act = vi.spyOn(app, "act").mockReturnValue(new Promise((res, rej) => ((finish = res), (fail = rej))));
  const item = pluginState({ enabled: true });
  show(item);
  const button = () => [...document.querySelectorAll("button")].find((b) => /^Disabl/.test(b.textContent!.trim()))!;
  return { act, button, finish, fail };
}
const settle = async () => (await Promise.resolve(), await Promise.resolve(), flushSync());

it("shows the running action with a spinner and announces it until it finishes", async () => {
  const { button, finish } = hold();
  app.notice = { ok: true, text: "Enable done." };
  button().click();
  flushSync();
  expect(button().textContent!.trim()).toBe("Disabling…");
  expect(button().getAttribute("aria-busy")).toBe("true");
  expect(button().querySelector(".spinner")).not.toBeNull();
  expect(document.querySelector("progress")).toBeNull();
  expect(document.querySelector('[role="status"]')!.textContent!.trim()).toBe("Applying change…");
  expect(app.notice).toBeNull();
  finish({ ok: true, entry: null });
  await settle();
  expect(document.querySelector(".spinner")).toBeNull();
  expect(document.querySelector('[role="status"]')!.textContent!.trim()).toBe("");
  expect(document.querySelector(".callout")!.textContent!.trim()).toBe("Disable done.");
});

it("clears the running state when the action fails", async () => {
  const { button, finish } = hold();
  button().click();
  flushSync();
  finish({ ok: false, reason: "io", message: "boom" });
  await settle();
  expect(document.querySelector(".spinner")).toBeNull();
  expect(document.querySelector(".callout")!.textContent!.trim()).toBe("boom");
  expect(button().disabled).toBe(false);
  expect(button().hasAttribute("aria-busy") && button().getAttribute("aria-busy")).not.toBe("true");
});

it("clears the running state when the action throws", async () => {
  const { button, fail } = hold();
  button().click();
  flushSync();
  fail(new Error("x"));
  await settle();
  expect(document.querySelector(".spinner")).toBeNull();
  expect(document.querySelector(".callout")!.textContent!.trim()).toBe("x");
});

it("does not call act twice while running", () => {
  const { act, button } = hold();
  button().click();
  flushSync();
  button().click();
  flushSync();
  expect(act).toHaveBeenCalledTimes(1);
});
