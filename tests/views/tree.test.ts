import { expect, it } from "vitest";
import { definitionOf, rowDetail, sectionMixes, treeSections } from "../../src/lib/views/tree";
import { mixesLayers } from "../../src/lib/views/layer";
import { SYNCED_SKILL, type Item } from "../../src/lib/scan/model";
import type { Plugin } from "../../src/lib/scan/plugins";

const item = (project: string, name = "model"): Item => ({
  id: `${project}:${name}`, kind: "setting", name, layer: "project-shared", project, file: `${project}/.claude/settings.json`, value: 1, readonly: false,
});

it("keys project sections by path and disambiguates same-named projects", () => {
  const s = treeSections([item("/a/app"), item("/b/app")], ["/a/app", "/b/app", "/c/empty"], []);
  expect(s.map((x) => x.key)).toEqual(["project:/a/app", "project:/b/app", "project:/c/empty"]);
  expect(s.map((x) => x.label)).toEqual(["app (/a)", "app (/b)", "empty"]);
  expect(new Set(s.map((x) => x.key)).size).toBe(s.length);
});

it("shows tracked projects with no items and marks missing ones", () => {
  const s = treeSections([], ["/c/empty"], ["/d/gone"]);
  expect(s).toEqual([
    { key: "project:/c/empty", label: "empty", groups: [] },
    { key: "project:/d/gone", label: "gone", note: "Missing", groups: [] },
  ]);
});

it("uses custom names, groups by label with unlabelled last, and hides hidden projects", () => {
  const meta = { "/a/app": { name: "Billing", label: "work" }, "/b/app": { label: "oss" }, "/c/zed": { hidden: true } };
  const s = treeSections([item("/c/zed")], ["/a/app", "/b/app", "/c/zed", "/d/solo"], [], meta);
  expect(s.map((x) => [x.label, x.group])).toEqual([["Billing", "work"], ["app", "oss"], ["solo", "Other"]]);
});

it("keeps a label group together at its first appearance and sorts unlabelled last", () => {
  const meta = { "/a/x": { label: "work" }, "/b/y": { label: "oss" }, "/c/z": { label: "work" } };
  const s = treeSections([], ["/a/x", "/b/y", "/c/z"], [], meta);
  expect(s.map((x) => x.group)).toEqual(["work", "work", "oss"]);
  expect(s.map((x) => x.key)).toEqual(["project:/a/x", "project:/c/z", "project:/b/y"]);
  const u = treeSections([], ["/d/solo", "/b/y"], [], meta);
  expect(u.map((x) => x.key)).toEqual(["project:/b/y", "project:/d/solo"]);
});

it("has no groups when nothing is labelled, and a custom name resolves a clash", () => {
  expect(treeSections([], ["/a/x", "/b/y"], []).every((x) => x.group === undefined)).toBe(true);
  const s = treeSections([], ["/a/app", "/b/app"], [], { "/a/app": { name: "Alpha" } });
  expect(s.map((x) => x.label)).toEqual(["Alpha", "app"]);
});

const rows = (s: ReturnType<typeof treeSections>) => s.flatMap((x) => x.sections ?? [x]).filter((x) => x.key.startsWith("plugin:"));
const plugin = (id: string, enabled = true, more: Partial<Plugin> = {}): Plugin => ({ id, source: "marketplace", enabled, ...more });
const owned = (id: string, kind: Item["kind"] = "skill"): Item => ({
  id: `${id}:${kind}`, kind, name: kind, layer: "plugin", file: `/i/${id}/x`, value: 1, readonly: true, fromPlugin: id,
});
const setting = (layer: Item["layer"], id: string): Item => ({
  id: `${layer}:${id}`, kind: "plugin", name: id, layer, file: "/s.json", value: true, readonly: false,
});

