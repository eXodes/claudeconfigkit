import { PAGES, type Page } from "../router.svelte";
import { KIND_LABEL, type Item } from "../scan/model";
import type { IconName } from "../../components/Icon.svelte";

export type QuickResult =
  | { kind: "page"; page: Page; label: string }
  | { kind: "item"; id: string; label: string; detail: string };

export const PAGE_LABEL: Record<Page, string> = {
  home: "Home",
  map: "Map",
  effective: "Effective",
  timeline: "Timeline",
  ask: "Ask Claude",
  preferences: "Preferences",
};

export const PAGE_ICON: Record<Page, IconName> = {
  home: "home",
  map: "map",
  effective: "table",
  timeline: "clock",
  ask: "sparkle",
  preferences: "gear",
};

export function quickResults(allItems: Item[], query: string, limit = 30, hidden: string[] = []): QuickResult[] {
  // skill states are left out: there is one per skill per project
  const items = allItems.filter((i) => i.kind !== "skill-state" && (!i.project || !hidden.includes(i.project)));
  const q = query.trim().toLowerCase();
  const pages = PAGES.filter((p) => PAGE_LABEL[p].toLowerCase().includes(q)).map(
    (page): QuickResult => ({ kind: "page", page, label: PAGE_LABEL[page] }),
  );
  if (!q) return pages.slice(0, limit);
  // lazy: plain substring match, swap in fuzzy scoring if users want typo tolerance
  const byName = items.filter((i) => i.name.toLowerCase().includes(q));
  const byFile = items.filter((i) => !i.name.toLowerCase().includes(q) && i.file.toLowerCase().includes(q));
  const hits = [...byName, ...byFile].map(
    (i): QuickResult => ({ kind: "item", id: i.id, label: i.name, detail: `${KIND_LABEL[i.kind]} · ${i.file}` }),
  );
  return [...pages, ...hits].slice(0, limit);
}
