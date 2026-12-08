# Home tree: projects show what Claude Code actually loads

## Intent

A project node in the Home tree lists only the files inside that project. In that folder, Claude Code also loads Global skills, agents, commands, hooks and CLAUDE.md, the enabled plugins (synced claude.ai plugins included), and claude.ai connectors. The node is wrong in three ways:

- Inherited items are missing.
- The Plugins group lists the project's `enabledPlugins` entries, not the plugins that are on there.
- "MCP servers" and "MCP access" overlap.

## Goals

- A project node matches what `/skills`, `/agents`, `/mcp`, `/hooks` and `/plugin` show when Claude Code runs in that folder.
- Every inherited row names its source: `global`, `managed`, `plugin <name>`, `claude.ai`.
- Plugins lists the plugins that are on in the project, plus the ones the project itself turned off, marked `off`.
- One "MCP servers" list per project.

## Non-goals

- Settings inheritance (the Effective page owns it).
- Parent-directory and nested `.claude/` discovery, `--add-dir`.
- Editing from inherited rows. They link to the original item, which keeps its own edit rules.
- Moving the raw `~/.claude.json` state keys out of Settings.

## Anti-goals

- A state that disagrees with the Map lens, with the MCP toggles, or with Claude Code.

## Constraints

- Views only: no scan changes.
- Plugin and MCP state come from `pluginOn`, `decidedBy` and `mcpStateItems`. Neither is recomputed.
- Read only. `write.ts`, `actions.ts`, `history/` and `platform/host.ts` do not change.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Inline: each kind lists everything the project loads, inherited rows tagged with their source | Matches the slash commands; global items repeat under every project |
| B | "Own" and "Inherited" sub-sections per project | Easy to see what a project adds; each kind sits in two places |
| C | "Show inherited" toggle in the tree header | Short by default; adds a pref and a control |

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
| Plugins | plugins on here, plus those the project turned off | Detail is `global`, `default`, `managed`, `this project` or `claude.ai`, prefixed `off ·` when off. |
| Settings, Extensions | own only | |

- Components of a plugin that is off in the project are not listed.
- A missing project gets no inherited rows.
- A plugin row links to the `enabledPlugins` item that decides it: managed, else the project's local then shared entry, else global. With none it is plain text.
- MCP rows are the `mcp-state` items, so they keep the toggle and locked note. Their inspector links to the server definition, so an own server stays one click from editing.
- Hooks in `~/.claude/settings.local.json` belong to the home folder and are not inherited; hooks from `remote-settings.json` read `managed` (builder call).
- A built-in plugin reads `built-in`. A project `enabledPlugins` entry for a plugin that is not installed stays listed as `not installed` (builder call).
- A `.mcp.json` server also defined in local scope stays listed as `overridden` (builder call).
- Own rows come first, then inherited rows by name (builder call).
- An item can appear under several projects. Each copy highlights when selected; reveal does nothing if a copy is already in view, else opens the first (builder call).

## Success

Opening a project in Home matches `/skills`, `/mcp` and `/plugin` run in that folder. `npm run check`, `npx vitest run` and `npx vite build` pass.
