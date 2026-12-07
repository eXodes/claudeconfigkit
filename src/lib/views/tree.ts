import type { Item, Kind } from "../scan/model";
import { decidedBy, type Plugin } from "../scan/plugins";
import { baseName, projectName, type ProjectMeta } from "../scan/projects";

export type Group = { label: string; items: Item[] };
export type Section = { key: string; label: string; note?: string; group?: string; sub?: string; groups: Group[] };

const KINDS: [Kind, string][] = [
  ["setting", "Settings"],
  ["hook", "Hooks"],
  ["mcp", "MCP servers"],
  ["mcp-state", "MCP access"],
  ["plugin", "Plugins"],
  ["agent", "Agents"],
  ["skill", "Skills"],
  ["command", "Commands"],
  ["memory", "CLAUDE.md"],
  ["extension", "Extensions"],
];
const LAYERS = [["desktop", "Desktop"], ["global", "Global"], ["managed", "Managed"]] as const;

export { baseName };
const parent = (p: string) => p.slice(0, p.lastIndexOf("/")) || "/";

const byKind = (list: Item[]): Group[] =>
  KINDS.map(([k, label]) => ({ label, items: list.filter((i) => i.kind === k) })).filter((g) => g.items.length);

const PLUGIN_STATES = ["On", "Off", "Built-in"];

function pluginSections(items: Item[], plugins: Plugin[], meta: Record<string, ProjectMeta>): Section[] {
  const rows = plugins.map((p) => {
    const by = decidedBy(p, items, (x) => projectName(meta, x));
    const builtin = p.source === "builtin";
    const state = p.enabled ? "on" : "off";
    const at = p.id.lastIndexOf("@");
    const name = p.id.slice(0, at).replace(builtin ? /^cc-plugin-/ : "", "");
    const source = p.id.slice(at + 1).replace(/-marketplace$/, "");
    const group = builtin ? 2 : p.enabled ? 0 : 1;
    // built-ins have no deciding order worth showing, so on comes first there
    const rank = builtin ? Number(!p.enabled) : by === "managed" ? 0 : by === "global" ? 1 : by === "default" ? 3 : 2;
    const note = builtin ? (by === "builtin" ? state : `${state} · ${by}`) : `${source} · ${by}`;
    const section = { key: `plugin:${p.id}`, label: name, group: "Plugins", sub: PLUGIN_STATES[group], note, groups: byKind(items.filter((i) => i.fromPlugin === p.id)) };
    return { group, rank, section };
  });
  return rows.sort((a, b) => a.group - b.group || a.rank - b.rank || a.section.label.localeCompare(b.section.label)).map((r) => r.section);
}

export function treeSections(items: Item[], projects: string[], missing: string[], meta: Record<string, ProjectMeta> = {}, plugins: Plugin[] = []): Section[] {
  const out: Section[] = [];
  for (const [layer, label] of LAYERS) {
    const list = items.filter((i) => i.layer === layer);
    if (list.length) out.push({ key: `layer:${layer}`, label, groups: byKind(list) });
  }
  const orphans = items.filter((i) => i.layer === "plugin" && !i.fromPlugin);
  if (orphans.length) out.push({ key: "layer:plugin", label: "Plugin files", group: "Plugins", groups: byKind(orphans) });
  // after the ownerless files, which would otherwise read as part of the last sub-heading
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
      groups: byKind(items.filter((i) => i.project === p)),
    });
  });
  return out;
}
