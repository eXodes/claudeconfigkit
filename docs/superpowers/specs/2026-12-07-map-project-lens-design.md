# Map project lens: inheritance and disabled state

## Intent and why
Projects inherit Global's plugins and MCP servers (user servers, claude.ai connectors, plugin servers), and a project can turn any of them off (or turn a plugin on). The Map shows none of this: a project links only to what it defines itself, so it cannot answer "what does this project actually get, where does it come from, and what did it turn off?" Drawing every inherited link for every project at once would bring back the hairball, so inheritance is shown through a per-project lens.

## Goals
- Picking a project shows everything that reaches it: inherited from Global, provided by an enabled plugin, defined by the project itself.
- Disabled items stay visible, marked as disabled in that project, with the reason ("Disabled in this project", "Plugin disabled here", "Disabled in shared settings").
- A plugin that is off in a project also turns off the servers it provides there.
- Project-level plugin state (`enabledPlugins` in the project's shared and local settings) is read, so a project that disables or re-enables a plugin is reflected.

## Non-goals
- Editing from the Map (still read-only; toggling stays on Home).
- Showing the inheritance of settings values (the Effective page owns that).
- Managed-layer servers (already skipped by the graph).

## Anti-goals
- Drawing inherited edges for all projects in the overview.
- A lens whose on/off state disagrees with what the Home page shows for the same server.

## Constraints
- Same hard rules as the repo: read-only here, no remote assets, no `{@html}`, no spec or plan references in code or tests, theme variables only.
- Reuse the existing per-project server state (`mcpStateItems`) instead of recomputing it, so Map and Home cannot disagree.
- Project plugin state follows Claude Code precedence: local settings over shared settings over user settings.

## Approaches
1. **Project lens (chosen).** "All projects" stays the overview. Choosing a project renders only that project's view: Global, the project, the plugins and servers that reach it, each with state. Readable because one project is drawn at a time.
2. Inherit edges in the overview, with an "N off" badge per project. Less change, but per-item state only shows after pinning and the overview stays crowded.
3. A matrix of items against projects. It scales, but it is not a map and overlaps the Effective page.

## Design
**Scope.** The Project select already exists. "All projects" is unchanged (the column flow, including each project's own servers). A chosen project switches to the lens. Desktop is not an ancestor of Claude Code projects, so it is hidden in the lens (builder's call).

**Lens graph.** Column 0 holds Global and the project. Column 1 holds the plugins that apply (every plugin enabled at user level or in the project, and every plugin the project disabled, so the "off" is visible). Column 2 holds the servers that reach the project:
- inherited from Global: user servers and claude.ai connectors, edge `Global → server`;
- provided by a plugin, edge `plugin → server`, with the plugin edge `Global → plugin`;
- defined by the project (`.mcp.json`, local scope), edge `project → server`, marked "own".

**State.** Each lens node carries `state: "on" | "off"` and, when off, `reason` text. A server's state and reason come from the existing `mcp-state` items for that project. A plugin's state comes from project `enabledPlugins` over user `enabledPlugins`. A server provided by a disabled plugin is off with reason "Plugin disabled here". A disabled node keeps its place; its inbound edge is dashed and muted, its label is struck through and dimmed, and its detail text shows the reason.

**Edge kinds.** `provides` (as now), `inherits` (Global to plugin or server, solid) and `disabled` (dashed, muted, drawn instead of `inherits` when the target is off). `overrides` stays for the overview.

**Toolbar.** "Show disabled" checkbox, on by default, which hides off nodes when cleared. The existing search and "Conflicts only" keep working; in the lens, "Conflicts only" lights nodes with a warning or an off state.

**Detail bar.** Shows state, reason and source for the focused node ("Inherited from Global", "From plugin caveman", "Defined in this project").

**Legend.** provides, inherited, disabled here, own.

**Scan change.** `scan/model.ts` drops the user-level-only rule: disabled plugin state is computed per project (new view helper; the global `disabled` flag stays as it is for Home). Project plugin items already exist as `kind: "plugin"` items under the project layers.

## Left to the builder
Where the per-project plugin-state helper lives, how plugin server names map to graph nodes (mcp-state names them `plugin:<plugin>:<server>`, the graph uses the bare server name), edge styling details and the state glyph.
