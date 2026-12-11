import type { McpState, Origin } from "../scan/mcp-state";
import { SYNCED_SKILL, type Item, type Kind } from "../scan/model";
import { decidedBy, isManaged, managedEntry, pluginOn, type Plugin } from "../scan/plugins";
import { baseName, projectName, type ProjectMeta } from "../scan/projects";
import { SKILL_MODES, skillMode, skillSettings } from "../scan/skill-state";
import { itemLayer, mixesLayers, type LayerKey } from "./layer";

export type Row = { key: string; name: string; item?: Item; def?: Item; detail: string; off: boolean; layer?: LayerKey };
export type Group = { label: string; items: Row[] };
export type Section = { key: string; label: string; note?: string; group?: string; off?: boolean; sections?: Section[]; groups: Group[] };

const KINDS: [Kind, string][] = [
  ["setting", "Settings"],
  ["hook", "Hooks"],
  ["mcp", "MCP servers"],
  ["plugin", "Plugins"],
  ["agent", "Agents"],
  ["skill", "Skills"],
  ["command", "Commands"],
  ["memory", "CLAUDE.md"],
  ["extension", "Extensions"],
];
const LAYERS = [["desktop", "Desktop"], ["global", "Global"], ["managed", "Managed"]] as const;
const INHERITED = new Set<Kind>(["hook", "agent", "skill", "command", "memory"]);
// on a name clash the later scope wins; plugin components are namespaced, so they never clash
const PRECEDENCE: Partial<Record<Kind, string[]>> = {
  skill: ["project", "global", "managed"],
  command: ["project", "global", "managed"],
  agent: ["global", "project", "managed"],
};

const parent = (p: string) => p.slice(0, p.lastIndexOf("/")) || "/";

const shortId = (id: string) => id.slice(0, id.lastIndexOf("@"));
const join = (...parts: string[]) => parts.filter(Boolean).join(" · ");

const SOURCE = { managed: 0, global: 1, claudeAi: 2, plugin: 3, own: 4 };
const ORIGIN: Record<Origin, number> = { managed: SOURCE.managed, user: SOURCE.global, connector: SOURCE.claudeAi, plugin: SOURCE.plugin, local: SOURCE.own, project: SOURCE.own };
const RANK_LAYER: LayerKey[] = ["managed", "global", "claude-ai", "plugin", "project-shared"];
const ORIGIN_LAYER: Record<Origin, LayerKey> = { managed: "managed", user: "global", connector: "claude-ai", plugin: "plugin", local: "project-local", project: "project-shared" };
type Sourced = { rank: number; from: string; layer: LayerKey; row: Row };
const bySource = (list: Sourced[]): Row[] =>
  list
    .sort((a, b) => Number(a.row.off) - Number(b.row.off) || a.rank - b.rank || a.from.localeCompare(b.from) || a.row.name.localeCompare(b.row.name))
    .map((x) => ({ ...x.row, layer: x.layer }));

// a section shows layer chips when its rows, across all groups, come from more than one layer
export const sectionMixes = (s: Section): boolean => mixesLayers(s.groups.flatMap((g) => g.items));

// a project-local row says "local" exactly once: in its chip, or in words when it has no chip (an MCP row already does)
export const rowDetail = (r: Row, chip: boolean): string => {
  if (r.layer !== "project-local") return r.detail;
  const words = r.detail.split(" · ").filter((w) => w !== "local");
  return chip ? join(...words) : join("local", ...words);
};

const dupes = (list: Item[]) => new Set(list.map((i) => i.name).filter((n, x, a) => a.indexOf(n) !== x));

const row = (i: Item, dup: Set<string>): Row => ({
  key: i.id,
  name: i.name,
  item: i,
  detail: join(i.detail ?? (dup.has(i.name) ? baseName(i.file) : ""), i.disabled ? "disabled" : "", i.error ? "error" : ""),
  off: !!i.disabled,
  layer: itemLayer(i),
});

function skillRow(r: Row, settings: Item[], project?: string): Row {
  const i = r.item;
  if (i?.kind !== "skill" || i.fromPlugin) return r;
  const mode = skillMode(settings, i.name, project);
  return mode === "on" ? r : { ...r, detail: join(r.detail, SKILL_MODES[mode]), off: r.off || mode === "off" };
}

const pluginName = (id: string, plugin?: Plugin) => (plugin?.source === "builtin" ? shortId(id).replace(/^cc-plugin-/, "") : shortId(id));

