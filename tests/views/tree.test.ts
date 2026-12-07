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

const plugin = (id: string, enabled = true, more: Partial<Plugin> = {}): Plugin => ({ id, source: "marketplace", enabled, ...more });
const owned = (id: string, kind: Item["kind"] = "skill"): Item => ({
  id: `${id}:${kind}`, kind, name: kind, layer: "plugin", file: `/i/${id}/x`, value: 1, readonly: true, fromPlugin: id,
});
const setting = (layer: Item["layer"], id: string): Item => ({
  id: `${layer}:${id}`, kind: "plugin", name: id, layer, file: "/s.json", value: true, readonly: false,
});

it("makes one section per plugin, on first then by id, between the layers and the projects", () => {
  const items = [setting("managed", "z@m"), owned("z@m")];
  const s = treeSections(items, ["/a/app"], [], {}, [plugin("z@m"), plugin("a@m", false), plugin("b@m")]);
  expect(s.map((x) => x.key)).toEqual(["layer:managed", "plugin:b@m", "plugin:z@m", "plugin:a@m", "project:/a/app"]);
  expect(s.slice(1, 4).map((x) => [x.label, x.group])).toEqual([["b@m", "Plugins"], ["z@m", "Plugins"], ["a@m", "Plugins"]]);
});

it("notes each plugin's state and who decided it", () => {
  const items = [setting("global", "a@m"), setting("managed", "b@m"), setting("global", "b@m")];
  const plugins = [
    plugin("a@m"),
    plugin("b@m", false),
    plugin("c@m"),
    plugin("d@builtin", true, { source: "builtin" }),
    plugin("e@m", true, { projects: ["/x/edda"], enabledIn: ["/x/edda"] }),
  ];
  const notes = Object.fromEntries(treeSections(items, [], [], {}, plugins).map((x) => [x.label, x.note]));
  expect(notes).toMatchObject({
    "a@m": "on · global",
    "b@m": "off · managed",
    "c@m": "on · default",
    "d@builtin": "on · builtin",
    "e@m": "on · edda only",
  });
});

it("puts only a plugin's own components under it", () => {
  const items = [owned("a@m"), owned("a@m", "hook"), owned("b@m", "agent")];
  const s = treeSections(items, [], [], {}, [plugin("a@m"), plugin("b@m"), plugin("c@m")]);
  expect(s.map((x) => x.groups.map((g) => [g.label, g.items.map((i) => i.id)]))).toEqual([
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
  expect(s.map((x) => x.key)).toEqual(["plugin:a@m", "layer:plugin"]);
  expect(s[1]).toEqual({ key: "layer:plugin", label: "Plugin files", groups: [{ label: "Settings", items: [bad] }] });
});
