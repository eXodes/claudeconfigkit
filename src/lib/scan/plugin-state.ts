import type { Item } from "./model";
import { isManaged, pluginOn, type Plugin } from "./plugins";

export type PluginState = { enabled: boolean; locked?: string };

// Whether each plugin that can apply to a project is on there. A toggle is written to the project's local settings,
// which in the home folder are also read outside any project.
export function pluginStateItems(items: Item[], projects: string[], plugins: Plugin[], home: string): Item[] {
  const live = items.filter((i) => !i.error);
  const managed = new Set(live.filter((i) => i.kind === "plugin" && isManaged(i)).map((i) => i.name));
  const perProject = projects.flatMap((p) => {
    const file = `${p}/.claude/settings.local.json`;
    return plugins
      .filter((x) => !x.projects || x.projects.includes(p))
      .map((x): Item => {
        const enabled = pluginOn(x, live, p);
        const locked = managed.has(x.id) ? "Set by your organization" : p === home ? "The home folder's local settings are not a per-project override" : undefined;
        return {
          id: `project-local:${p}:${file}#enabledPlugins.${x.id}:plugin-state:${x.id}`,
          kind: "plugin-state", name: x.id, layer: "project-local", project: p, file,
          value: { enabled, ...(locked ? { locked } : {}) } satisfies PluginState,
          readonly: false, ...(enabled ? {} : { disabled: true }),
        };
      });
  });
  const file = `${home}/.claude/settings.json`;
  const global = plugins.filter((x) => !x.projects).map((x): Item => ({
    id: `global::${file}#enabledPlugins.${x.id}:plugin-state:${x.id}`,
    kind: "plugin-state", name: x.id, layer: "global", file,
    value: { enabled: x.enabled, ...(managed.has(x.id) ? { locked: "Set by your organization" } : {}) } satisfies PluginState,
    readonly: false, ...(x.enabled ? {} : { disabled: true }),
  }));
  return [...perProject, ...global];
}
