import { describe, expect, it } from "vitest";
import { cellState, effective } from "../../src/lib/views/effective";
import type { Item } from "../../src/lib/scan/model";

let n = 0;
const item = (o: Partial<Item> & Pick<Item, "kind" | "name">): Item => ({ id: `i${n++}`, layer: "global", file: "/f", value: null, readonly: false, ...o });
const row = (rows: ReturnType<typeof effective>, key: string) => rows.find((r) => r.key === key)!;
const local = { layer: "project-local", project: "/p" } as const;
const shared = { layer: "project-shared", project: "/p" } as const;
const setting = (name: string, global: unknown, other: unknown, at: typeof local | typeof shared = local) =>
  row(effective([item({ kind: "setting", name, value: global }), item({ kind: "setting", name, value: other, ...at })], "/p"), `setting:${name}`);

describe("effective", () => {
  it("the closest layer overrides a single value", () => {
    const g = item({ kind: "setting", name: "model", value: "a" });
    const l = item({ kind: "setting", name: "model", value: "b", ...local });
    const r = row(effective([g, l], "/p"), "setting:model");
    expect(r.cells).toEqual({ global: { itemId: g.id, value: "a" }, "project-local": { itemId: l.id, value: "b" } });
    expect(r).toMatchObject({ mode: "override", winner: "project-local", result: "b", contributes: ["project-local"], flags: ["overridden"] });
  });
  it("the same value in two layers is not flagged", () => {
    expect(setting("model", "a", "a").flags).toEqual([]);
  });
  it("objects merge key by key and their lists are joined without duplicates", () => {
    const r = setting("permissions", { allow: ["A", "B"], defaultMode: "plan" }, { allow: ["B", "C"], defaultMode: "auto" }, shared);
    expect(r).toMatchObject({ mode: "merge", contributes: ["project-shared", "global"], flags: ["merged"] });
    expect(r.winner).toBeUndefined();
    expect(r.result).toEqual({ allow: ["A", "B", "C"], defaultMode: "auto" });
  });
  it("the closer layer wins a key both objects set, and other keys survive", () => {
    expect(setting("env", { X: "1", Y: "1" }, { Y: "2" }).result).toEqual({ X: "1", Y: "2" });
  });
  it("a list set in one layer is shown as is", () => {
    const r = row(effective([item({ kind: "setting", name: "l", value: ["A"] })], "/p"), "setting:l");
    expect(r.result).toEqual(["A"]);
    expect(r.flags).toEqual([]);
  });
  it("fallbackModel replaces the whole chain", () => {
    expect(setting("fallbackModel", ["a"], ["b"])).toMatchObject({ mode: "override", result: ["b"], flags: ["overridden"] });
  });
  it("values of different shapes do not merge", () => {
    expect(setting("statusLine", "x", { type: "command" })).toMatchObject({ mode: "override", result: { type: "command" } });
  });
  it("hooks from every layer apply", () => {
    const r = row(effective([item({ kind: "hook", name: "Stop", value: 1 }), item({ kind: "hook", name: "Stop", value: 2, ...shared })], "/p"), "hook:Stop");
    expect(r).toMatchObject({ mode: "all", contributes: ["project-shared", "global"], flags: ["merged"] });
    expect(r.winner).toBeUndefined();
    expect(r.result).toBeUndefined();
  });
  it("a memory file in one layer is shown as is", () => {
    const r = row(effective([item({ kind: "memory", name: "CLAUDE.md", value: "hi" })], "/p"), "memory:CLAUDE.md");
    expect(r).toMatchObject({ mode: "all", result: "hi", flags: [] });
  });
  it("Desktop is a separate app and never joins a Claude Code row", () => {
    const r = row(effective([item({ kind: "mcp", name: "fs", layer: "desktop", value: 1 }), item({ kind: "mcp", name: "fs", value: 2 })], "/p"), "mcp:fs");
    expect(r).toMatchObject({ winner: "global", result: 2, contributes: ["global"], flags: [] });
  });
  it("a Desktop-only key applies the Desktop value", () => {
    const r = row(effective([item({ kind: "mcp", name: "d", layer: "desktop", value: 1 })], "/p"), "mcp:d");
    expect(r).toMatchObject({ winner: "desktop", result: 1, contributes: ["desktop"], flags: [] });
  });
  it("a managed key has no computed value", () => {
    const r = row(effective([item({ kind: "setting", name: "m", value: 1 }), item({ kind: "setting", name: "m", value: 2, layer: "managed" })], "/p"), "setting:m");
    expect(r.winner).toBeUndefined();
    expect(r.result).toBeUndefined();
    expect(r.contributes).toEqual([]);
    expect(r.flags).toEqual([]);
  });
  it("hooks, memory and merged settings still apply next to a managed policy", () => {
    const rows = effective([
      item({ kind: "hook", name: "Stop", value: 1 }),
      item({ kind: "hook", name: "Stop", value: 2, layer: "managed" }),
      item({ kind: "setting", name: "permissions", value: { allow: ["A"] } }),
      item({ kind: "setting", name: "permissions", value: { deny: ["B"] }, layer: "managed" }),
    ], "/p");
    expect(row(rows, "hook:Stop")).toMatchObject({ managed: true, contributes: ["global"], result: 1 });
    expect(row(rows, "setting:permissions")).toMatchObject({ managed: true, contributes: ["global"], result: { allow: ["A"] } });
  });
  it("cached server-managed settings count as managed policy", () => {
    const r = row(effective([
      item({ kind: "setting", name: "model", value: "server", file: "/h/.claude/remote-settings.json" }),
      item({ kind: "setting", name: "model", value: "mine", ...local }),
    ], "/p"), "setting:model");
    expect(r).toMatchObject({ managed: true, contributes: [], flags: [] });
    expect(r.result).toBeUndefined();
    expect(r.cells.global).toBeUndefined();
  });
  it("ignores broken files, other projects, plugin items and non-matrix kinds", () => {
    const rows = effective([
      item({ kind: "setting", name: "settings.json", error: "invalid-json: x" }),
      item({ kind: "setting", name: "a", layer: "project-local", project: "/other" }),
      item({ kind: "skill", name: "s" }),
      item({ kind: "mcp", name: "p", layer: "plugin", fromPlugin: "x@y" }),
    ], "/p");
    expect(rows).toEqual([]);
  });
});

