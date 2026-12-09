import type { Item } from "../scan/model";
import { managedEntry } from "../scan/plugins";
import { CODE, cellState, effective, type Column } from "./effective";
import type { LayerKey } from "./layer";

export type LayerState = "applies" | "beaten" | "neutral" | "unset";
export type LayerRow = { layer: LayerKey; state: LayerState; value?: unknown; itemId?: string };

export function layerRows(items: Item[], item: Item): LayerRow[] | undefined {
  if (item.kind !== "setting" || item.error || (item.layer !== "project-shared" && item.layer !== "project-local")) return;
  const key = `setting:${item.name}`;
  const managed = managedEntry(items.filter((i) => i.kind === "setting" && i.name === item.name && !i.error));
  const row = effective(items, item.project!).find((r) => r.key === key);
  const at = (col: Column): LayerRow => {
    const cell = row?.cells[col];
    const state = row ? cellState(row, col) : "empty";
    return cell && state !== "empty" ? { layer: col, state, value: cell.value, itemId: cell.itemId } : { layer: col, state: "unset" };
  };
  return [
    managed ? { layer: "managed", state: "applies", value: managed.value, itemId: managed.id } : { layer: "managed", state: "unset" },
    ...CODE.map(at),
    ...(row?.cells.desktop ? [at("desktop")] : []),
  ];
}
