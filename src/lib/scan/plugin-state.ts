import type { Item } from "./model";
import { pluginOn, type Plugin } from "./plugins";

export type PluginState = { enabled: boolean; locked?: string };

// Whether each plugin that can apply to a project is on there. A toggle is written to the project's local settings.
export function pluginStateItems(items: Item[], projects: string[], plugins: Plugin[]): Item[] {
  const live = items.filter((i) => !i.error);
  const managed = new Set(live.filter((i) => i.kind === "plugin" && i.layer === "managed").map((i) => i.name));
  return projects.flatMap((p) => {
    const file = `${p}/.claude/settings.local.json`;
    return plugins
      .filter((x) => !x.projects || x.projects.includes(p))
      .map((x): Item => {
        const enabled = pluginOn(x, live, p);
        return {
          id: `project-local:${p}:${file}#enabledPlugins.${x.id}:plugin-state:${x.id}`,
          kind: "plugin-state", name: x.id, layer: "project-local", project: p, file,
          value: { enabled, ...(managed.has(x.id) ? { locked: "Set by your organization" } : {}) } satisfies PluginState,
          readonly: false, ...(enabled ? {} : { disabled: true }),
        };
      });
  });
}
