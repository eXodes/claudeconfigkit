import { describe, expect, it } from "vitest";
import { graph, highlight, related } from "../../src/lib/views/graph";
import { GAP, HEAD, PAD_L, PAD_R, ROW_H, layout } from "../../src/lib/views/layout";
import type { Item } from "../../src/lib/scan/model";

let n = 0;
const item = (o: Partial<Item> & Pick<Item, "kind" | "name">): Item => ({ id: `i${n++}`, layer: "global", file: "/f", value: null, readonly: false, ...o });
const items = [
  item({ kind: "setting", name: "model", value: "a" }),
  item({ kind: "setting", name: "model", layer: "project-local", project: "/p" }),
  item({ kind: "mcp", name: "fs", layer: "desktop" }),
  item({ kind: "mcp", name: "fs" }),
  item({ kind: "mcp", name: "only", layer: "project-shared", project: "/p" }),
  item({ kind: "setting", name: "x", layer: "project-shared", project: "/q" }),
  item({ kind: "hook", name: "Stop", layer: "plugin", fromPlugin: "pl@m" }),
];

describe("graph", () => {
  it("project filter excludes other projects", () => {
    const g = graph(items, { project: "/p" });
    expect(g.nodes.map((x) => x.id)).not.toContain("project:/q");
    expect(g.nodes.map((x) => x.id)).toContain("project:/p");
    expect(graph(items, {}).nodes.map((x) => x.id)).toContain("project:/q");
  });
  it("adds no project for skill states alone", () => {
    const state = item({ kind: "skill-state", name: "pdf", layer: "project-local", project: "/s" });
    expect(graph([...items, state], {}).nodes.map((x) => x.id)).not.toContain("project:/s");
  });
  it("builds nodes and edges", () => {
    const g = graph(items, { project: "/p" });
    expect(g.nodes.map((x) => x.id).sort()).toEqual(["layer:desktop", "layer:global", "mcp:fs", "mcp:only", "plugin:pl@m", "project:/p"]);
    const e = g.edges.map((x) => `${x.from}>${x.to}:${x.kind}`);
    expect(e).toContain("layer:global>plugin:pl@m:provides");
    expect(e).toContain("project:/p>mcp:only:provides");
    expect(e).toContain("layer:desktop>mcp:fs:provides");
    expect(e).toContain("project:/p>layer:global:overrides");
    expect(e.some((x) => x.endsWith(":duplicates"))).toBe(false);
  });
  it("warns on servers defined in several places", () => {
    const g = graph(items, { project: "/p" });
    expect(g.nodes.find((x) => x.id === "mcp:fs")?.warn).toBe("Defined in 2 places: Desktop, Global");
    expect(g.nodes.find((x) => x.id === "mcp:only")?.warn).toBeUndefined();
  });
  it("warns when a project overrides Global", () => {
    const g = graph(items, { project: "/p" });
    expect(g.nodes.find((x) => x.id === "project:/p")?.warn).toBe("Overrides Global: model");
  });
  it("does not warn for one owner defining a server twice", () => {
    const g = graph([item({ kind: "mcp", name: "fs" }), item({ kind: "mcp", name: "fs" })], {});
    expect(g.nodes.find((x) => x.id === "mcp:fs")?.warn).toBeUndefined();
  });
  it("a disabled plugin node is off", () => {
    const g = graph(items, {}, undefined, [{ id: "pl@m", source: "marketplace", enabled: false }]);
    expect(g.nodes.find((x) => x.id === "plugin:pl@m")).toMatchObject({ state: "off", reason: "Disabled" });
    expect(g.edges).toContainEqual({ from: "layer:global", to: "plugin:pl@m", kind: "disabled" });
    expect(g.edges.some((e) => e.to === "plugin:pl@m" && e.kind === "provides")).toBe(false);
  });
  it("a project-only plugin hangs from its project, not Global", () => {
    const list = [{ id: "pl@m", source: "marketplace" as const, enabled: true, projects: ["/r"], enabledIn: ["/r"] }];
    const g = graph(items, {}, undefined, list);
    expect(g.edges.filter((e) => e.to === "plugin:pl@m")).toEqual([{ from: "project:/r", to: "plugin:pl@m", kind: "provides" }]);
    expect(g.nodes.find((x) => x.id === "project:/r")?.label).toBe("r");
    expect(graph(items, { project: "/p" }, undefined, list).nodes.map((x) => x.id)).not.toContain("plugin:pl@m");
  });
  it("a disabled plugin's servers are not live providers", () => {
    const from = { layer: "plugin" as const, fromPlugin: "pl@m" };
    const list = [{ id: "pl@m", source: "marketplace" as const, enabled: false }];
    const g = graph([item({ kind: "mcp", name: "fs" }), item({ kind: "mcp", name: "fs", ...from }), item({ kind: "mcp", name: "solo", ...from })], {}, undefined, list);
    expect(g.edges).toContainEqual({ from: "plugin:pl@m", to: "mcp:fs", kind: "disabled" });
    expect(g.nodes.find((x) => x.id === "mcp:fs")).toEqual({ id: "mcp:fs", label: "fs", group: "mcp" });
    expect(g.nodes.find((x) => x.id === "mcp:solo")).toMatchObject({ state: "off", reason: "Plugin disabled" });
  });
  it("a multi-project plugin is provided only by the projects that have it on", () => {
    const list = [{ id: "pl@m", source: "marketplace" as const, enabled: true, projects: ["/r", "/s"], enabledIn: ["/r"] }];
    const g = graph(items, {}, undefined, list);
    expect(g.edges.filter((e) => e.to === "plugin:pl@m").map((e) => `${e.from}:${e.kind}`)).toEqual(["project:/r:provides", "project:/s:disabled"]);
    expect(g.nodes.find((x) => x.id === "plugin:pl@m")?.state).toBeUndefined();
    expect(graph(items, { project: "/s" }, undefined, list).nodes.find((x) => x.id === "plugin:pl@m")?.state).toBe("off");
  });
  it("a disabled plugin is not a conflict", () => {
    const g = graph([item({ kind: "mcp", name: "solo", layer: "plugin", fromPlugin: "pl@m" })], {}, undefined, [{ id: "pl@m", source: "marketplace", enabled: false }]);
    expect(highlight(g, { query: "", conflicts: true })!.size).toBe(0);
  });
  it("related walks ancestors and descendants", () => {
    const g = graph(items, { project: "/p" });
    const pl = related(g, ["plugin:pl@m"]);
    expect(pl.has("layer:global")).toBe(true);
    expect(pl.has("plugin:pl@m")).toBe(true);
    const fs = related(g, ["mcp:fs"]);
    expect(fs.has("layer:desktop")).toBe(true);
    expect(fs.has("layer:global")).toBe(true);
    expect(fs.has("project:/p")).toBe(false);
  });
  it("related follows inherits and disabled edges but not overrides", () => {
    const g = {
      nodes: ["a", "b", "c", "d"].map((id) => ({ id, label: id, group: "mcp" as const })),
      edges: [
        { from: "a", to: "b", kind: "inherits" as const },
        { from: "b", to: "c", kind: "disabled" as const },
        { from: "c", to: "d", kind: "overrides" as const },
      ],
    };
    expect([...related(g, ["b"])].sort()).toEqual(["a", "b", "c"]);
    expect([...related(g, ["c"])].sort()).toEqual(["a", "b", "c"]);
  });
  it("conflicts highlight includes off nodes", () => {
    const g = { nodes: [{ id: "x", label: "x", group: "mcp" as const, state: "off" as const }, { id: "y", label: "y", group: "mcp" as const }], edges: [] };
    expect([...highlight(g, { query: "", conflicts: true })!]).toEqual(["x"]);
  });
  it("highlight combines focus, query and conflicts", () => {
    const g = graph(items, { project: "/p" });
    expect(highlight(g, { query: "", conflicts: false })).toBeNull();
    const q = highlight(g, { query: "FS", conflicts: false })!;
    expect(q.has("mcp:fs") && q.has("layer:desktop") && q.has("layer:global")).toBe(true);
    expect(q.has("mcp:only")).toBe(false);
    const c = highlight(g, { query: "", conflicts: true })!;
    expect(c.has("mcp:fs") && c.has("project:/p")).toBe(true);
    expect(c.has("mcp:only")).toBe(true);
    expect(highlight(g, { focus: "nope", query: "", conflicts: false })).toBeNull();
    const f = highlight(g, { focus: "plugin:pl@m", query: "fs", conflicts: true })!;
    expect(f).toEqual(related(g, ["plugin:pl@m"]));
    expect(highlight(g, { focus: "nope", query: "fs", conflicts: false })).toEqual(highlight(g, { query: "fs", conflicts: false }));
    expect(highlight(g, { query: "fs", conflicts: true })).toEqual(related(g, ["mcp:fs"]));
    expect(highlight(g, { query: "only", conflicts: true })!.size).toBe(0);
  });
});

