import type { Item, Kind } from "../scan/model";
import { isManaged } from "../scan/plugins";

export type Column = "desktop" | "global" | "project-shared" | "project-local";
export type Row = {
  key: string;
  kind: Kind;
  cells: Partial<Record<Column, { itemId: string; value: unknown }>>;
  mode: "override" | "merge" | "all";
  managed: boolean;
  contributes: Column[];
  winner?: Column;
  result?: unknown;
  flags: ("overridden" | "merged")[];
};

const KINDS = new Set<Kind>(["setting", "mcp", "hook", "plugin", "memory"]);
export const CODE: Column[] = ["project-local", "project-shared", "global"];
// Claude Code takes these whole from the closest file instead of merging them.
const WHOLE = new Set(["fallbackModel", "modelPicker"]);

const stable = (v: unknown): string =>
  JSON.stringify(v, (_, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : x,
  ) ?? "undefined";

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function layer(lo: unknown, hi: unknown): unknown {
  if (Array.isArray(lo) && Array.isArray(hi)) return [...new Map([...lo, ...hi].map((v) => [stable(v), v])).values()];
  if (!isObj(lo) || !isObj(hi)) return hi;
  const keys = [...new Set([...Object.keys(lo), ...Object.keys(hi)])];
  return Object.fromEntries(keys.map((k) => [k, !Object.hasOwn(hi, k) ? lo[k] : Object.hasOwn(lo, k) ? layer(lo[k], hi[k]) : hi[k]]));
}

// Desktop is a separate app, so only the Claude Code layers combine.
function resolve(r: Row): void {
  const code = CODE.filter((c) => r.cells[c]);
  const values = code.map((c) => r.cells[c]!.value);
  if (!code.length) {
    r.winner = "desktop";
    r.contributes = ["desktop"];
    r.result = r.cells.desktop!.value;
  } else if (r.mode === "override") {
    r.winner = code[0];
    r.contributes = [code[0]];
    r.result = values[0];
    if (values.some((v) => stable(v) !== stable(values[0]))) r.flags.push("overridden");
  } else {
    r.contributes = code;
    if (r.mode === "merge") r.result = values.reduceRight(layer);
    else if (code.length === 1) r.result = values[0];
    if (code.length > 1) r.flags.push("merged");
  }
}

function modeOf(r: Row): Row["mode"] {
  if (r.kind === "hook" || r.kind === "memory") return "all";
  const values = CODE.flatMap((c) => (r.cells[c] ? [r.cells[c].value] : []));
  const mergeable = r.kind === "setting" && !WHOLE.has(r.key.slice("setting:".length));
  return mergeable && (values.every(Array.isArray) || values.every(isObj)) ? "merge" : "override";
}

export type CellState = "applies" | "beaten" | "neutral" | "empty";

export function cellState(r: Row, col: Column): CellState {
  if (!r.cells[col]) return "empty";
  if (r.contributes.includes(col)) return "applies";
  return col === "desktop" ? "neutral" : "beaten";
}

export function effective(items: Item[], project: string): Row[] {
  const rows = new Map<string, Row>();
  const managed = new Set<string>();
  for (const it of items) {
    if (it.error || !KINDS.has(it.kind)) continue;
    const key = `${it.kind}:${it.name}`;
    // the layer test is for the type checker: `isManaged` also covers it
    if (it.layer === "managed" || isManaged(it)) { managed.add(key); continue; }
    if (it.layer === "plugin") continue;
    if ((it.layer === "project-shared" || it.layer === "project-local") && it.project !== project) continue;
    let r = rows.get(key);
    if (!r) rows.set(key, (r = { key, kind: it.kind, cells: {}, mode: "override", managed: false, contributes: [], flags: [] }));
    // several items can share a key within one layer (e.g. hooks with the same event); first one is shown
    r.cells[it.layer] ??= { itemId: it.id, value: it.value };
  }
  for (const r of rows.values()) {
    r.mode = modeOf(r);
    r.managed = managed.has(r.key);
    // a managed policy replaces a single value; lists, hooks and memory still add up alongside it
    if (!r.managed || r.mode !== "override") resolve(r);
  }
  return [...rows.values()].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}
