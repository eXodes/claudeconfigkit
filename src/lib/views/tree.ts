import type { Item, Kind } from "../scan/model";
import { decidedBy, type Plugin } from "../scan/plugins";
import { baseName, projectName, type ProjectMeta } from "../scan/projects";

export type Row = { key: string; name: string; item?: Item; def?: Item; detail: string; off: boolean };
export type Group = { label: string; items: Row[] };
export type Section = { key: string; label: string; note?: string; group?: string; off?: boolean; sections?: Section[]; groups: Group[] };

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

const parent = (p: string) => p.slice(0, p.lastIndexOf("/")) || "/";

const dupes = (list: Item[]) => new Set(list.map((i) => i.name).filter((n, x, a) => a.indexOf(n) !== x));

const row = (i: Item, dup: Set<string>): Row => ({
  key: i.id,
  name: i.name,
  item: i,
  detail: [i.detail ?? (dup.has(i.name) ? baseName(i.file) : ""), i.layer === "project-local" && i.kind !== "mcp-state" ? "local" : "", i.disabled ? "disabled" : "", i.error ? "error" : ""]
    .filter(Boolean)
    .join(" · "),
  off: !!i.disabled,
});

const byKind = (list: Item[]): Group[] =>
  KINDS.map(([k, label]) => {
    const of = list.filter((i) => i.kind === k);
    const dup = dupes(of);
    return { label, items: of.map((i) => row(i, dup)) };
  }).filter((g) => g.items.length);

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
    if (list.length) out.push({ key: `layer:${layer}`, label, groups: byKind(list) });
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
      groups: byKind(items.filter((i) => i.project === p)),
    });
  });
  return out;
}