describe("layout", () => {
  const g = graph(items, {});
  const col = (c: number, colW: number) => PAD_L + c * (colW + GAP);
  it("puts groups in three columns", () => {
    const { pos, colW } = layout(g, 800);
    expect(pos["layer:desktop"].x).toBe(col(0, colW));
    expect(pos["plugin:pl@m"].x).toBe(col(1, colW));
    expect(pos["mcp:fs"].x).toBe(col(2, colW));
    expect(colW).toBe((800 - PAD_L - PAD_R - 2 * GAP) / 3);
  });
  it("orders column 0 as layers then projects", () => {
    const { pos } = layout(g, 800);
    const ys = ["layer:desktop", "layer:global", "project:/p", "project:/q"].map((id) => pos[id].y);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    expect(ys[0]).toBe(HEAD + ROW_H / 2);
  });
  it("orders children by the average row of their parents", () => {
    const cg = {
      nodes: [
        { id: "layer:desktop", label: "Desktop", group: "layer" as const },
        { id: "layer:global", label: "Global", group: "layer" as const },
        { id: "mcp:a", label: "a", group: "mcp" as const },
        { id: "mcp:b", label: "b", group: "mcp" as const },
      ],
      edges: [
        { from: "layer:global", to: "mcp:a", kind: "provides" as const },
        { from: "layer:desktop", to: "mcp:b", kind: "provides" as const },
      ],
    };
    const { pos } = layout(cg, 800);
    expect(pos["mcp:b"].y).toBeLessThan(pos["mcp:a"].y);
  });
  it("orders children by inherits parents too", () => {
    const ig = {
      nodes: [
        { id: "layer:global", label: "Global", group: "layer" as const },
        { id: "project:/p", label: "p", group: "project" as const },
        { id: "mcp:a", label: "a", group: "mcp" as const },
        { id: "mcp:b", label: "b", group: "mcp" as const },
      ],
      edges: [
        { from: "layer:global", to: "mcp:a", kind: "inherits" as const },
        { from: "project:/p", to: "mcp:b", kind: "provides" as const },
      ],
    };
    expect(layout(ig, 800).pos["mcp:a"].y).toBeLessThan(layout(ig, 800).pos["mcp:b"].y);
    const flipped = { ...ig, edges: [{ ...ig.edges[0], to: "mcp:b" }, { ...ig.edges[1], to: "mcp:a" }] };
    expect(layout(flipped, 800).pos["mcp:b"].y).toBeLessThan(layout(flipped, 800).pos["mcp:a"].y);
  });
  it("sorts parentless nodes last", () => {
    const pg = {
      nodes: [
        { id: "layer:global", label: "Global", group: "layer" as const },
        { id: "mcp:a", label: "a", group: "mcp" as const },
        { id: "mcp:orphan", label: "orphan", group: "mcp" as const },
        { id: "mcp:z", label: "z", group: "mcp" as const },
      ],
      edges: [
        { from: "layer:global", to: "mcp:a", kind: "provides" as const },
        { from: "layer:global", to: "mcp:z", kind: "provides" as const },
      ],
    };
    const { pos } = layout(pg, 800);
    expect(pos["mcp:orphan"].y).toBeGreaterThan(pos["mcp:z"].y);
  });
  it("grows past the input width when columns would clip", () => {
    const n = layout(g, 320);
    expect(n.width).toBeGreaterThanOrEqual(col(2, n.colW) + n.colW + PAD_R);
    expect(layout(g, 800).width).toBe(800);
  });
  it("is deterministic and sizes the height", () => {
    const a = layout(g, 800);
    expect(layout(graph(items, {}), 800)).toEqual(a);
    expect(a.height).toBe(HEAD + ROW_H * 4);
    expect(layout({ nodes: [], edges: [] }, 800)).toEqual({ pos: {}, colW: (800 - PAD_L - PAD_R - 2 * GAP) / 3, width: 800, height: HEAD });
  });
});
