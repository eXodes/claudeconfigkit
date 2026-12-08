import type { Item } from "../scan/model";
import type { McpState } from "../scan/mcp-state";
import { pluginOn, type Plugin } from "../scan/plugins";
import { baseName } from "../scan/projects";
import type { Edge, Node } from "./graph";

type G = { nodes: Node[]; edges: Edge[] };

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const OFF = "Disabled in this project";

// What a project actually gets: its own servers, plus Global's servers and plugins, each marked on or off here.
export function lensGraph(items: Item[], project: string, name: (p: string) => string = baseName, plugins: Plugin[] = []): G {
  const live = items.filter((i) => !i.error);
  const nodes = new Map<string, Node>();
  const edges = new Map<string, Edge>();
  const node = (n: Node) => { nodes.set(n.id, n); return n.id; };
  const edge = (from: string, to: string, kind: Edge["kind"]) => edges.set(`${from}>${to}:${kind}`, { from, to, kind });
  const global = node({ id: "layer:global", label: "Global", group: "layer" });
  const proj = node({ id: `project:${project}`, label: name(project), group: "project" });

  const states = new Map(live.filter((i) => i.kind === "mcp-state" && i.project === project).map((i) => [i.name, i.value as McpState]));
  const mine = (i: Item) => i.project === project;

  const found = new Set<string>();
  for (const i of live) {
    if (i.kind === "plugin" && (!i.project || mine(i))) found.add(i.name);
    else if (i.layer === "plugin" && i.fromPlugin) found.add(i.fromPlugin);
  }
  const off = new Set<string>();
  for (const plugin of plugins) {
    const { id } = plugin;
    if (!found.has(id) || (plugin.projects && !plugin.projects.includes(project))) continue;
    const on = pluginOn(plugin, live, project);
    const byProject = plugin.projects !== undefined || !plugin.enabled;
    // off here and not on at user level: nothing for this project to show
    if (!on && byProject) continue;
    const p = node({
      id: `plugin:${id}`, label: id, group: "plugin", state: on ? "on" : "off",
      ...(on ? { detail: byProject ? "Enabled in this project" : "Inherited from Global" } : { reason: OFF }),
    });
    if (!on) off.add(id);
    edge(byProject ? proj : global, p, on ? (byProject ? "provides" : "inherits") : "disabled");
  }

  const owners = new Map<string, Set<string>>();
  const server = (nodeId: string, label: string, owner: string, inherit: Edge["kind"], detail: string, stateKey = label) => {
    const s = states.get(stateKey);
    const on = s?.enabled !== false;
    node({ id: nodeId, label, group: "mcp", state: on ? "on" : "off", ...(on ? { detail } : { reason: s?.locked ?? s?.localLocked ?? OFF }) });
    edge(owner, nodeId, on ? inherit : "disabled");
    (owners.get(nodeId) ?? owners.set(nodeId, new Set()).get(nodeId)!).add(owner);
  };

  for (const i of live) {
    if (i.kind !== "mcp") continue;
    if (i.layer === "global") {
      if (i.keyPath?.[0] === "claudeAiMcpEverConnected" || baseName(i.file) === ".claude.json") server(`mcp:${i.name}`, i.name, global, "inherits", "Inherited from Global");
    } else if ((i.layer === "project-shared" || i.layer === "project-local") && mine(i)) server(`mcp:${i.name}`, i.name, proj, "provides", "Defined in this project");
    else if (i.layer === "plugin" && i.fromPlugin && nodes.has(`plugin:${i.fromPlugin}`)) {
      const id = i.fromPlugin;
      const owner = `plugin:${id}`;
      const nodeId = `mcp:plugin:${id}:${i.name}`;
      if (off.has(id)) {
        node({ id: nodeId, label: i.name, group: "mcp", state: "off", reason: "Plugin disabled here" });
        edge(owner, nodeId, "disabled");
      } else server(nodeId, i.name, owner, "provides", `From plugin ${id}`, `plugin:${id.split("@")[0]}:${i.name}`);
    }
  }
  for (const [id, set] of owners)
    if (set.size > 1) nodes.get(id)!.warn = `Defined in ${set.size} places: ` + [...set].sort(cmp).map((o) => nodes.get(o)!.label).join(", ");
  return {
    nodes: [...nodes.values()].sort((a, b) => cmp(a.id, b.id)),
    edges: [...edges.values()].sort((a, b) => cmp(`${a.from}>${a.to}:${a.kind}`, `${b.from}>${b.to}:${b.kind}`)),
  };
}

export function withoutOff(g: G): G {
  const gone = new Set(g.nodes.filter((n) => n.state === "off").map((n) => n.id));
  return { nodes: g.nodes.filter((n) => !gone.has(n.id)), edges: g.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to)) };
}
