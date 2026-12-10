import type { Item, Kind } from "../scan/model";
import { isManaged } from "../scan/plugins";
import { RULES, SETTING_RULES } from "../relationships";
import { fullText } from "./format";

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
export const CODE = RULES.settings.order.filter((l): l is Column => l !== "managed" && l !== "desktop");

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

export const mergeable = (values: unknown[]): boolean => values.every(Array.isArray) || values.every(isObj);

// A key where the strictest value wins takes part from every layer, so no single layer is the winner.
function modeOf(r: Row): Row["mode"] {
  const key = r.key.slice("setting:".length);
  if (r.kind === "hook" || r.kind === "memory" || (r.kind === "setting" && SETTING_RULES.noSingleWinner.has(key))) return "all";
  const values = CODE.flatMap((c) => (r.cells[c] ? [r.cells[c].value] : []));
  const whole = r.kind !== "setting" || SETTING_RULES.whole.has(key);
  return !whole && mergeable(values) ? "merge" : "override";
}

export type CellState = "applies" | "beaten" | "neutral" | "empty";

export function cellState(r: Row, col: Column): CellState {
  if (!r.cells[col]) return "empty";
  if (r.contributes.includes(col)) return "applies";
  return col === "desktop" ? "neutral" : "beaten";
}

/** One line of a row's pretty-printed value; no `layer` means structure of a merged container. */
export type OwnedLine = { text: string; layer?: Column; lost?: boolean };

// A whole value from one layer is a leaf; it opens into a container only when another layer merges into it.
// `lost` holds the values this node beat, rendered struck just above it.
type Node = { lost: Node[]; layer?: Column; v?: unknown; kids?: Map<string, Node>; arr?: boolean };

const leaf = (v: unknown, layer: Column, lost: Node[] = []): Node => ({ v, layer, lost });

function open(n: Node): Node {
  if (n.kids) return n;
  const arr = Array.isArray(n.v);
  const entries: [string, unknown][] = arr ? (n.v as unknown[]).map((x) => [stable(x), x]) : Object.entries(n.v as object);
  return { lost: n.lost, layer: n.layer, arr, kids: new Map(entries.map(([k, x]) => [k, leaf(x, n.layer!)])) };
}

// Every beaten value is kept, lowest first; render drops the ones equal to the final winner.
const beat = (n: Node, v: unknown, layer: Column): Node => leaf(v, layer, [...n.lost, { ...n, lost: [] }]);

// Mirrors `layer()`: arrays union by `stable()` keeping first position and the higher owner, objects recurse, else higher wins.
function merge(n: Node, v: unknown, layer: Column): Node {
  if (Array.isArray(v) && (n.kids ? n.arr : Array.isArray(n.v))) {
    const o = open(n);
    for (const x of v) o.kids!.set(stable(x), leaf(x, layer));
    return o;
  }
  if (isObj(v) && (n.kids ? !n.arr : isObj(n.v))) {
    const o = open(n);
    for (const [k, x] of Object.entries(v)) {
      const old = o.kids!.get(k);
      o.kids!.set(k, old ? merge(old, x, layer) : leaf(x, layer));
    }
    return o;
  }
  return beat(n, v, layer);
}

function render(n: Node, pad: string, head: string, comma: string, lost: boolean): OwnedLine[] {
  const line = (text: string, layer?: Column): OwnedLine => ({ text, ...(layer && { layer }), ...(lost && { lost }) });
  const out = n.lost
    .filter((b) => n.kids || b.kids || stable(b.v) !== stable(n.v))
    .flatMap((b) => render(b, pad, head, comma, true));
  if (n.kids) {
    const [o, c] = n.arr ? "[]" : "{}";
    // a merged container's braces are plain, but struck ones name the layer that first set it
    const brace = lost ? n.layer : undefined;
    if (!n.kids.size) return [...out, line(pad + head + o + c + comma, brace)];
    const kids = [...n.kids].flatMap(([k, kid], i, all) =>
      render(kid, pad + "  ", n.arr ? "" : `${JSON.stringify(k)}: `, i < all.length - 1 ? "," : "", lost),
    );
    return [...out, line(pad + head + o, brace), ...kids, line(pad + c + comma, brace)];
  }
  // a top-level string shows raw like the table does; an empty one would be an empty row, so it shows quoted
  const text = !pad && n.v !== "" ? fullText(n.v) : (JSON.stringify(n.v, null, 2) ?? "undefined");
  const lines = text.split("\n");
  return [...out, ...lines.map((t, i) => line((i ? pad : pad + head) + t + (i === lines.length - 1 ? comma : ""), n.layer))];
}

export function ownedLines(r: Row): OwnedLine[] {
  const top = (n: Node, lost = false) => render(n, "", "", "", lost);
  const nodes = CODE.filter((c) => r.cells[c]).reverse().map((c) => leaf(r.cells[c]!.value, c));
  if (!nodes.length) return r.cells.desktop ? top(leaf(r.cells.desktop.value, "desktop")) : [];
  if (r.mode === "all") return nodes.flatMap((n) => top(n));
  if (r.managed && r.mode === "override") return nodes.flatMap((n) => top(n, true));
  return top(nodes.reduce((acc, n) => (r.mode === "merge" ? merge : beat)(acc, n.v, n.layer!)));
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
