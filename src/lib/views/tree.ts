import type { Item, Kind } from "../scan/model";
import { baseName, projectName, type ProjectMeta } from "../scan/projects";

export type Group = { label: string; items: Item[] };
export type Section = { key: string; label: string; note?: string; group?: string; groups: Group[] };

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
const LAYERS = [["desktop", "Desktop"], ["global", "Global"], ["managed", "Managed"], ["plugin", "Plugins"]] as const;

export { baseName };
const parent = (p: string) => p.slice(0, p.lastIndexOf("/")) || "/";

const byKind = (list: Item[]): Group[] =>
  KINDS.map(([k, label]) => ({ label, items: list.filter((i) => i.kind === k) })).filter((g) => g.items.length);

export function treeSections(items: Item[], projects: string[], missing: string[], meta: Record<string, ProjectMeta> = {}): Section[] {
  const out: Section[] = [];
  for (const [layer, label] of LAYERS) {
    const list = items.filter((i) => i.layer === layer);
    if (list.length) out.push({ key: `layer:${layer}`, label, groups: byKind(list) });
  }
  const lab = (p: string) => meta[p]?.label;
  const order = [...new Set([...projects, ...items.flatMap((i) => (i.project ? [i.project] : [])), ...missing])].filter((p) => !meta[p]?.hidden);
  // a label group sits where its first project is; unlabelled last. The sort is stable, so order holds inside a group.
  const rank = (p: string) => (lab(p) ? order.findIndex((q) => lab(q) === lab(p)) : Infinity);
  const all = [...order].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) < rank(b) ? -1 : 1));
  const names = all.map((p) => projectName(meta, p));
  const grouped = all.some(lab);
  all.forEach((p, x) => {
    const clash = names.indexOf(names[x]) !== names.lastIndexOf(names[x]);
    const group = lab(p) ?? (grouped ? "Other" : undefined);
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