const byKind = (list: Item[], all: Item[] = [], plugins: Plugin[] = []): Group[] => {
  const settings = skillSettings(all);
  return KINDS.map(([k, label]) => {
    const states = k === "plugin" ? list.filter((i) => i.kind === "plugin-state") : [];
    const opens = states.map((s): Row => {
      const p = plugins.find((x) => x.id === s.name);
      const tag = join(p?.source === "builtin" ? "built-in" : "", p?.source === "synced" ? "claude.ai" : "");
      return { key: s.id, name: pluginName(s.name, p), item: s, def: pluginEntry(all, s.name), detail: s.disabled ? join("off", tag) : tag, off: !!s.disabled, layer: p?.source === "synced" ? "claude-ai" : "global" };
    });
    const covered = new Set(opens.flatMap((r) => (r.def ? [r.def.id] : [])));
    const of = list.filter((i) => i.kind === k && !covered.has(i.id));
    const dup = dupes(of);
    return { label, items: [...opens, ...of.map((i) => skillRow(row(i, dup), settings))] };
  }).filter((g) => g.items.length);
};

// the `enabledPlugins` entry that decides a plugin's state in a project, or names a plugin that is not installed
function pluginEntry(items: Item[], id: string, project?: string): Item | undefined {
  const of = items.filter((i) => i.kind === "plugin" && i.name === id);
  const mine = project ? of.filter((i) => i.project === project) : [];
  return (
    managedEntry(of) ??
    mine.find((i) => i.layer === "project-local") ??
    mine[0] ??
    of.find((i) => i.layer === "global" && baseName(i.file) === "settings.json")
  );
}

// what a project's on/off state comes from: the server definition, the deciding plugin entry, or the skill that loads
export function definitionOf(items: Item[], state: Item): Item | undefined {
  if (state.kind === "skill-state") {
    const of = items.filter((i) => i.kind === "skill" && !i.fromPlugin && i.name === state.name);
    return of.find((i) => i.layer === "managed") ?? of.find((i) => i.layer === "global") ?? of.find((i) => i.project === state.project);
  }
  if (state.kind === "plugin-state") return pluginEntry(items, state.name, state.project);
  const named = (i: Item) => i.name === state.name;
  const own = (i: Item) => named(i) && i.file === state.file && i.project === state.project;
  const connector = (i: Item) => i.keyPath?.[0] === "claudeAiMcpEverConnected";
  const is: Record<Origin, (i: Item) => boolean> = {
    local: own,
    project: own,
    user: (i) => named(i) && i.file === state.file && i.layer === "global" && !connector(i),
    connector: (i) => named(i) && i.layer === "global" && connector(i),
    plugin: (i) => !!i.fromPlugin && `plugin:${i.fromPlugin.split("@")[0]}:${i.name}` === state.name,
    managed: (i) => named(i) && i.layer === "managed",
  };
  return items.find((i) => i.kind === "mcp" && is[(state.value as McpState).origin](i));
}

