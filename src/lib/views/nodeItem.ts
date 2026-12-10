import type { Item } from "../scan/model";
import { rank, type RelKind } from "../relationships";
import { columnOf } from "./graph";
import { clashes, placeOf } from "./relations";

// The first item behind a Map node, using the same project filter the graph applies.
// For an entry that is the item of the closest source, so the one that applies when there is a winner.
export function representative(items: Item[], nodeId: string, project?: string): Item | undefined {
  const pool = items.filter((i) => !i.error && (!project || !i.project || i.project === project));
  const [type, head, ...rest] = nodeId.split(":");
  const tail = rest.join(":");
  // the claude.ai source also stands for the plugins synced from there
  if (type === "src")
    return pool.find((i) => (placeOf(i)?.layer ?? i.layer) === head && (!tail || i.project === tail)) ?? (head === "claude-ai" ? pool.find((i) => i.fromPlugin?.endsWith("@synced")) : undefined);
  const provided = (plugin: string, col?: string) =>
    pool.find((i) => { const p = placeOf(i); return p?.layer === "plugin" && i.fromPlugin === plugin && (!col || columnOf(p.kind) === col); });
  // the plugin id itself may hold a colon, so the column is whatever follows the last one
  if (type === "fold") { const at = nodeId.lastIndexOf(":"); return provided(nodeId.slice(5, at), nodeId.slice(at + 1)); }
  if (type !== "entry") return undefined;
  const order = (i: Item) => {
    const r = rank(head as RelKind, placeOf(i)!.layer);
    return r < 0 ? Infinity : r;
  };
  const clash = clashes(items);
  const found = pool
    .filter((i) => { const p = placeOf(i, clash); return p?.kind === head && p.key === tail; })
    .sort((a, b) => order(a) - order(b))[0];
  // a plugin that no settings file names is still behind what it provides
  return found ?? (head === "plugins" ? provided(tail) : undefined);
}