describe("cellState", () => {
  const cell = (name: string, ...its: Partial<Item>[]) =>
    row(effective(its.map((o) => item({ kind: "setting", name, ...o })), "/p"), `setting:${name}`);
  it("the winning cell applies and the one it overrides is beaten", () => {
    const r = cell("model", { value: "a" }, { value: "b", ...local });
    expect(cellState(r, "project-local")).toBe("applies");
    expect(cellState(r, "global")).toBe("beaten");
  });
  it("Desktop beside a Claude Code layer is neutral, alone it applies", () => {
    const both = cell("model", { value: "a" }, { value: "b", layer: "desktop" });
    expect(cellState(both, "desktop")).toBe("neutral");
    const alone = cell("model", { value: "b", layer: "desktop" });
    expect(cellState(alone, "desktop")).toBe("applies");
  });
  it("a managed policy on a single value beats every Claude Code cell; Desktop stays neutral", () => {
    const r = cell("model", { value: "m", layer: "managed" }, { value: "a" }, { value: "b", ...shared }, { value: "c", ...local }, { value: "d", layer: "desktop" });
    for (const col of ["global", "project-shared", "project-local"] as const) expect(cellState(r, col), col).toBe("beaten");
    expect(cellState(r, "desktop")).toBe("neutral");
  });
  it("every hook cell applies", () => {
    const r = row(
      effective([item({ kind: "hook", name: "Stop", value: 1 }), item({ kind: "hook", name: "Stop", value: 2, ...shared }), item({ kind: "hook", name: "Stop", value: 3, ...local })], "/p"),
      "hook:Stop",
    );
    expect(r.mode).toBe("all");
    for (const col of ["global", "project-shared", "project-local"] as const) expect(cellState(r, col), col).toBe("applies");
  });
  it("an absent cell is empty", () => {
    expect(cellState(cell("model", { value: "a" }), "project-local")).toBe("empty");
  });
});