// the project's own files and what Claude Code also loads there; `on` holds the plugins enabled there
function fileRows(items: Item[], project: string, kind: Kind, on: Map<string, Plugin>): Row[] {
  const own = items.filter((i) => i.project === project && i.kind === kind);
  const inherited = !INHERITED.has(kind)
    ? []
    : items
        .filter((i) => i.kind === kind && (i.layer === "managed" || i.layer === "global" || on.has(i.fromPlugin ?? "")))
        // hooks in the home folder's local settings apply to the home folder only
        .filter((i) => !(kind === "hook" && i.layer === "global" && baseName(i.file) === "settings.local.json"));
  const order = PRECEDENCE[kind];
  const rank = (i: Item) => order!.indexOf(i.project ? "project" : i.layer);
  // a skill runs instead of a command of the same name, whatever their levels
  const skills = new Set(
    kind === "command"
      ? items.filter((i) => i.kind === "skill" && !i.fromPlugin && (i.project === project || i.layer === "managed" || i.layer === "global")).map((i) => i.name)
      : [],
  );
  const beaten = (i: Item) =>
    !!order && !i.fromPlugin && (skills.has(i.name) || [...own, ...inherited].some((j) => !j.fromPlugin && j.name === i.name && rank(j) > rank(i)));
  const source = (i: Item): [number, string] => {
    if (i.fromPlugin) {
      const synced = on.get(i.fromPlugin)!.source === "synced";
      return [synced ? SOURCE.claudeAi : SOURCE.plugin, join(`plugin ${shortId(i.fromPlugin)}`, synced ? "claude.ai" : "")];
    }
    if (i.kind === "skill" && i.name.startsWith(SYNCED_SKILL)) return [SOURCE.claudeAi, "claude.ai"];
    return isManaged(i) ? [SOURCE.managed, "managed"] : [SOURCE.global, "global"];
  };
  const settings = skillSettings(items);
  const states = new Map(items.filter((i) => i.kind === "skill-state" && i.project === project).map((i) => [i.name, i]));
  // a skill row opens the project's state; a row that lost a clash keeps opening its file
  const mark = (r: Row, lost: boolean): Row => {
    if (lost) return skillRow({ ...r, detail: join(r.detail, "overridden"), off: true }, settings, project);
    const state = r.item!.kind === "skill" && !r.item!.fromPlugin ? states.get(r.name) : undefined;
    const marked = skillRow(r, settings, project);
    return state ? { ...marked, item: state, def: r.item } : marked;
  };
  const dup = dupes(own);
  return bySource([
    ...own.map((i) => ({ rank: SOURCE.own, from: i.layer === "project-local" ? "local" : "", layer: i.layer, row: mark(row(i, beaten(i) ? new Set() : dup), beaten(i)) })),
    ...inherited.map((i) => {
      const [rank, from] = source(i);
      return { rank, from, layer: RANK_LAYER[rank], row: mark({ key: i.id, name: i.name, item: i, detail: join(from, i.error ? "error" : ""), off: false }, beaten(i)) };
    }),
  ]);
}

function mcpRows(items: Item[], project: string): Row[] {
  const states = items.filter((i) => i.project === project && i.kind === "mcp-state");
  return bySource(
    states.flatMap((s): Sourced[] => {
      const { origin } = s.value as McpState;
      const from = origin === "connector" ? "claude.ai" : origin;
      const won: Row = { key: s.id, name: s.name, item: s, def: definitionOf(items, s), detail: join(from, s.disabled ? "disabled" : ""), off: !!s.disabled };
      const lost = origin === "local" && items.find((i) => i.kind === "mcp" && i.name === s.name && i.file === `${project}/.mcp.json`);
      const own = { rank: ORIGIN[origin], from, layer: ORIGIN_LAYER[origin], row: won };
      return lost ? [own, { rank: SOURCE.own, from: "project", layer: "project-shared" as const, row: { key: lost.id, name: lost.name, item: lost, detail: "overridden", off: true } }] : [own];
    }),
  );
}

function pluginRows(items: Item[], project: string, plugins: Plugin[]): Row[] {
  const entries = items.filter((i) => i.kind === "plugin");
  const named = new Set(entries.filter((i) => i.project === project).map((i) => i.name));
  const ids = new Set([...plugins.map((p) => p.id), ...named]);
  return bySource(
    [...ids].flatMap((id): Sourced[] => {
      // installed only for other projects counts as not installed here, and shows only when this project names it
      const plugin = plugins.find((p) => p.id === id && (!p.projects || p.projects.includes(project)));
      if (!plugin && !named.has(id)) return [];
      const entry = pluginEntry(items, id, project);
      const key = `plugin:${id}`;
      if (!plugin) {
        // install is offered on an entry that turns the plugin on, so link that one
        const wants = entries.filter((i) => i.name === id && i.project === project && i.value === true);
        const item = wants.find((i) => i.layer === "project-local") ?? wants[0] ?? entry;
        return [{ rank: SOURCE.own, from: "not installed", layer: item?.layer === "project-local" ? "project-local" : "project-shared", row: { key, name: id, item, detail: "not installed", off: true } }];
      }
      const on = pluginOn(plugin, items, project);
      const by = entry && isManaged(entry) ? "managed" : entry?.project || plugin.projects ? "this project" : decidedBy(plugin, items, String);
      const synced = plugin.source === "synced";
      const who = join(synced && by === "default" ? "" : by === "builtin" ? "built-in" : by, synced ? "claude.ai" : "");
      const name = pluginName(id, plugin);
      const rank = by === "managed" ? SOURCE.managed : by === "this project" ? SOURCE.own : synced && by === "default" ? SOURCE.claudeAi : SOURCE.global;
      const item = items.find((i) => i.kind === "plugin-state" && i.project === project && i.name === id);
      return [{ rank, from: who, layer: rank === SOURCE.own && entry?.layer === "project-local" ? "project-local" : RANK_LAYER[rank], row: { key, name, item, def: entry, detail: on ? who : join("off", who), off: !on } }];
    }),
  );
}

