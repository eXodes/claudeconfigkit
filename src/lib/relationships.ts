import type { Kind } from "./scan/model";
import type { LayerKey } from "./views/layer";

export type RelKind = "settings" | "memory" | "mcp" | "plugins" | "skills" | "agents" | "commands" | "hooks";
export type Mode = "override" | "merge" | "all";
// For mode "all" the order is the load order and is only displayed.
export type Rule = { order: LayerKey[]; mode: Mode; namespaced?: boolean };

export const RULES: Record<RelKind, Rule> = {
  settings: { order: ["managed", "project-local", "project-shared", "global"], mode: "merge" },
  memory: { order: ["managed", "global", "project-shared", "project-local"], mode: "all" },
  mcp: { order: ["managed", "project-local", "project-shared", "global", "plugin", "claude-ai"], mode: "override" },
  plugins: { order: ["managed", "project-local", "project-shared", "global"], mode: "override" },
  skills: { order: ["managed", "global", "project-shared"], mode: "override", namespaced: true },
  agents: { order: ["managed", "project-shared", "global", "plugin"], mode: "override" },
  commands: { order: ["managed", "global", "project-shared"], mode: "override", namespaced: true },
  hooks: { order: ["managed", "project-local", "project-shared", "global"], mode: "all" },
};

const KINDS: Partial<Record<Kind, RelKind>> = {
  setting: "settings", memory: "memory", mcp: "mcp", plugin: "plugins",
  skill: "skills", agent: "agents", command: "commands", hook: "hooks",
};

export const relKind = (k: Kind): RelKind | undefined => KINDS[k];

export const SETTING_RULES: { whole: ReadonlySet<string>; noSingleWinner: ReadonlyMap<string, string> } = {
  // Claude Code takes these whole from the closest file instead of merging them.
  whole: new Set(["fallbackModel", "modelPicker"]),
  noSingleWinner: new Map([
    ["disableClaudeAiConnectors", "The strictest value wins, even from a lower source."],
    ["permissions.blockReadsOutsideWorkingDirectories", "The strictest value wins, even from a lower source."],
    ["permissions.blockWritesOutsideWorkingDirectories", "The strictest value wins, even from a lower source."],
    ["permissions.denyInsteadOfPrompting", "The strictest value wins, even from a lower source."],
    ["crossSessionInbound", "The strictest value wins, even from a lower source."],
    ["maxEffortLevel", "The lowest cap wins, even from a lower source."],
    ["availableModels", "The strictest value wins, even from a lower source."],
    ["modelPicker", "Files in a repository are ignored; only managed, --settings and user count."],
    ["permissions.defaultMode", "The values auto and bypassPermissions never apply from a repository file."],
  ]),
};

export const rank = (kind: RelKind, layer: LayerKey): number => RULES[kind].order.indexOf(layer);
