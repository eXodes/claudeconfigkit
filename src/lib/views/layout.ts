import type { Edge, Node } from "./graph";

export const ROW_H = 28;
export const HEAD = 28;
export const PAD_L = 24;
export const GAP = 56;
export const PAD_R = 8;

const COL: Record<Node["group"], number> = { layer: 0, project: 0, plugin: 1, mcp: 2 };
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function layout(g: { nodes: Node[]; edges: Edge[] }, width: number) {
  const colW = Math.max(80, (width - PAD_L - PAD_R - 2 * GAP) / 3);
  const cols: Node[][] = [[], [], []];
  for (const n of g.nodes) cols[COL[n.group]].push(n);

  cols[0].sort((a, b) => (a.group === b.group ? (a.group === "layer" ? 0 : cmp(a.label, b.label)) : a.group === "layer" ? -1 : 1) || cmp(a.id, b.id));

  const row = new Map<string, number>();
  const parents = new Map<string, string[]>();
  for (const e of g.edges) if (e.kind !== "overrides") (parents.get(e.to) ?? parents.set(e.to, []).get(e.to)!).push(e.from);
  cols[0].forEach((n, i) => row.set(n.id, i));
  for (const c of [1, 2]) {
    const key = (n: Node) => {
      const rows = (parents.get(n.id) ?? []).flatMap((p) => (row.has(p) ? [row.get(p)!] : []));
      return rows.length ? rows.reduce((a, b) => a + b) / rows.length : Infinity;
    };
    const k = new Map(cols[c].map((n) => [n.id, key(n)]));
    cols[c].sort((a, b) => k.get(a.id)! - k.get(b.id)! || cmp(a.id, b.id));
    cols[c].forEach((n, i) => row.set(n.id, i));
  }

  const pos: Record<string, { x: number; y: number }> = {};
  cols.forEach((nodes, c) =>
    nodes.forEach((n, i) => (pos[n.id] = { x: PAD_L + c * (colW + GAP), y: HEAD + i * ROW_H + ROW_H / 2 })),
  );
  return { pos, colW, width: PAD_L + 3 * colW + 2 * GAP + PAD_R, height: HEAD + ROW_H * Math.max(0, ...cols.map((c) => c.length)) };
}