it("puts plugins under Plugins as Installed and Built-in, on above off, between the layers and the projects", () => {
  const items = [setting("managed", "z@m"), owned("z@m")];
  const builtin = { source: "builtin" } as const;
  const s = treeSections(items, ["/a/app"], [], {}, [
    plugin("cc-plugin-b@builtin", false, builtin),
    plugin("a@m", false),
    plugin("z@m"),
    plugin("cc-plugin-z@builtin", true, builtin),
  ]);
  expect(s.map((x) => x.key)).toEqual(["layer:managed", "plugins:installed", "plugins:builtin", "project:/a/app"]);
  expect(s.slice(1, 3).map((x) => [x.label, x.group, x.sections!.map((r) => [r.label, !!r.off])])).toEqual([
    ["Installed", "Plugins", [["z", false], ["a", true]]],
    ["Built-in", "Plugins", [["z", false], ["b", true]]],
  ]);
});

it("orders rows by who decided, then by name", () => {
  const items = [setting("managed", "m@x"), setting("global", "g2@x"), setting("global", "g1@x")];
  const only = { projects: ["/x/edda"], enabledIn: ["/x/edda"] };
  const s = treeSections(items, [], [], {}, [plugin("d2@x"), plugin("g2@x"), plugin("p@x", true, only), plugin("d1@x"), plugin("m@x"), plugin("g1@x")]);
  expect(rows(s).map((x) => x.label)).toEqual(["m", "g1", "g2", "p", "d1", "d2"]);
});

it("notes each plugin's source and who decided it", () => {
  const items = [setting("global", "caveman@caveman"), setting("managed", "b@synced"), setting("global", "cc-plugin-off@builtin")];
  const builtin = { source: "builtin" } as const;
  const plugins = [
    plugin("caveman@caveman"),
    plugin("b@synced", false, { source: "synced" }),
    plugin("c@synced", true, { source: "synced" }),
    plugin("ck@cavekit-marketplace", true, { projects: ["/x/edda"], enabledIn: ["/x/edda"] }),
    plugin("cc-plugin-on@builtin", true, builtin),
    plugin("cc-plugin-off@builtin", false, builtin),
  ];
  const notes = Object.fromEntries(rows(treeSections(items, [], [], {}, plugins)).map((x) => [x.label, x.note]));
  expect(notes).toEqual({
    caveman: "caveman · global",
    b: "off · synced · managed",
    c: "synced · default",
    ck: "cavekit · edda only",
    on: "on",
    off: "off · global",
  });
});

it("puts only a plugin's own components under it", () => {
  const items = [owned("a@m"), owned("a@m", "hook"), owned("b@m", "agent")];
  const s = treeSections(items, [], [], {}, [plugin("a@m"), plugin("b@m"), plugin("c@m")]);
  expect(rows(s).map((x) => x.groups.map((g) => [g.label, g.items.map((r) => r.key)]))).toEqual([
    [["Hooks", ["a@m:hook"]], ["Skills", ["a@m:skill"]]],
    [["Agents", ["b@m:agent"]]],
    [],
  ]);
});

it("heads unlabelled projects as Projects when plugins precede them", () => {
  const groups = (meta: Record<string, { label: string }>) =>
    treeSections([], ["/a/x", "/b/y"], [], meta, [plugin("a@m")]).slice(1).map((x) => x.group);
  expect(groups({})).toEqual(["Projects", "Projects"]);
  expect(groups({ "/a/x": { label: "work" } })).toEqual(["work", "Other"]);
});

it("keeps plugin files without an owner visible", () => {
  const bad: Item = { id: "bad", kind: "setting", name: "plugin.json", layer: "plugin", file: "/p/plugin.json", value: null, readonly: true, error: "invalid-json: x" };
  const s = treeSections([bad, owned("a@m")], [], [], {}, [plugin("a@m")]);
  expect(s.map((x) => x.key)).toEqual(["layer:plugin", "plugins:installed"]);
  expect(s[0]).toEqual({ key: "layer:plugin", label: "Plugin files", group: "Plugins", groups: [{ label: "Settings", items: [expect.objectContaining({ item: bad })] }] });
});

it("describes each row with its file on a name clash, its scope and its state", () => {
  const a: Item = { ...item("/a/app"), id: "1", layer: "project-local", file: "/a/app/.claude/settings.local.json" };
  const b: Item = { ...item("/a/app"), id: "2", disabled: true, error: "x" };
  const [g] = treeSections([a, b], ["/a/app"], [])[0].groups;
  expect(g.items.map((r) => [r.key, r.name, r.detail, r.off])).toEqual([
    ["1", "model", "settings.local.json", false],
    ["2", "model", "settings.json · disabled · error", true],
  ]);
});

