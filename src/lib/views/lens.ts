import type { Item } from "../scan/model";
import type { McpState } from "../scan/mcp-state";
import { baseName } from "../scan/projects";
import type { Edge, Node } from "./graph";

type G = { nodes: Node[]; edges: Edge[] };

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const OFF = "Disabled in this project";

// What a project actually gets: its own servers, plus Global's servers and plugins, each marked on or off here.
export function lensGraph(items: Item[], project: string, name: (p: string) => string = baseName): G {
  const live = items.filter((i) => !i.error);
  const nodes = new Map<string, Node>();
  const edges = new Map<string, Edge>();
  const node = (n: Node) => { nodes.set(n.id, n); return n.id; };
  const edge = (from: string, to: string, kind: Edge["kind"]) => edges.set(`${from}>${to}:${kind}`, { from, to, kind });
  const global = node({ id: "layer:global", label: "Global", group: "layer" });
  const proj = node({ id: `project:${project}`, label: name(project), group: "project" });

  const states = new Map(live.filter((i) => i.kind === "mcp-state" && i.project === project).map((i) => [i.name, i.value as McpState]));
  const mine = (i: Item) => i.project === project;

  const userOn = new Map<string, boolean>();
  const shared = new Map<string, boolean>();
  const local = new Map<string, boolean>();
  for (const i of live) {
    if (i.kind !== "plugin") continue;
    if (i.layer === "global") userOn.set(i.name, i.value === true);
    else if (mine(i) && i.layer === "project-shared") shared.set(i.name, i.value === true);
    else if (mine(i) && i.layer === "project-local") local.set(i.name, i.value === true);
  }
  const off = new Set<string>();
  for (const id of new Set([...userOn.keys(), ...shared.keys(), ...local.keys()])) {
    const here = local.get(id) ?? shared.get(id);
    if (!userOn.get(id) && here === undefined) continue;
    const on = here ?? userOn.get(id)!;
    const byProject = userOn.get(id) !== true;
    const from = byProject ? proj : global;
    const p = node({
      id: `plugin:${id}`, label: id, group: "plugin", state: on ? "on" : "off",
      ...(on ? { detail: byProject ? "Enabled in this project" : "Inherited from Global" } : { reason: OFF }),
    });
    if (!on) off.add(id);
    edge(from, p, on ? (byProject ? "provides" : "inherits") : "disabled");
  }

  const server = (n: string, owner: string, inherit: Edge["kind"], detail: string, stateKey = n) => {
    const s = states.get(stateKey);
    const on = s?.enabled !== false;
    node({ id: `mcp:${n}`, label: n, group: "mcp", state: on ? "on" : "off", ...(on ? { detail } : { reason: s?.locked ?? OFF }) });
    edge(owner, `mcp:${n}`, on ? inherit : "disabled");
  };

  for (const i of live) {
    if (i.kind !== "mcp") continue;
    if (i.layer === "global") server(i.name, global, "inherits", "Inherited from Global");
    else if ((i.layer === "project-shared" || i.layer === "project-local") && mine(i)) server(i.name, proj, "provides", "Defined in this project");
    else if (i.layer === "plugin" && i.fromPlugin && nodes.has(`plugin:${i.fromPlugin}`)) {
      const id = i.fromPlugin;
      const owner = `plugin:${id}`;
      if (off.has(id)) {
        node({ id: `mcp:${i.name}`, label: i.name, group: "mcp", state: "off", reason: "Plugin disabled here" });
        edge(owner, `mcp:${i.name}`, "disabled");
      } else server(i.name, owner, "provides", `From plugin ${id}`, `plugin:${id.split("@")[0]}:${i.name}`);
    }
  }
  return {
    nodes: [...nodes.values()].sort((a, b) => cmp(a.id, b.id)),
    edges: [...edges.values()].sort((a, b) => cmp(`${a.from}>${a.to}:${a.kind}`, `${b.from}>${b.to}:${b.kind}`)),
  };
}

export function withoutOff(g: G): G {
  const gone = new Set(g.nodes.filter((n) => n.state === "off").map((n) => n.id));
  return { nodes: g.nodes.filter((n) => !gone.has(n.id)), edges: g.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to)) };
}
