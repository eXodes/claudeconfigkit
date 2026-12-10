import type { Item } from "../scan/model";
import type { McpState } from "../scan/mcp-state";
import { isManaged, pluginOn, type Plugin } from "../scan/plugins";
import { RULES, SETTING_RULES, rank, relKind, type Mode, type RelKind } from "../relationships";
import { mergeable } from "./effective";
import { itemLayer, type LayerKey } from "./layer";

export type Entry = {
  id: string;
  kind: RelKind;
  name: string;
  mode: Mode;
  sources: LayerKey[];
  winner?: LayerKey;
  beaten: LayerKey[];
  // sources that are off here, such as a plugin disabled in this project
  offSources: LayerKey[];
  off?: { reason: string };
  note?: string;
  plugin?: string;
  // every plugin behind the entry, and those of them that are off here
  plugins: string[];
  offPlugins: string[];
  projects: string[];
  projectSources: { layer: LayerKey; project: string }[];
};

type Source = { layer: LayerKey; value: unknown; off?: string };
type Group = { kind: RelKind; name: string; sources: Map<LayerKey, Source>; projects: Set<string>; sites: Map<string, { layer: LayerKey; project: string }>; plugins: Map<string, boolean> };

export const PLUGIN_OFF = "Plugin disabled here";
const PICK = "Pick a project to see which applies";
const OFF_HERE = "Disabled in this project";
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const stateOff = (s?: McpState) => (s && !s.enabled ? (s.locked ?? s.localLocked ?? OFF_HERE) : undefined);

// Where an item sits, and the key of the entry it joins. A namespaced plugin entry (skill, command) is named
// <plugin>:<name> and a plugin's server plugin:<plugin>:<name>, as Claude Code names them, so neither meets another source.
// Claude Code matches plugin servers and claude.ai connectors to other servers by endpoint, which Map does not compare,
// so connectors keep their own key too. A Claude Desktop server belongs to another app and has its own key.
// Plugins from different marketplaces can share a name (one installed, one synced); the names of the entries then
// match, so their keys carry the marketplace and each plugin keeps its own.
export function placeOf(i: Item, clash: ReadonlySet<string> = new Set()): { kind: RelKind; layer: LayerKey; name: string; key: string; spaced: boolean } | undefined {
  const kind = relKind(i.kind);
  if (!kind) return undefined;
  const layer = isManaged(i) ? "managed" : itemLayer(i);
  const [short, market = ""] = i.fromPlugin?.split("@") ?? [];
  const spaced = layer === "plugin" && !!short && (!!RULES[kind].namespaced || kind === "mcp");
  const name = !spaced ? i.name : kind === "mcp" ? `plugin:${short}:${i.name}` : `${short}:${i.name}`;
  const apart = kind === "mcp" && (layer === "claude-ai" || layer === "desktop");
  return { kind, layer, name, key: apart ? `${layer}:${name}` : spaced && clash.has(short) ? `${name}@${market}` : name, spaced };
}

// The plugin names that more than one installed plugin carries.
export function clashes(items: Item[]): Set<string> {
  const ids = new Map<string, Set<string>>();
  for (const i of items) {
    const short = !i.error && i.fromPlugin?.split("@")[0];
    if (short) (ids.get(short) ?? ids.set(short, new Set()).get(short)!).add(i.fromPlugin!);
  }
  return new Set([...ids].filter(([, set]) => set.size > 1).map(([short]) => short));
}