const mk = (layer: Item["layer"], kind: Item["kind"], name: string, more: Partial<Item> = {}): Item => {
  const project = layer.startsWith("project") ? "/a/app" : undefined;
  const file = more.file ?? `${project ?? `/h/${layer}`}/x`;
  return { id: `${layer}:${file}:${kind}:${name}:${more.fromPlugin ?? ""}`, kind, name, layer, ...(project && { project }), file, value: 1, readonly: false, ...more };
};
const groups = (items: Item[], plugins: Plugin[] = []) => treeSections(items, ["/a/app"], [], {}, plugins).find((x) => x.key === "project:/a/app")!.groups;
const project = (items: Item[], plugins?: Plugin[]) => Object.fromEntries(groups(items, plugins).map((g) => [g.label, g.items.map((r) => [r.name, r.detail, r.off])]));

it("adds global items to a project and marks the clash loser", () => {
  const g = project([
    mk("project-shared", "skill", "deploy"), mk("global", "skill", "deploy"), mk("global", "skill", "lean"),
    mk("project-shared", "agent", "review"), mk("global", "agent", "review"), mk("global", "memory", "CLAUDE.md"),
  ]);
  expect(g.Skills).toEqual([["deploy", "global", false], ["lean", "global", false], ["deploy", "overridden", true]]);
  expect(g.Agents).toEqual([["review", "", false], ["review", "global · overridden", true]]);
  expect(g["CLAUDE.md"]).toEqual([["CLAUDE.md", "global", false]]);
});

it("hints the file of same-named own rows only, never on an overridden one", () => {
  const g = project([
    mk("project-shared", "command", "a", { file: "/a/app/one.md" }), mk("project-shared", "command", "a", { file: "/a/app/two.md" }),
    mk("project-shared", "agent", "b"), mk("global", "agent", "b"),
    mk("project-shared", "skill", "c", { file: "/a/app/one.md" }), mk("project-shared", "skill", "c", { file: "/a/app/two.md" }), mk("global", "skill", "c"),
  ]);
  expect(g.Commands).toEqual([["a", "one.md", false], ["a", "two.md", false]]);
  expect(g.Agents).toEqual([["b", "", false], ["b", "global · overridden", true]]);
  expect(g.Skills).toEqual([["c", "global", false], ["c", "overridden", true], ["c", "overridden", true]]);
});

it("lists components of the plugins on in the project only", () => {
  const items = [
    mk("plugin", "skill", "a", { fromPlugin: "on@synced", disabled: true }),
    mk("plugin", "skill", "b", { fromPlugin: "off@m" }),
    mk("project-shared", "plugin", "on@synced", { value: true }),
    mk("project-shared", "plugin", "off@m", { value: false }),
    mk("project-shared", "plugin", "ghost@m", { value: true }),
  ];
  const g = project(items, [plugin("on@synced", false, { source: "synced" }), plugin("off@m"), plugin("d@m"), plugin("idle@m", false), plugin("s@synced", false, { source: "synced" })]);
  expect(g.Skills).toEqual([["a", "plugin on · claude.ai", false]]);
  expect(g.Plugins).toEqual([
    ["d", "default", false], ["on", "this project · claude.ai", false], ["idle", "off · default", true],
    ["s", "off · claude.ai", true], ["ghost@m", "not installed", true], ["off", "off · this project", true],
  ]);
});

