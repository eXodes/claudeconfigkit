import type { Item } from "../scan/model";
import type { Plugin } from "../scan/plugins";
import { RULES, rank, type RelKind } from "../relationships";
import { layerMark, type LayerKey } from "./layer";
import { placeOf, relations } from "./relations";

export type Column = "memory" | "settings" | "mcp" | "plugins" | "skills" | "agents";
export type Node = {
  id: string; label: string; group: "source" | Column;
  layer?: LayerKey; project?: string; rank?: number; winner?: LayerKey; beaten: number;
  state?: "on" | "off"; reason?: string; note?: string; detail?: string;
};
export type Edge = { from: string; to: string; kind: "applies" | "beaten" | "merges" | "loads" };
type G = { nodes: Node[]; edges: Edge[] };

export const columnOf = (k: RelKind): Column => (k === "hooks" ? "settings" : k === "commands" ? "skills" : k);

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const isProject = (l: LayerKey) => l === "project-shared" || l === "project-local";

export function graph(items: Item[], plugins: Plugin[], opts: { project?: string; showOff: boolean; name: (p: string) => string }): G {
  const nodes = new Map<string, Node>();
  const edges = new Map<string, Edge>();
  const source = (layer: LayerKey, project?: string) => {
    const id = project ? `src:${layer}:${project}` : `src:${layer}`;
    // rank orders sources for display; the MCP order lists every layer that can rank
    const r = rank("mcp", layer);
    if (!nodes.has(id)) nodes.set(id, {
      id, label: layerMark(layer).label, group: "source", layer, beaten: 0,
      ...(r >= 0 ? { rank: r } : {}), ...(project ? { project, detail: opts.name(project) } : {}),
    });
    return id;
  };
  const edge = (from: string, to: string, kind: Edge["kind"]) => edges.set(`${from}>${to}:${kind}`, { from, to, kind });

  for (const e of relations(items, plugins, opts.project)) {
    if (e.off && !opts.showOff) continue;
    const id = `entry:${e.id}`;
    nodes.set(id, {
      id, label: e.name, group: columnOf(e.kind), beaten: e.beaten.length,
      ...(e.winner ? { winner: e.winner } : {}),
      ...(e.off ? { state: "off" as const, reason: e.off.reason } : {}),
      ...(e.note ? { note: e.note } : {}),
    });
    for (const layer of e.sources) {
      // with a winner, a source that neither applies nor is beaten is off and draws nothing
      const kind: Edge["kind"] | undefined = e.winner
        ? layer === e.winner ? "applies" : e.beaten.includes(layer) ? "beaten" : undefined
        : e.mode === "merge" ? "merges" : "loads";
      if (!kind) continue;
      const from = isProject(layer) ? e.projectSources.filter((s) => s.layer === layer).map((s) => source(layer, s.project)) : [source(layer)];
      for (const f of from) edge(f, id, kind);
    }
  }

  // Claude Desktop runs its own servers: it loads them and never takes part in which source applies
  for (const i of items) {
    if (i.error || i.layer !== "desktop" || i.kind !== "mcp") continue;
    const id = `entry:mcp:${placeOf(i)!.key}`;
    if (!nodes.has(id)) nodes.set(id, { id, label: i.name, group: "mcp", beaten: 0 });
    edge(source("desktop"), id, "loads");
  }

  return {
    nodes: [...nodes.values()].sort((a, b) => cmp(a.id, b.id)),
    edges: [...edges.values()].sort((a, b) => cmp(`${a.from}>${a.to}:${a.kind}`, `${b.from}>${b.to}:${b.kind}`)),
  };
}

export function only(g: G, col?: Column): G {
  if (!col) return g;
  const keep = new Set(g.nodes.filter((n) => n.group === col).map((n) => n.id));
  const edges = g.edges.filter((e) => keep.has(e.to));
  for (const e of edges) keep.add(e.from);
  return { nodes: g.nodes.filter((n) => keep.has(n.id)), edges };
}

const order = (k: RelKind) => RULES[k].order.map((l) => layerMark(l).label).join(", ");

// The rule behind an entry, as one sentence.
export function rule(g: G, n: Node): string | undefined {
  if (n.group === "source") return undefined;
  const [, kind, ...rest] = n.id.split(":") as [string, RelKind, ...string[]];
  const into = g.edges.filter((e) => e.to === n.id);
  const from = (...ids: string[]) => into.length > 0 && into.every((e) => ids.includes(e.from));
  if (from("src:desktop")) return "Claude Desktop runs its own servers and takes no part in which source applies.";
  // checked before the note: "pick a project" means nothing where every source counts anyway
  if (RULES[kind].mode === "all") return `All of these ${kind === "hooks" ? "run" : "load"}; none overrides another.`;
  if (RULES[kind].namespaced && rest.length > 1) return "A plugin's own entries carry the plugin's name, so they never clash with others.";
  if (kind === "mcp" && from("src:plugin", "src:claude-ai"))
    return "Plugin servers and claude.ai connectors are matched by endpoint, not name; Map does not compare endpoints, so this one never beats or loses to another.";
  if (n.note) return n.note;
  if (kind === "settings" && !n.winner) return `The sources merge; where they set the same key, the first in this order applies: ${order(kind)}.`;
  return `The first source in this order applies: ${order(kind)}.`;
}

export function related(g: G, ids: string[]): Set<string> {
  const up = new Map<string, string[]>();
  const down = new Map<string, string[]>();
  for (const e of g.edges) {
    (down.get(e.from) ?? down.set(e.from, []).get(e.from)!).push(e.to);
    (up.get(e.to) ?? up.set(e.to, []).get(e.to)!).push(e.from);
  }
  const out = new Set(ids);
  for (const dir of [up, down]) {
    const seen = new Set(ids);
    const stack = [...ids];
    for (let id; (id = stack.pop()) !== undefined; )
      for (const n of dir.get(id) ?? []) if (!seen.has(n)) { seen.add(n); out.add(n); stack.push(n); }
  }
  return out;
}

export function highlight(g: G, o: { focus?: string; query: string; conflicts: boolean }): Set<string> | null {
  if (o.focus && g.nodes.some((n) => n.id === o.focus)) return related(g, [o.focus]);
  const q = o.query.trim().toLowerCase();
  if (!q && !o.conflicts) return null;
  const seeds = g.nodes.filter((n) => (!q || n.label.toLowerCase().includes(q)) && (!o.conflicts || n.beaten > 0)).map((n) => n.id);
  return related(g, seeds);
}
