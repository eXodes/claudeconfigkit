import { expect, it } from "vitest";
import { treeSections } from "../../src/lib/views/tree";
import type { Item } from "../../src/lib/scan/model";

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