it("names who decided each plugin and links the deciding entry", () => {
  const items = [
    mk("global", "plugin", "g@m", { file: "/h/.claude/settings.json" }),
    mk("managed", "plugin", "m@m", { value: false }),
    mk("project-shared", "plugin", "m@m", { value: false }),
    mk("project-shared", "plugin", "l@m", { value: true }),
    mk("project-local", "plugin", "l@m", { value: false }),
  ];
  const list = [
    plugin("g@m"), plugin("m@m"), plugin("l@m"), plugin("s@synced", true, { source: "synced" }),
    plugin("cc-plugin-b@builtin", true, { source: "builtin" }),
    plugin("here@m", false, { projects: ["/a/app"], enabledIn: ["/a/app"] }),
    plugin("there@m", true, { projects: ["/b/other"], enabledIn: ["/b/other"] }),
  ];
  const rows = groups(items, list)[0].items;
  expect(rows.map((r) => [r.key, r.name, r.detail, (r.def ?? r.item)?.layer])).toEqual([
    ["plugin:cc-plugin-b@builtin", "b", "built-in", undefined],
    ["plugin:g@m", "g", "global", "global"],
    ["plugin:s@synced", "s", "claude.ai", undefined],
    ["plugin:here@m", "here", "this project", undefined],
    ["plugin:m@m", "m", "off · managed", "managed"],
    ["plugin:l@m", "l", "off · this project", "project-local"],
  ]);
});

it("lists a plugin installed only elsewhere as not installed when the project names it", () => {
  const entry = mk("project-shared", "plugin", "there@m", { value: true });
  const [g] = groups([entry], [plugin("there@m", true, { projects: ["/b/other"], enabledIn: ["/b/other"] })]);
  expect(g.items.map((r) => [r.key, r.name, r.detail, r.off, r.item])).toEqual([["plugin:there@m", "there@m", "not installed", true, entry]]);
});

it("links a not installed row to the project entry that turns the plugin on", () => {
  const linked = (local: boolean, shared: boolean) => {
    const [g] = groups([mk("project-shared", "plugin", "ghost@m", { value: shared }), mk("project-local", "plugin", "ghost@m", { value: local })], []);
    return g.items[0].item?.layer;
  };
  expect(linked(false, true)).toBe("project-shared");
  expect(linked(true, true)).toBe("project-local");
  expect(linked(false, false)).toBe("project-local");
});

it("opens a project's plugin state and keeps the deciding entry behind it", () => {
  const states = ["g@m", "free@m"].map((id) => mk("project-local", "plugin-state", id, { value: { enabled: true } }));
  const other = mk("project-local", "plugin-state", "g@m", { id: "other", project: "/b/other" });
  const entry = mk("global", "plugin", "g@m", { file: "/h/.claude/settings.json" });
  const ghost = mk("project-shared", "plugin", "ghost@m", { value: true });
  const [g] = groups([entry, ghost, other, ...states], [plugin("g@m"), plugin("free@m")]);
  expect(g.items.map((r) => [r.key, r.item, r.def])).toEqual([
    ["plugin:free@m", states[1], undefined],
    ["plugin:g@m", states[0], entry],
    ["plugin:ghost@m", ghost, undefined],
  ]);
  expect(definitionOf([entry, ...states], states[0])).toBe(entry);
  expect(definitionOf([entry, ...states], states[1])).toBeUndefined();
});

it("treats a server-managed plugin entry as managed over the project's own", () => {
  const remote = mk("global", "plugin", "a@m", { file: "/h/.claude/remote-settings.json", value: false });
  const items = [mk("project-local", "plugin", "a@m", { value: true }), remote];
  const s = treeSections(items, ["/a/app"], [], {}, [plugin("a@m")]);
  const [row] = s.find((x) => x.key === "project:/a/app")!.groups[0].items;
  expect([row.detail, row.def]).toEqual(["off · managed", remote]);
  expect(rows(s)[0].note).toBe("m · managed");
});

it("inherits hooks from global settings but not from the home folder's local file", () => {
  const g = project([
    mk("global", "hook", "Stop", { file: "/h/.claude/settings.json" }),
    mk("global", "hook", "PreToolUse", { file: "/h/.claude/settings.local.json" }),
    mk("global", "hook", "SessionStart", { file: "/h/.claude/remote-settings.json" }),
  ]);
  expect(g.Hooks).toEqual([["SessionStart", "managed", false], ["Stop", "global", false]]);
});

const state = (name: string, origin: string, more: Partial<Item> = {}) => mk("project-local", "mcp-state", name, { detail: origin, value: { origin, enabled: true }, ...more });

