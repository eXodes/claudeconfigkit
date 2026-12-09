import { describe, expect, it } from "vitest";
import { layerRows } from "../../src/lib/views/layers";
import type { Item } from "../../src/lib/scan/model";

let n = 0;
const mk = (layer: Item["layer"], name: string, value: unknown, kind: Item["kind"] = "setting"): Item => ({
  id: `i${n++}`, kind, name, layer, file: "/f", value, readonly: false, ...(layer.startsWith("project") ? { project: "/p" } : {}),
});
const states = (rows: ReturnType<typeof layerRows>) => Object.fromEntries(rows!.map((r) => [r.layer, r.state]));

describe("layerRows", () => {
  it("override key: closest wins, others beaten, managed unset", () => {
    const g = mk("global", "model", "a"), s = mk("project-shared", "model", "b"), l = mk("project-local", "model", "c");
    const rows = layerRows([g, s, l], s);
    expect(states(rows)).toEqual({ managed: "unset", "project-local": "applies", "project-shared": "beaten", global: "beaten" });
    expect(rows![1]).toMatchObject({ value: "c", itemId: l.id });
  });
  it("merge key: every layer applies", () => {
    const g = mk("global", "env", { A: "1" }), s = mk("project-shared", "env", { B: "2" });
    expect(states(layerRows([g, s], s))).toEqual({ managed: "unset", "project-local": "unset", "project-shared": "applies", global: "applies" });
  });
  it("managed override value applies and beats the rest", () => {
    const m = mk("managed", "model", "m"), s = mk("project-shared", "model", "b");
    const rows = layerRows([m, s], s);
    expect(states(rows)).toEqual({ managed: "applies", "project-local": "unset", "project-shared": "beaten", global: "unset" });
    expect(rows![0]).toMatchObject({ value: "m", itemId: m.id });
  });
  it("managed merge value sits beside the project value", () => {
    const m = mk("managed", "env", { A: "1" }), s = mk("project-shared", "env", { B: "2" });
    expect(states(layerRows([m, s], s))).toEqual({ managed: "applies", "project-local": "unset", "project-shared": "applies", global: "unset" });
  });
  it("Desktop is neutral beside Claude Code and absent when it sets nothing", () => {
    const s = mk("project-shared", "model", "b"), d = mk("desktop", "model", "d");
    expect(states(layerRows([s, d], s))).toEqual({ managed: "unset", "project-local": "unset", "project-shared": "applies", global: "unset", desktop: "neutral" });
    const g = mk("global", "model", "g");
    expect(states(layerRows([s, g], s))).not.toHaveProperty("desktop");
  });
  it("is undefined for global, Desktop and non-setting items", () => {
    const g = mk("global", "model", "a"), d = mk("desktop", "model", "d"), h = mk("project-shared", "PreToolUse", {}, "hook");
    expect(layerRows([g, d, h], g)).toBeUndefined();
    expect(layerRows([g, d, h], d)).toBeUndefined();
    expect(layerRows([g, d, h], h)).toBeUndefined();
  });
  it("lists rows managed, local, shared, global", () => {
    const s = mk("project-shared", "model", "b");
    const all = [mk("global", "model", "a"), s, mk("project-local", "model", "c")];
    expect(layerRows(all, s)!.map((r) => r.layer)).toEqual(["managed", "project-local", "project-shared", "global"]);
  });
  it("is undefined for a settings file that failed to parse", () => {
    const s = { ...mk("project-shared", "settings.json", undefined), error: "bad" } as Item;
    expect(layerRows([s], s)).toBeUndefined();
  });
  it("shows every layer unset when effective has no row for the item", () => {
    const s = mk("project-shared", "model", "b");
    expect(states(layerRows([], s))).toEqual({ managed: "unset", "project-local": "unset", "project-shared": "unset", global: "unset" });
  });
  it("a managed drop-in overrides the base managed file", () => {
    const base = { ...mk("managed", "model", "base"), file: "/Library/Application Support/ClaudeCode/managed-settings.json" };
    const drop = { ...mk("managed", "model", "drop"), file: "/Library/Application Support/ClaudeCode/managed-settings.d/10-team.json" };
    const s = mk("project-shared", "model", "b");
    expect(layerRows([base, drop, s], s)![0]).toMatchObject({ layer: "managed", state: "applies", value: "drop", itemId: drop.id });
  });
  it("server-managed settings beat the managed files", () => {
    const remote = { ...mk("global", "model", "remote"), file: "/home/.claude/remote-settings.json" };
    const file = { ...mk("managed", "model", "file"), file: "/Library/Application Support/ClaudeCode/managed-settings.json" };
    const s = mk("project-shared", "model", "b");
    expect(layerRows([file, remote, s], s)![0]).toMatchObject({ value: "remote", itemId: remote.id });
  });
});
