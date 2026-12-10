# Map follows source relationships

Date: 2026-12-10
Size: project
Status: approved

## Intent

Map is meant to show where config comes from and which source applies. Today it does not: it draws one MCP "defined in N places" warning instead of a winner, collapses Project and Project local into one node, skips managed and claude.ai, draws a settings "overrides" edge for any key set in two places (wrong for merged lists, hooks and strict-value keys), and ignores the plugin precedence across user, project and local. It also predates the layer marks and winner treatment in `DESIGN.md`.

Fix it in three parts: research and write down how sources relate (the way `schema/` and `settings-meta.json` do for settings keys), make Map and Effective read the same rules, and redraw Map with the design language.

On a real home folder the map also overloads: one plugin alone can supply dozens of skills, several servers and agents, and settings keys add a column of nodes that Effective already shows. So Map draws what a plugin provides as one folded row that opens when the plugin is selected, and leaves settings keys to Effective.

Audience: people who maintain Claude Code and Claude Desktop config daily. Success: for any entry on Map, the user can see which source applies, which sources lose, and why, and what Map says agrees with what Claude Code does and with Effective.

## Goals

- `docs/config-relationships.md` (written, committed on this branch) is the researched reference: per kind, the sources in order, the merge mode, the exceptions and the docs page they come from.
- `src/lib/relationships.ts` holds the same rules as a typed table. `tests/relationships.test.ts` fails when the doc's `Order:` and `Mode:` lines and the table disagree.
- Map draws plugins, hooks, MCP servers, skills and commands, and subagents. Settings keys and memory files are not drawn: Effective shows them.
- Map keeps the graph shape: sources on the left, one column per kind to the right (Plugins, Hooks, MCP servers, Skills and commands, Agents), edges from a source to each entry it defines. The user chose the graph over a tabbed layer stack.
- Map uses the `DESIGN.md` treatment: layer chips on source nodes and on winning entries, the winner tinted with its layer hue, beaten sources as dashed grey edges, hooks (no winner) drawn with all edges solid.
- What a plugin provides (hooks, servers, skills, commands, agents) is folded into one row per column and opens into its own rows when the plugin is selected, so one large plugin cannot overload the map.
- An agent shows the skills and MCP servers it names in its frontmatter.
- The map opens at 100%. The user can zoom it in and out and pan it, since it can get large.
- Map and Effective agree on the winner for every row both show that has a winner (settings, MCP, plugins). Hooks and memory have none on either page.

## Non-goals

- No editing from Map. It stays read-only with "Open on Home".
- No settings keys on Map. Hooks are drawn; the settings keys around them are not.
- No `tools:` or `disallowedTools` relations for agents, no inline `mcpServers` definitions as nodes (they belong to that agent only), and no persisted expand state.
- No per-event hook payloads, no Desktop extension (`.mcpb`) relationships, no merge rules for `--add-dir` copies (documented as unverified).
- No nested on-demand `CLAUDE.md` discovery beyond what the scanner already tracks.
- No change to what the scanner reads or to any write path.
- Setting the default window size is not done in this repo. `index.html` carries only the `full-access` manifest; size is chosen by the installed-app host. Treat 1280x800 as the design target for Map, and raise the 900px minimum-width rule in `CLAUDE.md` and `DESIGN.md` only if the host lets us set it (open item).

## Anti-goals

- Map showing a winner Claude Code would not pick. A wrong winner is worse than none: where the rule is unverified, Map draws no winner and says so.
- A second precedence implementation. If Map and Effective each carry their own rules they will drift again.
- Colour alone carrying meaning, layer hues used for status, or a new accent colour.

## Constraints

- All of the hard rules in `CLAUDE.md` apply: no remote assets, no `{@html}` with config values, UI looked at with mock data in light and dark and at the minimum width, `DESIGN.md` and `docs/ui-behaviour.md` updated in the same branch, no plan or spec references in code or comments.
- `DESIGN.md` tokens only: no pixel literals for sizes that have a token, layer marks always an icon with a label.
- Graph from `views/` stays a pure view model over `Item[]`.
- A throwing rule lookup must not break the page; unknown kinds draw no winner.

## Approaches

Three ways to hold every kind on Map, decided on mockups (`map-shape`, `map-graph-v2`):

1. **A. One wide graph** with every kind in a column. Everything shows at once; at 900px edges cross and columns are tight.
2. **B. Kind tabs**, one layer stack per kind, winner tinted. Easy to read, but it is Effective with another face and loses the graph.
3. **A with B's treatment (chosen).** One graph, B's winner tint, layer chips and dashed beaten edges, sized for a 1280x800 window (about 1080px content). Zoom and pan cover the cases where the graph outgrows the window.

Three ways to keep the rules honest:

1. **Prose doc only.** Cheapest; Map code hard-codes what it follows and drifts.
2. **Prose doc plus typed table read by Map and Effective, with a doc/table test (chosen).** One source in code, one in prose, a test between them.
3. **Machine-readable file only.** Good for code, loses citations and the unverified notes.

## Design

### Rules table