// Which source applies for each named entry. Without a project, an entry that a project defines has no winner,
// since which one applies depends on the project.
export function relations(items: Item[], plugins: Plugin[], project?: string): Entry[] {
  const records = new Map(plugins.map((p) => [p.id, p]));
  // a plugin installed only for other projects is not part of this one, so what it provides is not either
  const away = (i: Item) => project !== undefined && !!i.fromPlugin && !!records.get(i.fromPlugin)?.projects && !records.get(i.fromPlugin)!.projects!.includes(project);
  const live = items.filter((i) => !i.error && !away(i) && (project === undefined || !i.project || i.project === project));
  const clash = clashes(items);
  const states = new Map(live.filter((i) => i.kind === "mcp-state" && project !== undefined).map((i) => [i.name, i.value as McpState]));
  const pluginOff = (r: Plugin) => (project === undefined ? !r.enabled : !pluginOn(r, live, project));

  const groups = new Map<string, Group>();
  for (const i of live) {
    const place = placeOf(i, clash);
    if (!place) continue;
    const { kind, layer, name, key, spaced } = place;
    // plugin hooks run with the rest but have no place in the hooks order
    if (!spaced && rank(kind, layer) < 0 && !(kind === "hooks" && layer === "plugin")) continue;
    const id = `${kind}:${key}`;
    let g = groups.get(id);
    if (!g) groups.set(id, (g = { kind, name, sources: new Map(), projects: new Set(), sites: new Map(), plugins: new Map() }));
    if (i.project && (layer === "project-shared" || layer === "project-local")) {
      g.projects.add(i.project);
      g.sites.set(`${layer}\0${i.project}`, { layer, project: i.project });
    }
    const record = layer === "plugin" && i.fromPlugin ? records.get(i.fromPlugin) : undefined;
    const disabled = !!record && pluginOff(record);
    if (layer === "plugin" && i.fromPlugin) g.plugins.set(i.fromPlugin, disabled);
    const off = disabled ? PLUGIN_OFF : layer === "plugin" && kind === "mcp" ? stateOff(states.get(name)) : undefined;
    // one layer is one source: a later item only replaces an off source with an on one
    const prev = g.sources.get(layer);
    if (prev && !(prev.off && !off)) continue;
    g.sources.set(layer, { layer, value: i.value, ...(off ? { off } : {}) });
  }

  return [...groups].sort(([a], [b]) => cmp(a, b)).map(([id, { kind, name, sources: map, projects, sites, plugins }]): Entry => {
    const order = (l: LayerKey) => { const r = rank(kind, l); return r < 0 ? Infinity : r; };
    const sources = [...map.values()].sort((a, b) => order(a.layer) - order(b.layer));
    const on = sources.filter((s) => !s.off);
    let mode = RULES[kind].mode;
    if (mode === "merge" && (SETTING_RULES.whole.has(name) || !mergeable(sources.map((s) => s.value)))) mode = "override";
    const strict = kind === "settings" ? SETTING_RULES.noSingleWinner.get(name) : undefined;
    const open = project === undefined && projects.size > 0;
    const winner = mode === "override" && !strict && !open ? on[0] : undefined;
    const record = kind === "plugins" ? records.get(name) : undefined;
    const off = !on.length
      ? sources[0].off
      : kind === "plugins" && winner && (record ? pluginOff(record) : winner.value === false)
        ? "Disabled"
        : kind === "mcp" ? stateOff(states.get(name)) : undefined;
    const note = strict ?? (open ? PICK : undefined);
    // an entry that two plugins both provide belongs to neither
    const plugin = sources.length === 1 && sources[0].layer === "plugin" && plugins.size === 1 ? [...plugins.keys()][0] : undefined;
    return {
      id, kind, name, mode,
      sources: sources.map((s) => s.layer),
      ...(winner ? { winner: winner.layer } : {}),
      beaten: winner ? on.slice(1).map((s) => s.layer) : [],
      offSources: sources.filter((s) => s.off).map((s) => s.layer),
      ...(off ? { off: { reason: off } } : {}),
      ...(note ? { note } : {}),
      ...(plugin ? { plugin } : {}),
      plugins: [...plugins.keys()].sort(cmp),
      offPlugins: [...plugins].filter(([, d]) => d).map(([p]) => p).sort(cmp),
      projects: [...projects].sort(cmp),
      projectSources: [...sites].sort(([a], [b]) => cmp(a, b)).map(([, s]) => s),
    };
  });
}
