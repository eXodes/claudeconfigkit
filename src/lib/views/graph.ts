import type { Item } from "../scan/model";
import { pluginOn, type Plugin } from "../scan/plugins";
import { baseName } from "../scan/projects";

export type Node = { id: string; label: string; group: "layer" | "project" | "plugin" | "mcp"; warn?: string; state?: "on" | "off"; expected?: boolean; reason?: string; detail?: string };
export type Edge = { from: string; to: string; kind: "provides" | "overrides" | "inherits" | "disabled" };

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function graph(
  items: Item[],
  filter: { project?: string },
  name: (project: string) => string = baseName,
  plugins: Plugin[] = [],
): { nodes: Node[]; edges: Edge[] } {
  const nodes = new Map<string, Node>();
  const edges = new Map<string, Edge>();
  const node = (n: Node) => { nodes.set(n.id, n); return n.id; };
  const edge = (from: string, to: string, kind: Edge["kind"]) => edges.set(`${from}>${to}:${kind}`, { from, to, kind });
  const owners = new Map<string, Set<string>>();
  const globalKeys = new Set<string>();
  const projectKeys = new Map<string, Set<string>>();
  const listed = new Map(plugins.map((p) => [p.id, p]));
  const projectNode = (p: string) => node({ id: `project:${p}`, label: name(p), group: "project" });

  const offPlugins = new Set<string>();
  // being off is normal in this view, so it never counts as a conflict
  const offState = (reason: string) => ({ state: "off" as const, reason, expected: true });

  for (const it of items) {
    if (it.layer === "managed" || it.kind === "skill-state") continue;
    const isProj = it.layer === "project-shared" || it.layer === "project-local";
    if (isProj && filter.project && it.project !== filter.project) continue;
    let owner: string;
    if (isProj && it.project) owner = projectNode(it.project);
    else if (it.layer === "plugin" && it.fromPlugin) {
      const plugin = listed.get(it.fromPlugin);
      const only = plugin?.projects?.filter((p) => !filter.project || p === filter.project);
      if (only && !only.length) continue;
      const sources = only
        ? only.map((p) => ({ from: projectNode(p), on: pluginOn(plugin!, items, p) }))
        : [{ from: node({ id: "layer:global", label: "Global", group: "layer" }), on: plugin?.enabled !== false }];
      const off = sources.every((s) => !s.on);
      owner = node({ id: `plugin:${it.fromPlugin}`, label: it.fromPlugin, group: "plugin", ...(off ? offState("Disabled") : {}) });
      if (off) offPlugins.add(owner);
      for (const { from, on } of sources) edge(from, owner, on ? "provides" : "disabled");
    } else if (it.layer === "desktop") owner = node({ id: "layer:desktop", label: "Desktop", group: "layer" });
    else owner = node({ id: "layer:global", label: "Global", group: "layer" });

    if (it.kind === "mcp") {
      const m = node({ id: `mcp:${it.name}`, label: it.name, group: "mcp" });
      const off = offPlugins.has(owner);
      edge(owner, m, off ? "disabled" : "provides");
      if (!off) (owners.get(it.name) ?? owners.set(it.name, new Set()).get(it.name)!).add(owner);
    } else if (it.kind === "setting") {
      if (it.layer === "global") globalKeys.add(it.name);
      else if (isProj && it.project) (projectKeys.get(owner) ?? projectKeys.set(owner, new Set()).get(owner)!).add(it.name);
    }
  }
  // set after the loop: a later item for the same server replaces its node
  for (const n of nodes.values()) if (n.group === "mcp" && !owners.has(n.label)) Object.assign(n, offState("Plugin disabled"));
  for (const [p, keys] of projectKeys) {
    const shared = [...keys].filter((k) => globalKeys.has(k)).sort(cmp);
    if (nodes.has("layer:global") && shared.length) {
      edge(p, "layer:global", "overrides");
      nodes.get(p)!.warn = "Overrides Global: " + shared.join(", ");
    }
  }
  for (const [server, set] of owners)
    if (set.size > 1) nodes.get(`mcp:${server}`)!.warn = `Defined in ${set.size} places: ` + [...set].sort(cmp).map((o) => nodes.get(o)!.label).join(", ");
  return {
    nodes: [...nodes.values()].sort((a, b) => cmp(a.id, b.id)),
    edges: [...edges.values()].sort((a, b) => cmp(`${a.from}>${a.to}:${a.kind}`, `${b.from}>${b.to}:${b.kind}`)),
  };
}

type G = { nodes: Node[]; edges: Edge[] };

export function related(g: G, ids: string[]): Set<string> {
  const up = new Map<string, string[]>();
  const down = new Map<string, string[]>();
  for (const e of g.edges) {
    if (e.kind === "overrides") continue;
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
  const seeds = g.nodes.filter((n) => (!q || n.label.toLowerCase().includes(q)) && (!o.conflicts || n.warn || (n.state === "off" && !n.expected))).map((n) => n.id);
  return related(g, seeds);
}