it("shows one MCP list from the project's server states", () => {
  const g = project([
    mk("project-local", "mcp", "db", { file: "/h/.claude.json" }),
    mk("project-shared", "mcp", "db", { file: "/a/app/.mcp.json" }),
    state("db", "local", { file: "/h/.claude.json" }),
    state("ctx", "connector", { disabled: true }),
  ]);
  expect(Object.keys(g)).toEqual(["MCP servers"]);
  expect(g["MCP servers"]).toEqual([["db", "local", false], ["ctx", "claude.ai · disabled", true], ["db", "overridden", true]]);
});

it("finds the definition behind each server state", () => {
  const cj = "/h/.claude.json";
  const defs = [
    mk("project-local", "mcp", "l", { file: cj }),
    mk("project-shared", "mcp", "p", { file: "/a/app/.mcp.json" }),
    mk("global", "mcp", "u", { file: cj }),
    mk("global", "mcp", "c", { file: cj, keyPath: ["claudeAiMcpEverConnected"] }),
    mk("plugin", "mcp", "s", { fromPlugin: "x@m" }),
    mk("managed", "mcp", "m"),
  ];
  const states = [
    state("l", "local", { file: cj }), state("p", "project", { file: "/a/app/.mcp.json" }), state("u", "user", { file: cj }),
    state("c", "connector", { file: cj }), state("plugin:x:s", "plugin", { file: cj }), state("m", "managed", { file: cj }),
  ];
  expect(states.map((s) => definitionOf(defs, s))).toEqual(defs);
  expect(groups([...defs.slice(0, 2), ...states.slice(0, 2)])[0].items.map((r) => r.def)).toEqual(defs.slice(0, 2));
});

it("lets a skill beat a command of the same name at any level, but not across plugins", () => {
  const g = project(
    [
      mk("project-shared", "command", "deploy"), mk("global", "skill", "deploy"),
      mk("project-shared", "command", "lint"), mk("plugin", "skill", "lint", { fromPlugin: "on@m" }),
      mk("project-shared", "skill", "fmt"), mk("plugin", "command", "fmt", { fromPlugin: "on@m" }),
    ],
    [plugin("on@m")],
  );
  expect(g.Commands).toEqual([["fmt", "plugin on", false], ["lint", "", false], ["deploy", "overridden", true]]);
  expect(g.Skills).toEqual([["deploy", "global", false], ["lint", "plugin on", false], ["fmt", "", false]]);
});

it("says when an inherited item has an error", () => {
  expect(project([mk("global", "agent", "bad", { error: "x" })]).Agents).toEqual([["bad", "global · error", false]]);
});

it("gives a missing project no inherited rows", () => {
  const s = treeSections([mk("global", "skill", "lean")], [], ["/d/gone"]);
  expect(s.find((x) => x.key === "project:/d/gone")!.groups).toEqual([]);
});

it("sorts project rows by source, then source label, then name", () => {
  const from = (name: string, fromPlugin: string) => mk("plugin", "skill", name, { fromPlugin });
  const g = project(
    [
      mk("project-shared", "skill", "a"), from("b", "bb@m"), from("z", "aa@m"), from("c", "s@synced"),
      mk("global", "skill", "e"), mk("global", "skill", "d"), mk("managed", "skill", "f"),
      state("a", "project"), state("b", "plugin"), state("c", "connector"), state("d", "user"), state("e", "managed"),
    ],
    [plugin("aa@m"), plugin("bb@m"), plugin("s@synced", true, { source: "synced" })],
  );
  expect(g.Skills.map((r) => r[0])).toEqual(["f", "d", "e", "c", "z", "b", "a"]);
  expect(g["MCP servers"].map((r) => r[0])).toEqual(["e", "d", "c", "b", "a"]);
});

it("lists rows that are on before rows that are off, whatever their source", () => {
  const g = project([
    mk("managed", "command", "a"), mk("global", "skill", "a"), mk("project-shared", "command", "z"),
    mk("project-shared", "mcp", "db", { file: "/a/app/.mcp.json" }), state("db", "local"), state("old", "managed", { disabled: true }), state("web", "project"),
  ]);
  expect(g.Commands).toEqual([["z", "", false], ["a", "managed · overridden", true]]);
  expect(g["MCP servers"]).toEqual([["db", "local", false], ["web", "project", false], ["old", "managed · disabled", true], ["db", "overridden", true]]);
});

