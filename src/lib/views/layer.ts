import type { IconName } from "../../components/Icon.svelte";
import { SYNCED_SKILL, type Item } from "../scan/model";
import type { Layer } from "../scan/tracked";

export type LayerKey = Layer | "claude-ai";
export type Mark = { key: LayerKey; letter?: string; icon?: IconName; label: string; token: string };

const MARKS: Record<LayerKey, Omit<Mark, "key">> = {
  managed: { letter: "M", label: "Managed", token: "--layer-managed" },
  desktop: { letter: "D", label: "Claude Desktop", token: "--layer-desktop" },
  global: { letter: "G", label: "Global", token: "--layer-global" },
  "project-shared": { letter: "P", label: "Project", token: "--layer-project" },
  "project-local": { letter: "L", label: "Project local", token: "--layer-local" },
  plugin: { icon: "plug", label: "Plugin", token: "--layer-plugin" },
  "claude-ai": { icon: "cloud", label: "claude.ai", token: "--layer-claude-ai" },
};

export const layerMark = (key: LayerKey): Mark => ({ key, ...MARKS[key] });

export const mixesLayers = (rows: { layer?: LayerKey }[]): boolean =>
  new Set(rows.map((r) => r.layer).filter(Boolean)).size > 1;

export const itemLayer = (i: Item): LayerKey =>
  (i.kind === "skill" && i.name.startsWith(SYNCED_SKILL)) || i.keyPath?.[0] === "claudeAiMcpEverConnected" ? "claude-ai" : i.layer;

export const markFor = (items: Item[], file: string): LayerKey | undefined => {
  const i = items.find((x) => x.file === file);
  return i && itemLayer(i);
};
