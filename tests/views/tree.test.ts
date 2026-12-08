import { expect, it } from "vitest";
import { treeSections } from "../../src/lib/views/tree";
import type { Item } from "../../src/lib/scan/model";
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
    ["1", "model", "settings.local.json · local", false],
    ["2", "model", "settings.json · disabled · error", true],
  ]);
});
