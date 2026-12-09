# Global plugin toggle

- **Intent:** a plugin cannot be turned off for the user. The `Plugins > Installed` sections open nothing, and `Global > Plugins` lists only plugins that already have an `enabledPlugins` entry in `~/.claude/settings.json`. A plugin that is on without one (claude.ai synced, built-in, on by default) has no item, so no Disable button.
- **Goals:** every plugin installed at user scope appears in `Global > Plugins` with its on/off state; its inspector offers Disable when on and Enable when off; the action runs `claude plugin <action> --scope user`; a plugin set by managed settings shows the lock callout and offers nothing.
- **Non-goals:** a toggle on the `Plugins > Installed` section header; changing how a project's own toggle works; install and uninstall (they already exist on the `enabledPlugins` entry).
- **Anti-goals:** a write that bypasses the CLI route; a global toggle that also writes any project file; the "Apply to the whole project" checkbox appearing on a global state.
- **Constraints:** no new component, token or interaction pattern; all I/O through `Host`; history entry recorded by the existing CLI route (`cli()` in `src/lib/actions.ts`).

## Root cause

`route()` in `src/lib/actions.ts` sends `plugin-state` items to the CLI only when they have a `project`. `pluginStateItems` in `src/lib/scan/plugin-state.ts` builds them only per project. The user-scope on/off state therefore exists nowhere as an item, and the only global item is the raw `enabledPlugins` entry, which exists only when the key is in `settings.json`.

## Approaches

- **A global `plugin-state` item per user-installed plugin** (picked): mirrors the per-project state, reuses the CLI route and the inspector as they are. The CLI already reports the resolved state (`Plugin.enabled`: managed, then global, then default) and accepts `<name>@synced` ids.
- **Offer Disable on the `enabledPlugins` entry only:** a plugin with no entry still has nothing to click. Rejected, it leaves the reported case broken.
- **Write `enabledPlugins` ourselves with `writeJsonKey`:** skips the CLI's dependency and organization checks. Rejected, the CLI route exists for this.

## Design

### Item

`pluginStateItems` also emits, for each plugin without `projects`:

- `kind: "plugin-state"`, `layer: "global"`, no `project`, `file: <home>/.claude/settings.json`.
- id `global::<file>#enabledPlugins.<id>:plugin-state:<id>`.
- `value: { enabled, locked? }`. `enabled` is `Plugin.enabled`. `locked` is "Set by your organization" when a managed entry names the plugin.
- `disabled: true` when off.

Plugins installed only for projects (`projects` set) get no global item.

### Actions

- `route()`: a `plugin-state` routes when its value is an object and it has a `project` or its layer is `global`.
- `availableActions`: with `wholeProject` and no `project`, a global plugin state offers nothing; otherwise the opposite of its state. Locked offers nothing.
- `runAction`: scope `user` and no cwd for a global state, `local` and the project as cwd for a project state. The id must match the `name@marketplace` pattern.
- The CLI exits 1 when the plugin is already in the requested state, so the offered action always follows the current state.

### Tree

- `Global > Plugins` lists one row per global state item (name without marketplace, detail `off` / `claude.ai` / `built-in` as in a project), opening the state. `def` is the deciding entry: the managed one, else the `settings.json` one.
- Global `enabledPlugins` entries with no state row (not installed, `remote-settings.json`, `settings.local.json`) stay listed as now.
- `definitionOf` returns that entry for a global state, so the inspector's "Defined in" link works. When no entry exists, "Defined in" is absent.

### Inspector

No change. Buttons come from `availableActions`, the callout from `locked`, "Defined in" from `definitionOf`. The checkbox shows only when `availableActions(item, true)` is non-empty, which a global state never is.

## Failure handling

- CLI missing, times out or fails: the existing `cli()` messages reach the notice.
- Plugin required by another plugin or by the organization: the CLI's own error is shown as is.

## Docs

`DESIGN.md`: the State toggle bullet says a global plugin state toggles at user scope with no whole-project checkbox; the Tree row bullet says a Global plugin row opens that state.