const overrides = (layer: Item["layer"], value: Record<string, string>, file = "/s/settings.json") => mk(layer, "setting", "skillOverrides", { value, file });

it("applies skillOverrides to a project's skills, the closest file winning", () => {
  const g = project([
    mk("global", "skill", "a"), mk("global", "skill", "b"), mk("project-shared", "skill", "c"), mk("global", "skill", "d"), mk("global", "skill", "e"),
    mk("plugin", "skill", "a", { fromPlugin: "p@m" }),
    overrides("global", { a: "off", b: "off", e: "user-invocable-only" }),
    overrides("project-shared", { b: "on", c: "off" }),
    overrides("project-local", { d: "name-only" }),
    overrides("global", { c: "on", d: "off" }, "/h/.claude/settings.local.json"),
  ], [plugin("p@m")]);
  expect(g.Skills).toEqual([
    ["b", "global", false], ["d", "global · name only", false], ["e", "global · user only", false], ["a", "plugin p", false],
    ["a", "global · disabled", true], ["c", "disabled", true],
  ]);
});

it("applies only user and managed skillOverrides to the Global section", () => {
  const s = treeSections([
    mk("global", "skill", "a"), mk("global", "skill", "b"),
    overrides("global", { a: "off" }),
    overrides("project-local", { b: "off" }),
  ], ["/a/app"], []);
  const skills = s.find((x) => x.key === "layer:global")!.groups.find((x) => x.label === "Skills")!;
  expect(skills.items.map((r) => [r.name, r.detail, r.off])).toEqual([["a", "disabled", true], ["b", "", false]]);
});

it("merges managed skillOverrides files, server-managed settings first", () => {
  const g = project([
    mk("global", "skill", "a"), mk("global", "skill", "b"), mk("global", "skill", "c"),
    overrides("global", { c: "off" }, "/h/.claude/remote-settings.json"),
    overrides("managed", { a: "off", c: "on" }, "/m/managed-settings.json"),
    overrides("managed", { b: "off" }, "/m/managed-settings.d/x.json"),
  ]);
  expect(g.Skills.map((r) => [r[0], r[2]])).toEqual([["a", true], ["b", true], ["c", true]]);
});

it("tags an inherited claude.ai skill with its source", () => {
  const g = project([mk("global", "skill", "anthropic-skills:pdf", { readonly: true, detail: "claude.ai" }), mk("global", "skill", "lean")]);
  expect(g.Skills).toEqual([["lean", "global", false], ["anthropic-skills:pdf", "claude.ai", false]]);
});

it("opens a project's skill state, keeping the file behind it; plugin and overridden rows open their file", () => {
  const own = mk("project-shared", "skill", "a");
  const global = mk("global", "skill", "a", { id: "global-a" });
  const plug = mk("plugin", "skill", "a", { id: "plugin-a", fromPlugin: "p@m" });
  const state = mk("project-local", "skill-state", "a", { value: { mode: "on" } });
  const other = mk("project-local", "skill-state", "a", { id: "other", project: "/b/other" });
  const g = groups([own, global, plug, other, state], [plugin("p@m")]).find((x) => x.label === "Skills")!;
  expect(g.items.map((r) => [r.key, r.item, r.def])).toEqual([
    [global.id, state, global],
    [plug.id, plug, undefined],
    [own.id, own, undefined],
  ]);
});

it("defines a skill state by the clash winner: managed, then global, then the project's own", () => {
  const own = mk("project-shared", "skill", "a");
  const global = mk("global", "skill", "a", { id: "g" });
  const managed = mk("managed", "skill", "a", { id: "m" });
  const plug = mk("plugin", "skill", "a", { id: "p", fromPlugin: "p@m" });
  const state = mk("project-local", "skill-state", "a", { value: { mode: "on" } });
  expect(definitionOf([plug, own, global, managed], state)).toBe(managed);
  expect(definitionOf([plug, own, global], state)).toBe(global);
  expect(definitionOf([plug, own], state)).toBe(own);
  expect(definitionOf([plug], state)).toBeUndefined();
});