function projectGroups(items: Item[], project: string, plugins: Plugin[]): Group[] {
  const on = new Map(plugins.filter((p) => pluginOn(p, items, project)).map((p) => [p.id, p]));
  const servers = mcpRows(items, project);
  return KINDS.map(([kind, label]) => ({
    label,
    items: kind === "plugin" ? pluginRows(items, project, plugins) : kind === "mcp" && servers.length ? servers : fileRows(items, project, kind, on),
  })).filter((g) => g.items.length);
}

function pluginSections(items: Item[], plugins: Plugin[], meta: Record<string, ProjectMeta>): Section[] {
  const rows = plugins.map((p) => {
    const by = decidedBy(p, items, (x) => projectName(meta, x));
    const builtin = p.source === "builtin";
    const state = p.enabled ? "on" : "off";
    const at = p.id.lastIndexOf("@");
    const name = p.id.slice(0, at).replace(builtin ? /^cc-plugin-/ : "", "");
    const source = p.id.slice(at + 1).replace(/-marketplace$/, "");
    // built-ins are nearly all decided by `builtin`, so only their state orders them
    const rank = builtin ? 0 : by === "managed" ? 0 : by === "global" ? 1 : by === "default" ? 3 : 2;
    const note = builtin ? (by === "builtin" ? state : `${state} · ${by}`) : `${p.enabled ? "" : "off · "}${source} · ${by}`;
    const section = { key: `plugin:${p.id}`, label: name, note, ...(!p.enabled && { off: true }), groups: byKind(items.filter((i) => i.fromPlugin === p.id)) };
    return { builtin, rank, section };
  });
  rows.sort((a, b) => Number(!!a.section.off) - Number(!!b.section.off) || a.rank - b.rank || a.section.label.localeCompare(b.section.label));
  const wrap = (key: string, label: string, builtin: boolean): Section[] => {
    const sections = rows.filter((r) => r.builtin === builtin).map((r) => r.section);
    return sections.length ? [{ key: `plugins:${key}`, label, group: "Plugins", sections, groups: [] }] : [];
  };
  return [...wrap("installed", "Installed", false), ...wrap("builtin", "Built-in", true)];
}

export function treeSections(items: Item[], projects: string[], missing: string[], meta: Record<string, ProjectMeta> = {}, plugins: Plugin[] = []): Section[] {
  const out: Section[] = [];
  for (const [layer, label] of LAYERS) {
    const list = items.filter((i) => i.layer === layer);
    if (list.length) out.push({ key: `layer:${layer}`, label, groups: byKind(list, items, plugins) });
  }
  const orphans = items.filter((i) => i.layer === "plugin" && !i.fromPlugin);
  if (orphans.length) out.push({ key: "layer:plugin", label: "Plugin files", group: "Plugins", groups: byKind(orphans) });
  out.push(...pluginSections(items, plugins, meta));
  const lab = (p: string) => meta[p]?.label;
  const order = [...new Set([...projects, ...items.flatMap((i) => (i.project ? [i.project] : [])), ...missing])].filter((p) => !meta[p]?.hidden);
  // a label group sits where its first project is; unlabelled last. The sort is stable, so order holds inside a group.
  const rank = (p: string) => (lab(p) ? order.findIndex((q) => lab(q) === lab(p)) : Infinity);
  const all = [...order].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) < rank(b) ? -1 : 1));
  const names = all.map((p) => projectName(meta, p));
  const grouped = all.some(lab);
  all.forEach((p, x) => {
    const clash = names.indexOf(names[x]) !== names.lastIndexOf(names[x]);
    // without a heading of their own, projects would read as part of the plugin list above
    const group = lab(p) ?? (grouped ? "Other" : plugins.length ? "Projects" : undefined);
    out.push({
      key: `project:${p}`,
      label: clash ? `${names[x]} (${parent(p)})` : names[x],
      ...(group && { group }),
      ...(missing.includes(p) ? { note: "Missing" } : {}),
      groups: missing.includes(p) ? byKind(items.filter((i) => i.project === p)) : projectGroups(items, p, plugins),
    });
  });
  return out;
}
