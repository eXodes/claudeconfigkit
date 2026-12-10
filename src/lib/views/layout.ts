import type { Column, Edge, Node } from "./graph";

export const ROW_H = 28;
export const HEAD = 28;
export const PAD_L = 24;
export const GAP = 32;
export const PAD_R = 8;

export const KINDS: [Column, string][] = [
  ["plugins", "Plugins"],
  ["hooks", "Hooks"],
  ["mcp", "MCP servers"],
  ["skills", "Skills and commands"],
  ["agents", "Agents"],
];
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function layout(g: { nodes: Node[]; edges: Edge[] }, width: number) {
  const sources = g.nodes
    .filter((n) => n.group === "source")
    .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || cmp(a.label, b.label) || cmp(a.id, b.id));
  const cols: { label: string; nodes: Node[] }[] = [{ label: "Sources", nodes: sources }];
  for (const [group, label] of KINDS) {
    const nodes = g.nodes.filter((n) => n.group === group);
    if (nodes.length) cols.push({ label, nodes });
  }

  const row = new Map(sources.map((n, i) => [n.id, i]));
  const parents = new Map<string, string[]>();
  for (const e of g.edges) (parents.get(e.to) ?? parents.set(e.to, []).get(e.to)!).push(e.from);
  const isSource = new Set(sources.map((n) => n.id));
  // a node with no source parent, such as what a plugin provides, follows the rows of its other parents
  // what a plugin provides sorts by the plugin alone, so a member sits where its folded row sat and opening moves no other row
  const provider = new Map<string, string[]>();
  for (const e of g.edges) if (e.kind === "provides") (provider.get(e.to) ?? provider.set(e.to, []).get(e.to)!).push(e.from);
  const mean = (n: Node) => {
    const by = n.plugin && n.group !== "plugins" ? provider.get(n.id) : undefined;
    const known = (by ?? parents.get(n.id) ?? []).filter((p) => row.has(p));
    const from = known.some((p) => isSource.has(p)) ? known.filter((p) => isSource.has(p)) : known;
    return from.length ? from.reduce((a, p) => a + row.get(p)!, 0) / from.length : Infinity;
  };
  for (const c of cols.slice(1)) {
    const k = new Map(c.nodes.map((n) => [n.id, mean(n)]));
    // what is off sinks to the bottom of its column
    const off = (n: Node) => (n.state === "off" ? 1 : 0);
    // ties go by plugin first, so a member keeps its folded row's place among what it ties with
    const owner = (n: Node) => (n.plugin && n.group !== "plugins" ? n.plugin.split("@")[0] : n.label);
    c.nodes.sort((a, b) => off(a) - off(b) || k.get(a.id)! - k.get(b.id)! || cmp(owner(a), owner(b)) || cmp(a.label, b.label) || cmp(a.id, b.id));
    c.nodes.forEach((n, i) => row.set(n.id, i));
  }

  const colW = Math.max(100, (width - PAD_L - PAD_R - (cols.length - 1) * GAP) / cols.length);
  const x = (c: number) => PAD_L + c * (colW + GAP);
  const pos: Record<string, { x: number; y: number }> = {};
  cols.forEach((c, ci) => c.nodes.forEach((n, i) => (pos[n.id] = { x: x(ci), y: HEAD + i * ROW_H + ROW_H / 2 })));

  return {
    pos,
    colW,
    columns: cols.map((c, i) => ({ label: c.label, x: x(i) })),
    width: PAD_L + cols.length * colW + (cols.length - 1) * GAP + PAD_R,
    height: HEAD + ROW_H * Math.max(...cols.map((c) => c.nodes.length)),
  };
}
