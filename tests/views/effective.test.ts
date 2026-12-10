import { describe, expect, it } from "vitest";
import { cellState, effective, mergeable, ownedLines, type OwnedLine } from "../../src/lib/views/effective";
import type { Item } from "../../src/lib/scan/model";

let n = 0;
const item = (o: Partial<Item> & Pick<Item, "kind" | "name">): Item => ({ id: `i${n++}`, layer: "global", file: "/f", value: null, readonly: false, ...o });
const row = (rows: ReturnType<typeof effective>, key: string) => rows.find((r) => r.key === key)!;
const local = { layer: "project-local", project: "/p" } as const;
const shared = { layer: "project-shared", project: "/p" } as const;
const setting = (name: string, global: unknown, other: unknown, at: typeof local | typeof shared = local) =>
  row(effective([item({ kind: "setting", name, value: global }), item({ kind: "setting", name, value: other, ...at })], "/p"), `setting:${name}`);

describe("effective", () => {
  it("a whole-value setting overrides even when both values are arrays", () => {
    expect(setting("fallbackModel", ["a"], ["b"]).mode).toBe("override");
  });
  it("only all-array or all-object values are mergeable", () => {
    expect(mergeable([[1], [2]])).toBe(true);
    expect(mergeable([{ a: 1 }, { b: 2 }])).toBe(true);
    expect(mergeable([[1], { a: 1 }])).toBe(false);
    expect(mergeable(["a", "b"])).toBe(false);
  });
  it("the closest layer overrides a single value", () => {
    const g = item({ kind: "setting", name: "model", value: "a" });
    const l = item({ kind: "setting", name: "model", value: "b", ...local });
    const r = row(effective([g, l], "/p"), "setting:model");
    expect(r.cells).toEqual({ global: { itemId: g.id, value: "a" }, "project-local": { itemId: l.id, value: "b" } });
    expect(r).toMatchObject({ mode: "override", winner: "project-local", result: "b", contributes: ["project-local"], flags: ["overridden"] });
  });
  it("a key where the strictest value wins has no winner, and every layer counts", () => {
    const r = setting("maxEffortLevel", "high", "low");
    expect(r).toMatchObject({ mode: "all", contributes: ["project-local", "global"] });
    expect(r.winner).toBeUndefined();
    expect(r.flags).not.toContain("overridden");
    const managed = row(effective([item({ kind: "setting", name: "maxEffortLevel", value: "high" }), item({ kind: "setting", name: "maxEffortLevel", value: "low", layer: "managed" })], "/p"), "setting:maxEffortLevel");
    expect(managed).toMatchObject({ managed: true, contributes: ["global"] });
    expect(managed.winner).toBeUndefined();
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

describe("ownedLines", () => {
  const rowOf = (key: string, ...its: Item[]) => row(effective(its, "/p"), key);
  const text = (lines: OwnedLine[]) => lines.filter((l) => !l.lost).map((l) => l.text).join("\n");
  const perms = () =>
    rowOf(
      "setting:permissions",
      item({ kind: "setting", name: "permissions", value: { allow: ["npm", "notes"], deny: ["rm"], defaultMode: "default" } }),
      item({ kind: "setting", name: "permissions", value: { allow: ["diff"], deny: [".env"] }, ...shared }),
      item({ kind: "setting", name: "permissions", value: { allow: ["audit"], defaultMode: "acceptEdits" }, ...local }),
    );
  const twin = () => setting("permissions", { allow: ["A", "B"] }, { allow: ["B", "C"] }, shared);
  const lowerOnly = () => setting("env", { X: "1", Y: "1" }, { Y: "2" });
  const nested = () =>
    rowOf(
      "setting:hooks",
      item({ kind: "setting", name: "hooks", value: { Stop: [{ type: "command", command: "a" }, { type: "command", command: "b" }] } }),
      item({ kind: "setting", name: "hooks", value: { Stop: [{ command: "a", type: "command" }, { type: "command", command: "c" }] }, ...local }),
    );
  const shapes = () => rowOf(
    "setting:env",
    item({ kind: "setting", name: "env", value: { X: { a: 1 }, Y: [] } }),
    item({ kind: "setting", name: "env", value: { X: "s", Y: [], Z: {} }, ...local }),
  );

  it("an override shows the beaten value struck above the winner", () => {
    expect(ownedLines(setting("model", "a", "b"))).toEqual([
      { text: "a", layer: "global", lost: true },
      { text: "b", layer: "project-local" },
    ]);
  });
  it("the same value in two layers loses nothing", () => {
    expect(ownedLines(setting("model", "a", "a"))).toEqual([{ text: "a", layer: "project-local" }]);
  });
  it("a merged object owns each element by the layer that set it and strikes a beaten key", () => {
    expect(ownedLines(perms())).toEqual([
      { text: "{" },
      { text: '  "allow": [' },
      { text: '    "npm",', layer: "global" },
      { text: '    "notes",', layer: "global" },
      { text: '    "diff",', layer: "project-shared" },
      { text: '    "audit"', layer: "project-local" },
      { text: "  ]," },
      { text: '  "deny": [' },
      { text: '    "rm",', layer: "global" },
      { text: '    ".env"', layer: "project-shared" },
      { text: "  ]," },
      { text: '  "defaultMode": "default"', layer: "global", lost: true },
      { text: '  "defaultMode": "acceptEdits"', layer: "project-local" },
      { text: "}" },
    ]);
  });
  it("an element two layers share is one line owned by the higher layer", () => {
    expect(ownedLines(twin())).toEqual([
      { text: "{" },
      { text: '  "allow": [' },
      { text: '    "A",', layer: "global" },
      { text: '    "B",', layer: "project-shared" },
      { text: '    "C"', layer: "project-shared" },
      { text: "  ]" },
      { text: "}" },
    ]);
  });
  it("a key only a lower layer sets keeps that layer as owner", () => {
    expect(ownedLines(lowerOnly())).toEqual([
      { text: "{" },
      { text: '  "X": "1",', layer: "global" },
      { text: '  "Y": "1"', layer: "global", lost: true },
      { text: '  "Y": "2"', layer: "project-local" },
      { text: "}" },
    ]);
  });
  it("equal objects in an array collapse and distinct ones keep their owner down every nested line", () => {
    const lines = ownedLines(nested());
    expect(lines.filter((l) => l.layer === "project-local").map((l) => l.text)).toEqual([
      "    {", '      "command": "a",', '      "type": "command"', "    },",
      "    {", '      "type": "command",', '      "command": "c"', "    }",
    ]);
    expect(lines.filter((l) => l.layer === "global").map((l) => l.text)).toEqual(["    {", '      "type": "command",', '      "command": "b"', "    },"]);
    expect(lines.some((l) => l.lost)).toBe(false);
  });
  it("a middle layer beaten by the top sits between in its own colour", () => {
    const r = rowOf(
      "setting:env",
      item({ kind: "setting", name: "env", value: { X: "1" } }),
      item({ kind: "setting", name: "env", value: { X: "2" }, ...shared }),
      item({ kind: "setting", name: "env", value: { X: "3" }, ...local }),
    );
    expect(ownedLines(r)).toEqual([
      { text: "{" },
      { text: '  "X": "1"', layer: "global", lost: true },
      { text: '  "X": "2"', layer: "project-shared", lost: true },
      { text: '  "X": "3"', layer: "project-local" },
      { text: "}" },
    ]);
  });
  it("every beaten layer is struck in order, even when two of them agree", () => {
    const r = rowOf(
      "setting:model",
      item({ kind: "setting", name: "model", value: "a" }),
      item({ kind: "setting", name: "model", value: "a", ...shared }),
      item({ kind: "setting", name: "model", value: "b", ...local }),
    );
    expect(ownedLines(r)).toEqual([
      { text: "a", layer: "global", lost: true },
      { text: "a", layer: "project-shared", lost: true },
      { text: "b", layer: "project-local" },
    ]);
  });
  it("a lower value equal to the winner is not repeated, whatever sits between", () => {
    const r = rowOf(
      "setting:model",
      item({ kind: "setting", name: "model", value: "a" }),
      item({ kind: "setting", name: "model", value: "b", ...shared }),
      item({ kind: "setting", name: "model", value: "a", ...local }),
    );
    expect(ownedLines(r)).toEqual([
      { text: "b", layer: "project-shared", lost: true },
      { text: "a", layer: "project-local" },
    ]);
  });
  it("the same rules hold for a key inside a merged object", () => {
    const env = (...xs: string[]) =>
      ownedLines(rowOf("setting:env", ...xs.map((X, i) => item({ kind: "setting", name: "env", value: { X }, ...[{}, shared, local][i] }))));
    expect(env("a", "a", "b")).toEqual([
      { text: "{" },
      { text: '  "X": "a"', layer: "global", lost: true },
      { text: '  "X": "a"', layer: "project-shared", lost: true },
      { text: '  "X": "b"', layer: "project-local" },
      { text: "}" },
    ]);
    expect(env("a", "b", "a")).toEqual([
      { text: "{" },
      { text: '  "X": "b"', layer: "project-shared", lost: true },
      { text: '  "X": "a"', layer: "project-local" },
      { text: "}" },
    ]);
  });
  it("a beaten nested object is struck whole and empty containers stay plain", () => {
    expect(ownedLines(shapes())).toEqual([
      { text: "{" },
      { text: '  "X": {', layer: "global", lost: true },
      { text: '    "a": 1', layer: "global", lost: true },
      { text: "  },", layer: "global", lost: true },
      { text: '  "X": "s",', layer: "project-local" },
      { text: '  "Y": [],' },
      { text: '  "Z": {}', layer: "project-local" },
      { text: "}" },
    ]);
  });
  it("every layer of an all-mode row stacks lowest first, none lost", () => {
    const r = rowOf("hook:Stop", item({ kind: "hook", name: "Stop", value: { a: 1 } }), item({ kind: "hook", name: "Stop", value: "two", ...local }));
    expect(ownedLines(r)).toEqual([
      { text: "{", layer: "global" },
      { text: '  "a": 1', layer: "global" },
      { text: "}", layer: "global" },
      { text: "two", layer: "project-local" },
    ]);
  });
  it("a Desktop value beside a managed policy stays owned by Desktop", () => {
    const r = rowOf("mcp:d", item({ kind: "mcp", name: "d", layer: "desktop", value: 1 }), item({ kind: "mcp", name: "d", layer: "managed", value: 2 }));
    expect(ownedLines(r)).toEqual([{ text: "1", layer: "desktop" }]);
  });
  it("the braces of a beaten merged container carry the layer that first set it", () => {
    const r = rowOf(
      "setting:env",
      item({ kind: "setting", name: "env", value: { x: [] } }),
      item({ kind: "setting", name: "env", value: { x: [{ y: null }, 1] }, ...shared }),
      item({ kind: "setting", name: "env", value: { x: "b" }, ...local }),
    );
    expect(ownedLines(r)).toEqual([
      { text: "{" },
      { text: '  "x": [', layer: "global", lost: true },
      { text: "    {", layer: "project-shared", lost: true },
      { text: '      "y": null', layer: "project-shared", lost: true },
      { text: "    },", layer: "project-shared", lost: true },
      { text: "    1", layer: "project-shared", lost: true },
      { text: "  ]", layer: "global", lost: true },
      { text: '  "x": "b"', layer: "project-local" },
      { text: "}" },
    ]);
  });
  it("a Desktop-only key is owned by Desktop, and Desktop never shows beside Claude Code", () => {
    expect(ownedLines(rowOf("mcp:d", item({ kind: "mcp", name: "d", layer: "desktop", value: 1 })))).toEqual([{ text: "1", layer: "desktop" }]);
    const both = rowOf("mcp:fs", item({ kind: "mcp", name: "fs", layer: "desktop", value: 1 }), item({ kind: "mcp", name: "fs", value: 2 }));
    expect(ownedLines(both)).toEqual([{ text: "2", layer: "global" }]);
  });
  it("a managed override strikes every layer", () => {
    const r = rowOf(
      "setting:model",
      item({ kind: "setting", name: "model", value: "m", layer: "managed" }),
      item({ kind: "setting", name: "model", value: "a" }),
      item({ kind: "setting", name: "model", value: "b", ...local }),
    );
    expect(ownedLines(r)).toEqual([
      { text: "a", layer: "global", lost: true },
      { text: "b", layer: "project-local", lost: true },
    ]);
  });
  it("false, 0, null and an empty string are each one line", () => {
    for (const [v, t] of [[false, "false"], [0, "0"], [null, "null"], ["", '""']] as const)
      expect(ownedLines(rowOf("setting:v", item({ kind: "setting", name: "v", value: v }))), t).toEqual([{ text: t, layer: "global" }]);
  });
  it("the lines that are not lost parse back to the merged result", () => {
    const mismatch = rowOf(
      "setting:env",
      item({ kind: "setting", name: "env", value: { a: { x: 1 } } }),
      item({ kind: "setting", name: "env", value: { a: 5 }, ...shared }),
      item({ kind: "setting", name: "env", value: { a: { y: 2 } }, ...local }),
    );
    for (const r of [perms(), twin(), lowerOnly(), nested(), shapes(), mismatch]) {
      expect(r.mode).toBe("merge");
      expect(JSON.parse(text(ownedLines(r)))).toEqual(r.result);
    }
  });
});
