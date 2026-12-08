# Home tree: projects show what Claude Code actually loads

## Intent

A project node in the Home tree lists only the files inside that project. In that folder, Claude Code also loads Global skills, agents, commands, hooks and CLAUDE.md, the enabled plugins (synced claude.ai plugins included), and claude.ai connectors. The node is wrong in three ways:

- Inherited items are missing.
- The Plugins group lists the project's `enabledPlugins` entries, not the plugins that are on there.
- "MCP servers" and "MCP access" overlap.

## Goals

- A project node matches what `/skills`, `/agents`, `/mcp`, `/hooks` and `/plugin` show when Claude Code runs in that folder.
- Every inherited row names its source: `global`, `managed`, `plugin <name>`, `claude.ai`.
- Plugins lists every plugin that can apply in the project; the ones off there are marked `off`.
- One "MCP servers" list per project.
- Any plugin can be turned on or off for one project, like an MCP server.
- A plugin a project names but this machine lacks can be installed from the tree.

## Non-goals

- Settings inheritance (the Effective page owns it).
- Parent-directory and nested `.claude/` discovery, `--add-dir`.
- Editing from inherited rows. They link to the original item or its state, which keeps its own edit rules.
- Writing the committed `.claude/settings.json` unless the project checkbox is ticked.
- Matching `deniedMcpServers` entries by command or URL.
- Adding marketplaces, or installing `@synced` or `@builtin` plugins.
- Moving the raw `~/.claude.json` state keys out of Settings.

## Anti-goals

- A state that disagrees with the Map lens, with the MCP toggles, or with Claude Code.

## Constraints

- Plugin and MCP state come from `pluginOn`, `decidedBy` and `mcpStateItems`. Neither is recomputed.
- `write.ts`, `history/` and `platform/host.ts` do not change. Personal plugin toggles and installs go through the `claude plugin` CLI path in `actions.ts`; project-wide toggles call `write.ts`. Both record history.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Inline: each kind lists everything the project loads, inherited rows tagged with their source | Matches the slash commands; global items repeat under every project |
| B | "Own" and "Inherited" sub-sections per project | Easy to see what a project adds; each kind sits in two places |
| C | "Show inherited" toggle in the tree header | Short by default; adds a pref and a control |

The user chose A.

For applying a plugin toggle:

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | `claude plugin enable\|disable --scope local` in the project | Reuses the CLI route; the CLI refuses organization-required plugins and handles dependencies; needs the binary |
| B | Write `settings.local.json` through safe-write | No binary; cannot tell that a plugin is required |

The user chose A.

## Design