it("lists a row per user plugin state under Global, opening the state", () => {
  const settings = (name: string, more: Partial<Item> = {}) => mk("global", "plugin", name, { file: "/h/.claude/settings.json", ...more });
  const on = mk("global", "plugin-state", "a@m", { value: { enabled: true } });
  const off = mk("global", "plugin-state", "b@m", { value: { enabled: false }, disabled: true });
  const bare = mk("global", "plugin-state", "c@m", { value: { enabled: true } });
  const entry = settings("a@m");
  const stray = settings("ghost@m");
  const local = mk("global", "plugin", "a@m", { file: "/h/.claude/settings.local.json" });
  const g = treeSections([on, off, bare, entry, local, stray], [], []).find((x) => x.key === "layer:global")!.groups.find((x) => x.label === "Plugins")!;
  expect(g.items.map((r) => [r.name, r.detail, r.off, r.item, r.def])).toEqual([
    ["a", "", false, on, entry],
    ["b", "off", true, off, undefined],
    ["c", "", false, bare, undefined],
    ["a@m", "", false, local, undefined],
    ["ghost@m", "", false, stray, undefined],
  ]);
});

it("points a Global state row at the managed entry when one exists", () => {
  const state = mk("global", "plugin-state", "a@m");
  const user = mk("global", "plugin", "a@m", { file: "/h/.claude/settings.json" });
  const remote = mk("global", "plugin", "a@m", { file: "/h/.claude/remote-settings.json" });
  const g = treeSections([state, user, remote], [], []).find((x) => x.key === "layer:global")!.groups.find((x) => x.label === "Plugins")!;
  expect(g.items.map((r) => [r.item, r.def])).toEqual([[state, remote], [user, undefined]]);
});

it("tags global plugin rows from claude.ai or built in, like a project row", () => {
  const st = (id: string, off = false) => mk("global", "plugin-state", id, { value: { enabled: !off }, ...(off && { disabled: true }) });
  const list = [plugin("s@synced", true, { source: "synced" }), plugin("cc-plugin-b@builtin", true, { source: "builtin" }), plugin("o@synced", false, { source: "synced" })];
  const items = [st("s@synced"), st("cc-plugin-b@builtin"), st("o@synced", true)];
  const g = treeSections(items, [], [], {}, list).find((x) => x.key === "layer:global")!.groups[0];
  expect(g.items.map((r) => [r.name, r.detail, r.layer])).toEqual([["s", "claude.ai", "claude-ai"], ["b", "built-in", "global"], ["o", "off · claude.ai", "claude-ai"]]);
});

it("resolves a global plugin state to the managed entry, else settings.json", () => {
  const state = mk("global", "plugin-state", "a@m");
  const user = mk("global", "plugin", "a@m", { file: "/h/.claude/settings.json" });
  const local = mk("global", "plugin", "a@m", { file: "/h/.claude/settings.local.json" });
  const remote = mk("global", "plugin", "a@m", { file: "/h/.claude/remote-settings.json" });
  expect(definitionOf([local, user, remote, state], state)).toBe(remote);
  expect(definitionOf([local, user, state], state)).toBe(user);
  expect(definitionOf([local, state], state)).toBeUndefined();
});

const layersOf = (items: Item[], plugins: Plugin[] = []) =>
  Object.fromEntries(groups(items, plugins).map((g) => [g.label, g.items.map((r) => [r.name, r.layer])]));

it("gives each project row the layer it comes from", () => {
  const g = layersOf([
    mk("project-shared", "agent", "shared"), mk("project-local", "agent", "local"),
    mk("global", "agent", "glob"), mk("managed", "agent", "man"),
    mk("plugin", "agent", "plug", { fromPlugin: "on@m" }), mk("plugin", "agent", "sync", { fromPlugin: "s@synced" }),
    mk("global", "skill", `${SYNCED_SKILL}pdf`),
  ], [plugin("on@m"), plugin("s@synced", true, { source: "synced" })]);
  expect(Object.fromEntries(g.Agents)).toEqual({ shared: "project-shared", local: "project-local", glob: "global", man: "managed", plug: "plugin", sync: "claude-ai" });
  expect(g.Skills).toEqual([[`${SYNCED_SKILL}pdf`, "claude-ai"]]);
});

