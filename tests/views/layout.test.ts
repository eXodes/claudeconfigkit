import { describe, expect, it } from "vitest";
import type { Column, Edge, Node } from "../../src/lib/views/graph";
import { HEAD, layout } from "../../src/lib/views/layout";

const node = (id: string, group: Node["group"], extra: Partial<Node> = {}): Node => ({ id, label: id, group, beaten: 0, ...extra });
const edge = (from: string, to: string): Edge => ({ from, to, kind: "applies" });

const COLUMNS: Column[] = ["agents", "skills", "mcp", "hooks", "plugins"];
const full = () => ({
  nodes: [node("src:a", "source"), ...COLUMNS.map((c) => node(`entry:${c}`, c))],
  edges: COLUMNS.map((c) => edge("src:a", `entry:${c}`)),
});

describe("layout", () => {
  it("fits a source column and five kind columns in 1080px", () => {
    const l = layout(full(), 1080);
    expect(l.columns.map((c) => c.label)).toEqual(["Sources", "Plugins", "Hooks", "MCP servers", "Skills and commands", "Agents"]);
    expect(l.width).toBeLessThanOrEqual(1080 + 0.001);
    expect(l.colW).toBeGreaterThanOrEqual(100);
  });

  it("puts off nodes below the on ones in their column, whatever their source row", () => {
    const g = {
      nodes: [node("src:a", "source", { rank: 0 }), node("src:b", "source", { rank: 1 }), node("entry:skills:x", "skills", { state: "off" }), node("entry:skills:y", "skills"), node("entry:skills:z", "skills", { state: "off" })],
      edges: [edge("src:a", "entry:skills:x"), edge("src:b", "entry:skills:y"), edge("src:a", "entry:skills:z")],
    };
    const l = layout(g, 1080);
    const order = ["entry:skills:y", "entry:skills:x", "entry:skills:z"];
    expect(order.map((id) => l.pos[id].y)).toEqual([...order.map((id) => l.pos[id].y)].sort((a, b) => a - b));
  });

  it("drops a column with no nodes", () => {
    const g = full();
    g.nodes = g.nodes.filter((n) => n.group !== "plugins");
    g.edges = g.edges.filter((e) => e.to !== "entry:plugins");
    expect(layout(g, 1080).columns.map((c) => c.label)).not.toContain("Plugins");
  });

  it("never narrows a column below 100px", () => {
    const l = layout(full(), 300);
    expect(l.colW).toBe(100);
    expect(l.width).toBeGreaterThan(300);
  });

  it("orders sources by rank, then label, with unranked last", () => {
    const g = {
      nodes: [
        node("src:desktop", "source", { label: "Desktop" }),
        node("src:global", "source", { label: "Global", rank: 3 }),
        node("src:managed", "source", { label: "Managed", rank: 0 }),
        node("src:plugin-b", "source", { label: "B", rank: 4 }),
        node("src:plugin-a", "source", { label: "A", rank: 4 }),
      ],
      edges: [],
    };
    const { pos } = layout(g, 1080);
    const order = Object.keys(pos).sort((a, b) => pos[a].y - pos[b].y);
    expect(order).toEqual(["src:managed", "src:global", "src:plugin-a", "src:plugin-b", "src:desktop"]);
  });

  it("orders entries by the mean row of their sources", () => {
    const g = {
      nodes: [
        node("src:1", "source", { rank: 0 }),
        node("src:2", "source", { rank: 1 }),
        node("src:3", "source", { rank: 2 }),
        node("entry:late", "skills"),
        node("entry:early", "skills"),
      ],
      edges: [edge("src:3", "entry:late"), edge("src:1", "entry:early")],
    };
    const { pos } = layout(g, 1080);
    expect(pos["entry:early"].y).toBeLessThan(pos["entry:late"].y);
  });

  it("puts what an opened plugin provides near the plugin's row, not at the bottom of the column", () => {
    const srcs = [0, 1, 2, 3, 4, 5].map((i) => node(`src:${i}`, "source", { rank: i }));
    const skills = srcs.map((s) => node(`entry:skills:${s.id}`, "skills"));
    const g = {
      nodes: [...srcs, ...skills, node("entry:plugins:p", "plugins"), node("entry:skills:p:a", "skills"), node("entry:skills:p:b", "skills")],
      edges: [
        ...skills.map((n, i) => edge(`src:${i}`, n.id)),
        edge("src:0", "entry:plugins:p"),
        { from: "entry:plugins:p", to: "entry:skills:p:a", kind: "provides" as const },
        { from: "entry:plugins:p", to: "entry:skills:p:b", kind: "provides" as const },
      ],
    };
    const { pos } = layout(g, 1080);
    for (const m of ["entry:skills:p:a", "entry:skills:p:b"]) expect(pos[m].y, m).toBeLessThan(pos["entry:skills:src:3"].y);
  });

  it("gives no two nodes in a column the same y", () => {
    const g = full();
    g.nodes.push(node("entry:b", "hooks"), node("entry:c", "hooks"), node("src:b", "source"));
    const { pos } = layout(g, 1080);
    const byX = new Map<number, number[]>();
    for (const p of Object.values(pos)) byX.set(p.x, [...(byX.get(p.x) ?? []), p.y]);
    for (const ys of byX.values()) expect(new Set(ys).size).toBe(ys.length);
  });

  it("handles an empty graph", () => {
    const l = layout({ nodes: [], edges: [] }, 1080);
    expect(l.height).toBeGreaterThanOrEqual(HEAD);
    expect(l.columns.map((c) => c.label)).toEqual(["Sources"]);
  });
});