Rules from the [features overview](https://code.claude.com/docs/en/features-overview#understand-how-features-layer).

| Kind | What the project gets | Name clash |
|---|---|---|
| Skills | own, global, managed, plugins on here | managed > global > project. The loser is struck through and says `overridden`. Plugin skills are namespaced and never clash. |
| Agents | own, global, managed, plugins on here | managed > project > global > plugin. Plugin agents are namespaced and never clash. |
| Commands | own, global, managed, plugins on here | Between commands, as skills (builder call). A skill the project loads also beats a command of the same name, at any level. Plugin components never clash. |
| Hooks | own, global, managed, plugins on here | None: hooks merge. |
| CLAUDE.md | own, global, managed | None: they add up. |
| MCP servers | the project's `mcp-state` rows | Already resolved. Detail is the origin; `connector` reads `claude.ai`. |
| Plugins | every plugin that can apply here, on or off | Detail is `global`, `default`, `managed`, `this project` or `claude.ai`, prefixed `off ·` when off. |
| Settings, Extensions | own only | |

- Components of a plugin that is off in the project are not listed.
- A missing project gets no inherited rows.
- Each plugin row is a per-project `plugin-state` item, built in the scan like `mcp-state`. Its inspector offers Enable or Disable and links to the `enabledPlugins` entry that decides it, when there is one.
- A managed entry locks the state: no button, "Set by your organization". A plugin required on claude.ai is refused by the CLI and its message is shown.
- Plugins that are off everywhere are listed too, so they can be turned on for one project (builder call). A plugin installed only for other projects is not listed, unless this project's settings name it: then it is `not installed` here.
- A `not installed` row offers Install only for an entry set to `true`: `claude plugin install --scope <project|local> -- <id>` in the project, at the scope of the file that names it. The row links to that entry, local before shared. An entry set to `false` gets no button, since installing would turn the plugin back on. `@synced` and `@builtin` ids get no button. A missing marketplace shows the CLI's message.
- MCP rows are the `mcp-state` items, so they keep the toggle and locked note. Their inspector links to the server definition, so an own server stays one click from editing.
- Hooks in `~/.claude/settings.local.json` belong to the home folder and are not inherited; hooks from `remote-settings.json` read `managed` (builder call).
- A built-in plugin reads `built-in`. A project `enabledPlugins` entry for a plugin that is not installed stays listed as `not installed` (builder call).
- A `.mcp.json` server also defined in local scope stays listed as `overridden` (builder call).
- Rows that are on come before rows that are off (`disabled`, `overridden`, `not installed`). Within each, they sort by source, then source label, then name: managed, global (`user`, `default` and `built-in` count as global), claude.ai, plugin, then the project's own (`this project`, `local`, `project`, `not installed`). A shadowed `.mcp.json` row sorts with the off rows.
- An item can appear under several projects. Each copy highlights when selected; reveal does nothing if a copy is already in view, else opens the first (builder call).

### Skills synced from claude.ai

Claude Code downloads them to `~/.claude/skills/synced/<account>/<name>/` and loads each as `anthropic-skills:<name>`. They are listed under Global and in every project, read-only, detail `claude.ai`, ranked as claude.ai, and not tracked in history. This is a scan change.

Known limits: `syncClaudeAiSkills: false` in local settings and a managed skills lock are not reflected, and every account folder is listed.

### Skill visibility

`skillOverrides` is applied to every skill row except plugin skills, which ignore it. The closest file that names the skill wins: managed, project local, project shared, then user `settings.json`; the Global section uses managed and user only. `off` reads `disabled` and counts as off; `name-only` reads `name only` and `user-invocable-only` reads `user only`, both on. [Docs](https://code.claude.com/docs/en/skills#override-skill-visibility-from-settings).

### Turning a skill on or off

Every skill that is not from a plugin can be turned on or off. Plugin skills are locked.

- Each such skill a project loads is a per-project `skill-state` item, like `plugin-state`. Its row opens it; the inspector shows the skill's text, a `Defined in` link, and Enable or Disable.
- Personal: `skillOverrides[name]` = `"off"` or `"on"` in `<project>/.claude/settings.local.json`. With "Apply to the whole project", the same key in `.claude/settings.json`, and the override message when the local file contradicts it. Both go through safe-write.
- A skill that is `name-only` or `user-invocable-only` offers both Enable and Disable.
- A managed entry or the home folder locks it.
- A claude.ai skill opened from Global gets Enable and Disable (never Remove), writing user `settings.json`.
- A row that lost a name clash keeps opening the file itself.
- `skill-state` items are left out of quick open and Ask Claude's item list, since there is one per skill per project.
- Approaches: per-project state items (chosen, same as plugins and servers) or carrying the project in the route (fewer items, a second pattern).

### Applying a toggle to the whole project

Every plugin and MCP state has an "Apply to the whole project" checkbox, off by default. Unticked, a toggle is personal, as above. Ticked, Enable and Disable are both offered and write the committed `.claude/settings.json` through safe-write:

| State | Disable writes | Enable writes |
|---|---|---|
| Plugin | `enabledPlugins[id] = false` | `enabledPlugins[id] = true` |
| `.mcp.json` server | `disabledMcpjsonServers` | `enabledMcpjsonServers`, and drops it from the disabled list |
| Any other MCP server | a `{ "serverName": name }` entry in `deniedMcpServers` | removes that entry |

- Plugins are not written through the CLI here: `claude plugin … --scope project` refuses when a local entry exists.
- A personal setting that contradicts the write is kept, and the result says it still overrides.
- A server denied or disabled by the project file cannot be enabled personally: its personal button is replaced by that reason. `/mcp` calls a denied server blocked by policy.
- A server denied by managed, user or local settings is locked and names the file.
- Managed and home-folder states have no checkbox. A project Claude Code has never opened has the checkbox only.
- The scan reads `deniedMcpServers`, so tree, Map and Inspector show denied servers as off.

## Success

Opening a project in Home matches `/skills`, `/mcp` and `/plugin` run in that folder. `npm run check`, `npx vitest run` and `npx vite build` pass.
