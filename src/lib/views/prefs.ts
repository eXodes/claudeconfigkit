import { getAt } from "../json/keypath";
import type { Item } from "../scan/model";
import { projectName, type ProjectMeta } from "../scan/projects";
import { effective, type Column, type Row } from "./effective";
import type { LayerKey } from "./layer";

export type Target = { layer: "global" } | { layer: "project-shared" | "project-local"; project: string };

const RANK: Column[] = ["project-local", "project-shared", "global"];

export function layerFile(home: string, t: Target): string {
  if (t.layer === "global") return `${home}/.claude/settings.json`;
  return `${t.project}/.claude/settings${t.layer === "project-local" ? ".local" : ""}.json`;
}

type Meta = Record<string, ProjectMeta>;

export const targetLabel = (t: Target, meta: Meta = {}) => (t.layer === "global" ? "Global" : `${projectName(meta, t.project)} (${t.layer === "project-local" ? "local" : "shared"})`);

export function targets(projects: string[], meta: Meta = {}): { id: string; label: string; target: Target }[] {
  const all: Target[] = [
    { layer: "global" },
    ...projects.flatMap((project): Target[] => [
      { layer: "project-shared", project },
      { layer: "project-local", project },
    ]),
  ];
  return all.map((t) => ({ id: t.layer === "global" ? "global" : `${t.layer}:${t.project}`, label: targetLabel(t, meta), target: t }));
}

export type Override = { layer: LayerKey; label: string };

// Layers above the target that set this key, highest first.
// rows caches effective() per project; it is computed on demand when absent.
export function overriddenBy(items: Item[], t: Target, keyPath: string[], projects: string[], rows?: Map<string, Row[]>, meta: Meta = {}): Override[] {
  const [key, ...rest] = keyPath;
  const sets = (v: unknown) => getAt(v, rest) !== undefined;
  const out: Override[] = [];
  if (items.some((i) => i.layer === "managed" && i.kind === "setting" && i.name === key && sets(i.value))) out.push({ layer: "managed", label: "Managed policy" });
  const above = RANK.slice(0, RANK.indexOf(t.layer));
  for (const p of t.layer === "global" ? projects : [t.project]) {
    const row = (rows?.get(p) ?? effective(items, p)).find((r) => r.key === `setting:${key}`);
    for (const col of above) {
      const cell = row?.cells[col];
      if (cell && sets(cell.value)) out.push({ layer: col, label: targetLabel({ layer: col as "project-local" | "project-shared", project: p }, meta) });
    }
  }
  return out;
}

export function reorder(list: string[], from: number, to: number): string[] {
  const out = [...list];
  if (from === to || !(from in out) || !(to in out)) return out;
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
}

// Empty is valid (undefined), a positive whole number parses, anything else is NaN.
export const posInt = (s: string) => (s.trim() ? (/^\d+$/.test(s.trim()) && Number(s) > 0 ? Number(s) : NaN) : undefined);

export type PrefField = "drift" | "age" | "entries" | "model" | "patterns";

export function prefProblems(d: { drift: string; age: string; entries: string; model: string; patterns: string }): Partial<Record<PrefField, string>> {
  const out: Partial<Record<PrefField, string>> = {};
  const secs = Number(d.drift);
  if (!Number.isFinite(secs) || secs < 2) out.drift = "Check for changes every 2 seconds or more";
  if (Number.isNaN(posInt(d.age))) out.age = "Use a whole number of days";
  if (Number.isNaN(posInt(d.entries))) out.entries = "Use a whole number of entries";
  if (/["\n]/.test(d.model.trim())) out.model = "Model names cannot contain quotes";
  for (const p of d.patterns.split("\n").filter((x) => x.trim()))
    try {
      new RegExp(p.trim(), "i");
    } catch {
      out.patterns = `Not a valid pattern: ${p.trim()}`;
      break;
    }
  return out;
}

export type PrefTab = { id: "claude" | "projects" | "app"; label: string };

export const PREF_TABS: readonly PrefTab[] = [
  { id: "claude", label: "Claude Code" },
  { id: "projects", label: "Projects" },
  { id: "app", label: "App" },
];

export const prefTab = (param?: string): PrefTab["id"] => PREF_TABS.find((t) => t.id === param)?.id ?? "claude";

const plain = /^[A-Za-z0-9][\w.\-\/\[\]]*$/;

export function setFrontmatterKey(text: string, key: string, value: string | undefined): string {
  const line = value === undefined ? null : `${key}: ${plain.test(value) ? value : JSON.stringify(value)}`;
  const lines = text.split("\n");
  const end = /^---\r?$/.test(lines[0] ?? "") ? lines.findIndex((l, i) => i > 0 && /^---\r?$/.test(l)) : -1;
  if (end < 0) return line === null ? text : `---\n${line}\n---\n${text}`;
  const re = new RegExp(`^${key}:`);
  const at = lines.findIndex((l, i) => i > 0 && i < end && re.test(l));
  if (at >= 0) {
    let stop = at + 1;
    while (stop < end && /^\s/.test(lines[stop])) stop++;
    lines.splice(at, stop - at, ...(line === null ? [] : [line]));
  } else if (line !== null) lines.splice(end, 0, line);
  return lines.join("\n");
}