it("gives MCP rows the layer of their origin", () => {
  const origins = ["managed", "user", "connector", "plugin", "local", "project"];
  const g = layersOf(origins.map((o) => state(o, o)));
  expect(g["MCP servers"]).toEqual([["managed", "managed"], ["user", "global"], ["connector", "claude-ai"], ["plugin", "plugin"], ["local", "project-local"], ["project", "project-shared"]]);
});

it("gives plugin rows the layer of who decided them", () => {
  const items = [mk("managed", "plugin", "m@m", { value: false }), mk("project-shared", "plugin", "here@m", { value: true }), mk("global", "plugin", "g@m", { file: "/h/.claude/settings.json" })];
  const g = layersOf(items, [plugin("m@m"), plugin("here@m"), plugin("g@m"), plugin("s@synced", true, { source: "synced" })]);
  expect(Object.fromEntries(g.Plugins)).toEqual({ m: "managed", g: "global", s: "claude-ai", here: "project-shared" });
});

it("gives plugin rows decided by settings.local.json the local layer", () => {
  const items = [mk("project-local", "plugin", "loc@m", { value: true }), mk("project-local", "plugin", "gone@m", { value: true })];
  const g = layersOf(items, [plugin("loc@m")]);
  expect(Object.fromEntries(g.Plugins)).toEqual({ loc: "project-local", "gone@m": "project-local" });
});

it("gives a not-installed plugin row the layer of the entry that wants it", () => {
  const g = layersOf([mk("project-shared", "plugin", "gone@m", { value: true })], []);
  expect(Object.fromEntries(g.Plugins)).toEqual({ "gone@m": "project-shared" });
});

it("marks claude.ai skills and connectors under Global with the claude.ai layer", () => {
  const s = treeSections([
    mk("global", "skill", `${SYNCED_SKILL}pdf`), mk("global", "mcp", "ctx", { keyPath: ["claudeAiMcpEverConnected", "0"] }),
    mk("global", "skill", "lean"), mk("global", "setting", "model"),
  ], [], []);
  const rows = Object.fromEntries(s[0].groups.flatMap((g) => g.items).map((r) => [r.name, r.layer]));
  expect(rows).toEqual({ [`${SYNCED_SKILL}pdf`]: "claude-ai", ctx: "claude-ai", lean: "global", model: "global" });
  expect(mixesLayers(Object.values(rows).map((layer) => ({ layer })))).toBe(true);
});

it("decides chips per section across its groups", () => {
  const section = (items: Item[]) => treeSections(items, ["/a/app"], []).find((x) => x.key === "project:/a/app")!;
  expect(sectionMixes(section([mk("project-shared", "setting", "model"), mk("project-local", "hook", "Stop")]))).toBe(true);
  expect(sectionMixes(section([mk("project-shared", "setting", "model"), mk("global", "agent", "a")]))).toBe(true);
  expect(sectionMixes(section([mk("project-shared", "setting", "model"), mk("project-shared", "hook", "Stop")]))).toBe(false);
  expect(sectionMixes(section([mk("project-local", "setting", "model"), mk("project-local", "hook", "Stop")]))).toBe(false);
});

it("says local in words only on a project-local row that has no chip", () => {
  const [row] = groups([mk("project-local", "setting", "model", { disabled: true })])[0].items;
  expect(row.detail).toBe("disabled");
  expect(rowDetail(row, false)).toBe("local · disabled");
  expect(rowDetail(row, true)).toBe("disabled");
  const [mcp] = groups([state("db", "local")])[0].items;
  expect(rowDetail(mcp, false)).toBe("local");
  expect(rowDetail(mcp, true)).toBe("");
  expect(rowDetail({ ...mcp, detail: "local · disabled" }, true)).toBe("disabled");
  expect(rowDetail({ ...row, layer: "project-shared" }, false)).toBe("disabled");
});
