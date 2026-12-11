import type { Item } from "../scan/model";
import type { Plugin } from "../scan/plugins";
import { RULES, rank, type RelKind } from "../relationships";
import { layerMark, type LayerKey } from "./layer";
import { PLUGIN_OFF, clashes, placeOf, relations } from "./relations";

export type Column = "plugins" | "hooks" | "mcp" | "skills" | "agents";
export type Node = {
  id: string; label: string; group: "source" | Column;
  layer?: LayerKey; project?: string; rank?: number; winner?: LayerKey; beaten: number;
  state?: "on" | "off"; reason?: string; note?: string; detail?: string; plugin?: string;
  // where it comes from when that is not the layer that decides it: a synced plugin comes from claude.ai
  origin?: LayerKey;
};
export type Edge = { from: string; to: string; kind: "applies" | "beaten" | "loads" | "provides" | "uses" };
type G = { nodes: Node[]; edges: Edge[] };

export const edgeKey = (e: Edge) => `${e.from}>${e.to}:${e.kind}`;

export const columnOf = (k: RelKind): Column | undefined => (k === "settings" || k === "memory" ? undefined : k === "commands" ? "skills" : k);

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const isProject = (l: LayerKey) => l === "project-shared" || l === "project-local";
// Plugins synced from claude.ai are installed from there, not from a marketplace.
const synced = (plugin: string) => plugin.endsWith("@synced");
export const NOUNS: [RelKind, string][] = [["hooks", "hook"], ["mcp", "server"], ["skills", "skill"], ["commands", "command"], ["agents", "agent"]];

const names = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

// Inline mcpServers definitions belong to the agent alone and plugin agents ignore mcpServers, so neither is a relation.
export function agentUses(agent: Item): { skills: string[]; servers: string[] } {
  const fm = (agent.value as { frontmatter?: Record<string, unknown> } | null)?.frontmatter;
  return { skills: names(fm?.skills), servers: agent.layer === "plugin" ? [] : names(fm?.mcpServers) };
}