`src/lib/relationships.ts` exports, per `Kind`:

- The table is keyed by **relationship kind**, one per doc section: settings, memory, mcp, plugins, skills, agents, commands, hooks. A small map takes the scanner `Kind` onto it (`setting`, `memory`, `mcp`, `plugin`, `skill`, `agent`, `command`, `hook`). `mcp-state`, `plugin-state`, `skill-state` and `extension` have no relationship and draw no node. Output styles are documented only; they get no Map column.
- `order`: on-disk layers, highest first, only the layers that kind has (skills and commands have no `project-local`; `claude-ai` appears for MCP only). For `mode: "all"` kinds (memory, hooks) the field holds load order and is display only, because nothing is beaten.
- `mode`: `override | merge | all`. Plugin skills and commands are `namespaced: true` on the skills and commands entries: they coexist with same-named non-plugin entries instead of clashing.
- Session flags (`--settings`, `--agents`) are not layers. They are noted in the doc and never drawn.
- Key-level exceptions for settings, migrated verbatim from `WHOLE` in `views/effective.ts` plus the lists in the doc's Settings section: keys taken whole, keys where the strictest value wins, keys that never apply from a repository file. A rule carries an optional `unverified` flag; Map and Effective both draw no winner for an unverified rule.

The doc's `Order:` and `Load:` and `Mode:` lines per section are the parse target for the test. `views/effective.ts` reads `order`, `mode` and the exception lists from this table instead of its own constants (its resolver is extended, not replaced). Desktop is deliberately outside every `order`: it renders as a neutral node, never a loser.

`claude-ai` is a `LayerKey` in `views/layer.ts`, not a scanner `Layer`: `itemLayer()` maps synced skills and claude.ai connector MCP entries to it. Map takes each item's layer from `itemLayer()`, so the claude.ai node appears whenever such items exist. No scanning is added in this change. Desktop stays a neutral node; its own order (managed servers, organization plugins, user extensions) is documented only.

### Graph model (`views/graph.ts`)

- Source nodes are layers, not "project": `managed`, `project-local`, `project-shared`, `global`, `plugin`, `claude-ai`, plus a neutral `desktop` node. With a project selected there is one `project-local` and one `project-shared` node for it. In All projects each project contributes its own pair, grouped under the project name below Global. (This is my call; the builder may group differently if the screen tells a better story.)
- Entry nodes per kind: an MCP server name, a plugin id, a hook (named as its item is, e.g. `PreToolUse:Bash`), a skill, agent or command name. Settings keys and memory files produce no node; the resolver keeps resolving them for Effective.
- Each entry has `winner` (the layer that applies, or none) and the beaten layers.
- Edge kinds are `applies | beaten | loads | provides | uses`. `loads` is a source that contributes to a hook, which has no winner; `provides` runs from a plugin to what it provides; `uses` runs from a skill or MCP server to an agent that names it. There is no settings "overrides" edge and no `merges` edge.
- Folding: every entry whose only source is the plugin layer (a plugin hook, server, skill, command or agent) belongs to its plugin and is folded. Each plugin with members gets one folded node per column it has members in (`<plugin> · 3 hooks`, `<plugin> · 4 skills`, `<plugin> · 2 servers`, `<plugin> · 1 agent`), joined to the plugin node by `provides` edges. An entry that has another source as well (a plugin agent with the same name as a project agent) is not folded, because it can lose. Two plugins that share a name (different marketplaces, such as an installed and a synced `superpowers`) each keep their own entries and their own folded rows; the entry key carries the marketplace only when the name clashes, and the folded label then reads `<plugin> (<marketplace>) · 4 skills`. An agent that names a skill both provide draws a `uses` edge from each row.
- Expanding: the plugin that is selected (pinned) is expanded: its folded nodes are replaced by one node per member, still joined to the plugin node, and the other plugins stay folded. Selecting a folded node selects its plugin. The graph function takes the expanded plugin id, so it stays a pure view model.
- Agent relations: the `skills` list and the string entries of `mcpServers` in an agent's frontmatter become `uses` edges to the matching skill or server node; an edge into a folded row goes to the row. A name that matches nothing draws no edge. Plugin agents ignore `mcpServers` (Claude Code does), so they only get skill edges.
- A plugin or server that is off is a node with `state: "off"`, drawn hollow with a struck name, as today.
- Winners come from the resolver in `views/effective.ts`, extended to skills, subagents and commands from the rules table. Same-named skills, agents and commands from non-plugin layers have a winner; plugin ones are separate nodes under their prefixed name and never clash. Effective's display does not change: it already shows hooks and memory as `all`. The agreement test covers the kinds that have a winner and that Effective shows (settings, MCP, plugins).
- `highlight` and `related` keep working: selecting an entry lights its sources and beaten sources; selecting a source lights what it defines; selecting an agent lights the skills and servers it uses, and selecting a skill or server lights the agents that use it.

### Layout (`views/layout.ts`)

