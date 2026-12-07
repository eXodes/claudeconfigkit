# Home tree: one node per plugin

## Intent

The Home tree's Plugins section is confusing and incomplete. It pools every plugin's components into one list per kind, keeps the on/off state somewhere else (Global, Plugins, and only for ids named in `enabledPlugins`), and drops several plugins entirely. The user should see every plugin Claude Code knows about, once, with whether it is on, who decided that, and what it provides.

## Goals

- Every plugin `claude plugin list --json` reports appears in the tree, once per id.
- Each plugin shows whether it is on or off, and who decided it.
- Each plugin's skills, agents, commands, hooks and MCP servers sit under it, including ones declared at custom paths.

## Non-goals

- Enabling, disabling, installing or removing plugins.
- An inspector page for a plugin node.
- A per-project merged view (the Map's project lens covers it).

## Anti-goals

- Showing a state that differs from what Claude Code would do.
- File paths as the "who decided" text.

## Constraints

- Read only. `write.ts`, `actions.ts`, `history/` and `platform/host.ts` do not change.
- All I/O goes through `Host`.
- Nothing new reaches Claude.
- Plugin files are untrusted: a component path must resolve inside its plugin root.

## How Claude Code consolidates plugins

| Source | Registered in | Id |
|---|---|---|
| Marketplace | `~/.claude/plugins/installed_plugins.json` (scope `user`, `project` or `local`, plus `projectPath`) | `name@marketplace` |
| Synced from claude.ai | folders under `~/.claude/plugins/synced/<account>/`, no install record | `<plugin.json name>@synced` |
| Builtin | inside the CLI binary | `name@builtin` |

`enabledPlugins` merges per id: user < project < local < managed. With no entry, a marketplace plugin is off; synced and builtin plugins follow their own default (on unless declared otherwise). `claude plugin list --json` returns the merged result for the folder it runs in.

## Why plugins are missing today

- Synced folders holding `.claude-plugin/marketplace.json` are skipped. Some are real plugins shipped as a whole repository checkout.
- Only default component paths are read. A `plugin.json` such as `"skills": ["./refactoring-ui"]` yields nothing.
- Builtins are never listed.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | CLI list, then read each `installPath` for components; read files when the CLI is unavailable | Authoritative and includes builtins; costs a subprocess (~0.8s) |
| B | Files only, re-implementing the merge | No subprocess; no builtins; can drift from Claude Code |
| C | CLI only | Shows no components |

The user chose A, and chose "one node per plugin" over keeping the lists grouped by kind, or folding plugins into each scope.

## Design

### What the user sees

```text
Plugins
▾ INSTALLED
  ▸ caveman          caveman · global
  ▸ ck               cavekit · edda only
  ▸ superpowers      synced · default
  ▸ stripe           off · synced · global
▾ BUILT-IN
  ▸ easel            on
  ▸ you-should-know  off
```

- One `Plugins` heading, like `Projects`, holding two collapsible sections: `Installed` (marketplace and synced) and `Built-in`. One collapsible row per plugin inside them.
- In both sections, plugins that are on come first and those that are off last; off rows are dimmed and say `off`.
- Within `Installed`, each of those halves is ordered by who decided (`managed`, `global`, project only, `default`), then by name. `Built-in` is ordered by name.
- A row's title is the plugin name: no `@source`, and no `cc-plugin-` on built-ins.
- Grey text is `<source> · <who decided>` (prefixed `off ·` when off), where source is `synced` or the marketplace name without a trailing `-marketplace`. Built-ins show `on` or `off`, plus the decider when a setting names them.

- A plugin with no readable components says "No components".
- Items inside drop the repeated plugin id from their detail text.
- The Global, Plugins list of `enabledPlugins` entries stays: it is the editable setting.
- Projects without a label of their own are headed `Projects`, so they do not read as plugins.
- The grey text is muted rather than warning-coloured, and plugin names are not upper-cased.

Approaches for the ordering: grouping by state (chosen: what runs is on top), groups by source (shows where to manage, hides what is active), or one reordered list (smallest, no headings).

### Who decided

The highest source that names the id: `managed`, else `global`. With none: `builtin` for builtins, else `default`.

A plugin installed for one project (scope `project` or `local` with a `projectPath`) takes its state from that project: the CLI run in that folder. Its label is `<project name> only`.

### Plugin list

New `src/lib/scan/plugins.ts`, returning id, source, enabled, install path and, for project-only installs, the projects and those where it is on.

- Runs `claude plugin list --json` from the home folder, then once in each distinct `projectPath` that still exists. Binary from `claudeBin`; every call has a timeout.
- Fallback when the binary is missing, the call fails or the output is not the expected JSON: `installed_plugins.json` plus every synced folder that has a `plugin.json` name, marketplace checkouts included. State comes from `enabledPlugins`, else the source default. Builtins are absent.

### Components

`buildModel` reads components for each listed plugin with an install path, replacing both the `installed_plugins.json` walk and the synced-folder walk. `installed_plugins.json` stays tracked for history.

`plugin.json` component keys follow the [manifest reference](https://code.claude.com/docs/en/plugins/manifest-reference#fields). `skills` paths add to `skills/`; each is a folder of `<name>/SKILL.md` or a folder holding `SKILL.md`. `commands` paths (`.md` files or folders of them) replace `commands/`. `agents` paths (`.md` files only) replace `agents/`. `hooks` and `mcpServers` take a path, an inline object, or a list of either, and load together with their default files. A file reached twice counts once.

A component is shown disabled when its plugin is off, and the missing-hook-script check skips it. A synced plugin whose `plugin.json` does not parse is reported as invalid JSON.

### One state everywhere

The Home tree, the Map and each project's "MCP access" read the same plugin state. None derives its own. A plugin installed only for a project gives its MCP servers to that project and no other. A project's own `enabledPlugins` entry still overrides the user-level state inside that project. On the all-projects Map, each project's edge shows that project's state, an off plugin and its servers are drawn as off, and neither counts as a conflict.

### Several install records for one id (builder call)

One node. A user-scope record wins for state, label and components. With only project records, the label lists the projects (`edda, other only`), the node is on if it is on in any of them, and components come from the first record that is on.

### Freshness (builder call)

The scan repeats every few seconds and user writes wait on it, so CLI results are cached. There is no manual rescan control. The list is read at app start, again when `installed_plugins.json`, the synced `manifest.json` or any `enabledPlugins` value changes, and again after a minute if the CLI failed.

### Ask Claude (builder call)

Newly found components reach Ask Claude's tools like other plugin items do today, through the same redaction. No new kind of data.

## Left to the builder

Internal names and signatures, timeout value, how the plugin list travels from the scan to the tree.

## Success

Home lists every plugin the CLI reports on this machine. `artifact-apps`, `refactoring-ui` and `refactoring-guru` show their skills. `ck` sits under `Installed` and reads `cavekit · edda only`. `npm run check`, `npx vitest run` and `npx vite build` pass.

## Known gaps

- The `plugin-unused` check still reads raw `enabledPlugins` values, not the shared state.
- The file fallback ignores `syncClaudeAiPlugins` and `managed-settings.d`, and lists every account folder.
- The object form of `commands` is not read.
- Two plugins sharing one install folder: the second one's components are dropped.
- A plugin off by default but on in one project gets no missing-hook-script warning.