export function graph(items: Item[], plugins: Plugin[], opts: { project?: string; showOff: boolean; name: (p: string) => string; expanded?: string }): G {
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
  const edge = (from: string, to: string, kind: Edge["kind"]) => {
    const e = { from, to, kind };
    edges.set(edgeKey(e), e);
  };

  // what each plugin provides, by folded node id
  const folds = new Map<string, { plugin: string; group: Column; kinds: RelKind[]; off: { reason: string }[] }>();
  const owners = new Set<string>();
  const offOwners = new Set<string>();
  // entry id to the node that shows it, for the entries that made it into the graph
  const shown = new Map<string, string>();
  const entries = relations(items, plugins, opts.project);
  const clash = clashes(items);

  for (const e of entries) {
    const group = columnOf(e.kind);
    if (!group || (e.off && !opts.showOff)) continue;
    if (e.plugin) owners.add(e.plugin);
    if (e.plugin && e.plugin !== opts.expanded) {
      const id = `fold:${e.plugin}:${group}`;
      shown.set(e.id, id);
      const f = folds.get(id) ?? folds.set(id, { plugin: e.plugin, group, kinds: [], off: [] }).get(id)!;
      f.kinds.push(e.kind);
      if (e.off) f.off.push(e.off);
      continue;
    }
    const id = `entry:${e.id}`;
    shown.set(e.id, id);
    const plugin = e.plugin ?? (e.kind === "plugins" ? e.name : undefined);
    nodes.set(id, {
      id, label: e.name, group, beaten: e.beaten.length,
      ...(e.winner ? { winner: e.winner } : {}),
      ...(e.off ? { state: "off" as const, reason: e.off.reason } : {}),
      ...(e.note ? { note: e.note } : {}),
      ...(plugin ? { plugin } : {}),
    });
    // what a plugin alone provides hangs off the plugin, not the Plugin source
    if (e.plugin) { edge(`entry:plugins:${e.plugin}`, id, "provides"); continue; }
    // what several plugins provide has no single owner: it stays its own node and each plugin provides it
    if (e.plugins.length > 1)
      for (const p of e.plugins) {
        const off = e.offPlugins.includes(p);
        if (off && !opts.showOff) continue;
        owners.add(p);
        if (off) offOwners.add(p);
        edge(`entry:plugins:${p}`, id, "provides");
      }
    for (const layer of e.sources) {
      // with a winner, a source that neither applies nor is beaten is off and draws nothing;
      // without one, an off source draws nothing unless the whole entry is off and still shown
      const kind: Edge["kind"] | undefined = e.winner
        ? layer === e.winner ? "applies" : e.beaten.includes(layer) ? "beaten" : undefined
        : e.off || !e.offSources.includes(layer) ? "loads" : undefined;
      if (!kind) continue;
      // plugins come from every layer, so there is no Plugin source: what a plugin provides links to the plugins themselves
      if (layer === "plugin") {
        if (e.plugins.length > 1 && kind === "loads") continue;
        for (const p of e.plugins) {
          if (e.offPlugins.includes(p) && !opts.showOff) continue;
          owners.add(p);
          edge(`entry:plugins:${p}`, id, kind);
        }
        continue;
      }
      const from = isProject(layer) ? e.projectSources.filter((s) => s.layer === layer).map((s) => source(layer, s.project)) : [source(layer)];
      for (const f of from) edge(f, id, kind);
    }
  }

  for (const [id, f] of folds) {
    const counts = NOUNS.map(([k, noun]) => [f.kinds.filter((x) => x === k).length, noun] as const).filter(([c]) => c > 0);
    const allOff = f.off.length === f.kinds.length;
    const [short, market] = f.plugin.split("@");
    nodes.set(id, {
      id, label: `${clash.has(short) ? `${short} (${market})` : short} · ${counts.map(([c, noun]) => `${c} ${noun}${c === 1 ? "" : "s"}`).join(", ")}`,
      group: f.group, beaten: 0, plugin: f.plugin,
      ...(allOff ? { state: "off" as const, reason: f.off[0].reason } : {}),
    });
    edge(`entry:plugins:${f.plugin}`, id, "provides");
  }
  // a plugin known only through what it provides still gets its node, off when all it provides is off
  for (const p of owners) {
    const id = `entry:plugins:${p}`;
    if (nodes.has(id)) continue;
    const provided = [...edges.values()].filter((e) => e.from === id).map((e) => nodes.get(e.to)!);
    const reason = offOwners.has(p) ? PLUGIN_OFF : provided.every((n) => n.state === "off") ? provided[0].reason : undefined;
    nodes.set(id, { id, label: p, group: "plugins", beaten: 0, plugin: p, ...(reason ? { state: "off" as const, reason } : {}) });
  }

  for (const n of nodes.values()) {
    if (!n.plugin || !synced(n.plugin) || n.group === "source") continue;
    n.origin = "claude-ai";
    if (n.group === "plugins") edge(source("claude-ai"), n.id, "loads");
  }

  // an agent uses the skills and servers it names; where two sources define the agent, the winner's frontmatter counts
  const winners = new Map(entries.map((e) => [e.id, e.winner]));
  // two plugins that share a name carry the same entry names, so a name matches each entry whose key is that name
  // or that name plus a marketplace; a connector or Desktop server of the same name is another entry
  const byName = new Map<string, string[]>();
  for (const e of entries) {
    const base = `${e.kind}:${e.name}`;
    if (e.id === base || e.id.startsWith(`${base}@`)) (byName.get(base) ?? byName.set(base, []).get(base)!).push(e.id);
  }
  for (const i of items) {
    const place = placeOf(i);
    if (i.error || i.kind !== "agent" || !place || (opts.project !== undefined && i.project && i.project !== opts.project)) continue;
    const id = `agents:${place.key}`;
    const to = shown.get(id);
    if (!to || (winners.get(id) && winners.get(id) !== place.layer)) continue;
    const { skills, servers } = agentUses(i);
    for (const [kind, list] of [["skills", skills], ["mcp", servers]] as const)
      for (const n of list)
        for (const match of byName.get(`${kind}:${n}`) ?? []) {
          const from = shown.get(match);
          if (from && from !== to) edge(from, to, "uses");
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
    edges: [...edges.values()].sort((a, b) => cmp(edgeKey(a), edgeKey(b))),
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
  const short = n.plugin?.split("@")[0];
  if (n.id.startsWith("fold:")) return `Provided by plugin ${short} and defined nowhere else, so none of these overrides or loses to another source.`;
  const [, kind, ...rest] = n.id.split(":") as [string, RelKind, ...string[]];
  const into = g.edges.filter((e) => e.to === n.id);
  if (kind === "plugins" && !into.length) return `No settings file in view enables plugin ${short}; it shows for what it provides.`;
  const from = (...ids: string[]) => into.length > 0 && into.every((e) => ids.includes(e.from));
  if (from("src:desktop")) return "Claude Desktop runs its own servers and takes no part in which source applies.";
  // checked before the note: "pick a project" means nothing where every source counts anyway
  if (RULES[kind].mode === "all") return "All of these run; none overrides another.";
  if (RULES[kind].namespaced && rest.length > 1) return "A plugin's own entries carry the plugin's name, so they never clash with others.";
  if (kind === "mcp" && (n.plugin || (into.length > 0 && into.every((e) => e.from === "src:claude-ai" || e.from.startsWith("entry:plugins:")))))
    return "Plugin servers and claude.ai connectors are matched by endpoint, not name; Map does not compare endpoints, so this one never beats or loses to another.";
  if (n.note) return n.note;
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