- Sources in the left column in rank order (and projects grouped). One column per kind to the right. Row order inside a kind column follows the average row of its sources, as today.
- Column width and gaps scale from the available width; at a 1280x800 window (about 1080px content) six kinds fit at 100%. Below that the map keeps a minimum column width and scrolls; zoom lets the user shrink it.
- Five kind columns, in this order: Plugins, Hooks, MCP servers, Skills and commands, Agents. A column with no entries is dropped and the rest reflow; the kind filter does the same. Expanding a plugin only adds rows, so it makes the map taller, never wider. The layout test asserts all five populated columns fit in 1080px with a column width of at least the `--row-h`-based minimum the builder picks.

### Map page (`pages/Map.svelte`)

- Node anatomy follows the Layer chip spec: the source node has its layer chip (`LayerMark`) and rank number; a winning entry has the winner's chip and an 18% tint of its hue; an entry with no winner is hollow and neutral; a count (`+2`) names the beaten sources; `off` entries are struck. Edges: applying in the layer hue, beaten dashed `text-3`, loads thin and solid, `provides` solid in the plugin hue, `uses` dotted.
- A folded node shows the plugin's layer chip, the plugin name and a count; an expanded plugin's members show as ordinary entry nodes. Selecting a plugin or one of its folded nodes expands it; selecting anything else, or the same plugin again, collapses it.
- The detail line shows the applying source and the beaten sources by layer mark, the rule in one plain sentence (taken from the table), and "Open on Home". For a plugin it lists what the plugin provides by kind; for an agent it lists the skills and servers it uses.
- Toolbar keeps project select, search, Conflicts only and Show disabled; a kind filter lets the user show one kind or all.
- Legend: applies, beaten, loads, plugin provides, agent uses, winner tint, no winner.
- Light and dark both checked; 900px still must not clip.

### Zoom and pan

- Controls in the toolbar: zoom out, current percent, zoom in, and Fit. The percent is a button that resets to 100%.
- Ctrl/Cmd plus wheel and trackpad pinch (a wheel event with `ctrlKey`) zoom around the pointer; `+`, `-` and `0` do the same when the map has focus. A plain wheel scrolls the box; the map has no drag.
- Range 50% to 200%, steps of 10%. Fit chooses the zoom that makes the whole map visible, never above 100%.
- Zoom scales the SVG through its `viewBox`/width, not a CSS transform on layout, so text stays crisp and hit areas stay right. Text keeps the `xs` token size at 100%.
- The map opens at 100% and returns to 100% on a project change. It never fits on its own, not even when the window resizes; Fit is only the button. Zoom is not persisted. (Persist later if people ask.)
- Prefer the native `wheel` event with `passive: false` on the box so the page does not zoom the whole window. Respect `prefers-reduced-motion` (no animated zoom).

### Docs

- `docs/config-relationships.md`: the researched reference (already written).
- `docs/claude-config-reference.md` sections 2, 6 and 7 link to it and mark overlapping passages superseded.
- `DESIGN.md`: Map node anatomy (source chip, winning entry tint, dashed beaten edge, no-winner hollow), zoom controls, and the drop of terracotta "Map override edges" from the Colors table (terracotta no longer marks a Map edge).
- `docs/ui-behaviour.md`: new Map section: what the graph shows per kind, winner rules, selection and highlight, zoom and pan.
- `README.md`: one-line Map description updated.

### Tests

- `tests/relationships.test.ts`: doc `Order:`/`Mode:` lines equal the table; the table covers every `Kind` Map draws.
- `tests/views/graph.test.ts` rewritten for the new model: an MCP name in local, project and user picks local with two beaten; a plugin `false` in local beats `true` in project; hooks have no winner and draw `loads` edges; managed beats everything; off plugin hides its servers; settings keys and memory files draw no node; a plugin's hooks, servers, skills and agents fold into one node per column with `provides` edges and open into one node each when that plugin is expanded; an agent that shares a name with a project agent is not folded; an agent's `skills` and `mcpServers` frontmatter draw `uses` edges (to the folded row when folded, none for an unknown name, no server edges from a plugin agent).
- Agreement test: Map winner equals Effective winner for the shared kinds across the fixtures.
- Layout test: six kinds fit in 1080px; rows never overlap.
- Zoom: a small pure function (clamp, step, fit, anchor point) with unit tests; the page wires it to the controls.
- `tests/mock/main.ts`: add cases for MCP name in three layers, plugin local-off over project-on, a plugin that provides many skills, hooks, a server and an agent, hooks in global settings, a project agent that uses a plugin skill and a server, a project with nothing set.

## Left to the builder

- Exact edge routing and how to keep crossings readable; whether to bundle parallel edges.
- How a plugin's expansion is represented in the graph function's options and in the node ids, as long as `views/` stays pure.
- How to group projects in All projects.
- Names of the new edge kinds and node fields, as long as `views/` stays pure.
- Fit zoom algorithm details and the exact zoom steps.

## Open items for the owner

- Default window size 1280x800 is a host setting, not in this repo. If the host exposes it, it is a separate change; the 900px minimum stays until then.
- A few relationships are not documented upstream (see "Not verified" in `docs/config-relationships.md`). Map draws no winner for those.
