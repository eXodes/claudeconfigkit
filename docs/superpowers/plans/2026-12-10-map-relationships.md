# Map follows source relationships Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Map draws which source applies for plugins, hooks, MCP servers, skills, commands and agents, using one shared rules table, in the DESIGN.md language, with zoom and pan. What a plugin provides is folded into one row per column that opens when the plugin is selected.

**Architecture:** `src/lib/relationships.ts` holds the per-kind rules (order, mode, settings exceptions) and is checked against `docs/config-relationships.md` by a test. `views/effective.ts` and a new pure resolver `views/relations.ts` read it. `views/graph.ts` turns resolved entries into source nodes, entry nodes and edges; `views/layout.ts` places them in one column per kind; `views/zoom.ts` holds the zoom math; `pages/Map.svelte` draws it.

**Tech Stack:** Svelte 5 runes, TypeScript, Vitest, vite (single-file build).

**Spec:** `docs/superpowers/specs/2026-12-10-map-relationships-design.md`. Reference rules: `docs/config-relationships.md`.

**Status:** Tasks 1-7 are built (PR open). Tasks 8-13 revise Map after first use on a real home folder: no Settings and no Memory column, a Hooks column after Plugins, plugin contents folded and expanded on selection, agent relations, and a 100% default zoom.

## Global Constraints

- Gates before every commit that ends a task: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- No spec or plan references (task numbers, section refs) in code, tests or comments. Comments only for non-obvious constraints.
- No remote assets, no `{@html}` with config values. Tokens only for colour, spacing, radius, motion and layout sizes (`--row-h`, `--s1`..); layer marks are always an icon plus a label (`LayerMark.svelte`, `layerMark()` in `views/layer.ts`).
- A wrong winner is worse than none: where a rule is unverified or a key's rule is "strictest wins" or "never from a repository file", Map draws no winner and says why.
- Layers come from `itemLayer(i)` in `views/layer.ts` (it maps synced skills and claude.ai connectors to `claude-ai`). Items with `error` are ignored. Session flags (`--settings`, `--agents`) are never drawn. Desktop is a neutral node, never a loser.
- Resolution is per project. With no project selected, an entry that any project layer defines gets no winner and the note "Pick a project to see which applies".
- Conventional Commits; commit message ends with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Work on branch `feat/map-relationships` (worktree `.claude/worktrees/feat-map-relationships`); never on `main`.
- UI is done only when seen on `/tests/mock/` in light and dark and at the 900px minimum width (also at 1280x800).

## Review Focus

- An item with `error` set (malformed file) must not create an entry, a winner or an edge. (Task 3)
- The same name defined twice inside one layer (two `PreToolUse` hooks, two `.mcp.json` entries) is one entry with one edge from that layer, not a conflict with itself. (Task 3)
- A plugin that is off in the selected project: its servers and skills are `off`, never winners, and a lower-ranked same-name entry then applies. (Task 3)
- A project with nothing set, no projects at all, or a filter that matches nothing: empty-state text, no thrown error, layout height at least `HEAD`. (Tasks 4, 5)
- Zoom at the limits and on huge maps: clamps to 50%..200%, Fit never exceeds 100%, the point under the pointer stays put, `ctrl+wheel` does not zoom the whole window. (Tasks 5, 6)
- A plugin that provides nothing, one that provides only hooks, and two plugins that provide a skill with the same short name: no empty folded rows, one folded row per column, and no merged members. (Task 9)
- An agent whose `skills` or `mcpServers` name something that does not exist, a plugin agent listing `mcpServers`, and an agent naming a skill that sits inside a folded plugin row: no edge for the unknown name, no server edges from a plugin agent, the edge lands on the folded row. (Task 10)
- Expanding then selecting another node, selecting the plugin twice, a pinned plugin that disappears when the project changes, and a plugin with hundreds of members: one plugin open at a time, no stale selection, the map only gets taller. (Task 11)

---

### Task 1: Rules table and doc agreement test

**Files:**
- Create: `src/lib/relationships.ts`
- Create: `tests/relationships.test.ts`
- Modify: `docs/config-relationships.md` only if the test finds the doc malformed

**Interfaces:**
- Produces:
  - `type RelKind = "settings" | "memory" | "mcp" | "plugins" | "skills" | "agents" | "commands" | "hooks"`
  - `type Mode = "override" | "merge" | "all"`
  - `type Rule = { order: LayerKey[]; mode: Mode; namespaced?: boolean }` (`LayerKey` from `views/layer.ts`; for `mode: "all"` kinds `order` is load order and display only)
  - `const RULES: Record<RelKind, Rule>`
  - `const relKind: (k: Kind) => RelKind | undefined` (`setting`, `memory`, `mcp`, `plugin`, `skill`, `agent`, `command`, `hook`; the four state/extension kinds return `undefined`)
  - `const SETTING_RULES: { whole: ReadonlySet<string>; noSingleWinner: ReadonlyMap<string, string> }`. `whole` is `fallbackModel` and `modelPicker` (moved from `effective.ts`). `noSingleWinner` maps each key to the reason shown on Map: the strictest-wins keys (`disableClaudeAiConnectors`, `permissions.blockReadsOutsideWorkingDirectories`, `permissions.blockWritesOutsideWorkingDirectories`, `permissions.denyInsteadOfPrompting`, `crossSessionInbound`, `maxEffortLevel`, `availableModels`) and the user-only keys (`modelPicker` repository files ignored, `permissions.defaultMode` auto/bypassPermissions) copied from the doc's Settings section.
  - `const rank: (kind: RelKind, layer: LayerKey) => number` (0 is highest; `-1` when the kind has no such layer)

- [ ] **Step 1: Write the failing test** in `tests/relationships.test.ts`: read `docs/config-relationships.md`, split on `## ` headings, map headings by prefix (`Settings`, `Memory`, `MCP servers`, `Plugins`, `Skills`, `Subagents`, `Commands`, `Hooks`) to `RelKind`, parse each section's `Order:` line (or `Load:` when a section has no `Order:` line, as memory) and its `Mode:` line, mapping `claude.ai` to `claude-ai`, and `expect(RULES[kind]).toMatchObject({ order, mode })`. Plus: `relKind("mcp-state")` is `undefined`; `relKind("agent")` is `"agents"`; `rank("skills", "project-local")` is `-1`; `rank("mcp", "managed")` is `0`; `SETTING_RULES.whole.has("fallbackModel")`.
- [ ] **Step 2: Run** `npx vitest run tests/relationships.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `src/lib/relationships.ts` with the signatures above. Orders and modes are exactly the doc's lines (settings merge, memory all, mcp override with `claude-ai` last, plugins override, skills and commands override with `namespaced: true`, agents override, hooks all). Hooks has an `Order:` line and mode `all`; memory has a `Load:` line and mode `all`.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Gates, then commit** `feat(relationships): typed rules table checked against the reference doc`.

### Task 2: Effective reads the table

**Files:**
- Modify: `src/lib/views/effective.ts` (`WHOLE`, `CODE`, `modeOf`)
- Test: existing `tests/views/effective.test.ts` (must pass unchanged), plus one new case in it

**Interfaces:**
- Consumes: `RULES`, `SETTING_RULES` from Task 1.
- Produces: `export const mergeable: (values: unknown[]) => boolean` (true when every value is an array or every value is a plain object), used by `modeOf` here and by Task 3.

- [ ] **Step 1: Write a failing test** in `tests/views/effective.test.ts`: `modeOf` result for a key in `SETTING_RULES.whole` is `override` even when both values are arrays; `mergeable([[1],[2]])` is true, `mergeable([[1], {a:1}])` is false, `mergeable(["a","b"])` is false.
- [ ] **Step 2: Run** it. Expected: FAIL, `mergeable` not exported.
- [ ] **Step 3: Implement.** `WHOLE` becomes `SETTING_RULES.whole`. `CODE` is `RULES.settings.order` filtered to the `Column` layers, so the order is defined once. `modeOf` keeps its behaviour and calls `mergeable`. No change to what the Effective page shows.
- [ ] **Step 4: Run** `npx vitest run tests/views/effective.test.ts`. Expected: all PASS.
- [ ] **Step 5: Gates, then commit** `refactor(effective): read precedence from the rules table`.

### Task 3: Pure resolver for Map

**Files:**
- Create: `src/lib/views/relations.ts`
- Create: `tests/views/relations.test.ts`

**Interfaces:**
- Consumes: `RULES`, `relKind`, `rank`, `SETTING_RULES`, `mergeable`; `itemLayer`, `LayerKey`; `pluginOn`, `Plugin`; `McpState` from `scan/mcp-state`.
- Produces:
  - `type Entry = { id: string; kind: RelKind; name: string; mode: Mode; sources: LayerKey[]; winner?: LayerKey; beaten: LayerKey[]; off?: { reason: string }; note?: string; projects: string[] }`. `id` is `${kind}:${name}`. `sources` holds each contributing layer once, highest rank first. `projects` lists the project paths whose project-layer items define it.
  - `function relations(items: Item[], plugins: Plugin[], project?: string): Entry[]` sorted by `id`.

Behaviour the tests pin (one `it` each, built from small `Item` literals as in `tests/views/graph.test.ts`):
- [ ] **Step 1: Write failing tests:**
  - MCP `github` in project-local, project-shared and global: `winner` project-local, `beaten` `["project-shared","global"]`.
  - MCP in managed and global: winner managed. MCP in global and claude-ai (an item whose `keyPath[0]` is `claudeAiMcpEverConnected`): winner global.
  - Plugin item `superpowers@m` `true` in project-shared and `false` in project-local: winner project-local and `off`.
  - Settings `permissions` array in global and project-shared: `mode` `merge`, no winner, both in `sources`. Settings `fallbackModel` in two layers: `override`, project wins. Settings `maxEffortLevel` in two layers: no winner, `note` equals the reason from `SETTING_RULES.noSingleWinner`.
  - Memory and hook entries: `mode` `all`, no winner, every layer in `sources`.
  - Skill `deploy` in global and project-shared: winner global (reverse of agents: agent `reviewer` in global and project-shared: winner project-shared). A plugin skill and a global skill of the same short name are two entries (plugin entry name is `<plugin>:<name>` using the part of `fromPlugin` before `@`).
  - Plugin-provided MCP whose plugin is off in `project`: entry `off`, not a winner; a same-name claude-ai entry then wins. `mcp-state` item with `enabled: false` for the project marks the entry `off` with its reason.
  - Item with `error`: produces no entry. Two items with the same kind, name and layer: one entry, one source.
  - No `project` argument: an entry with any project-layer item has no winner, `note` is `Pick a project to see which applies`, and `projects` lists them. An entry with only global and managed sources still resolves.
  - Item of another project is ignored when `project` is given. Kinds `mcp-state`, `plugin-state`, `skill-state`, `extension` produce no entry.
- [ ] **Step 2: Run** `npx vitest run tests/views/relations.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `relations`.** Group items by `relKind` and name; take each item's layer from `itemLayer`; drop layers `rank` returns `-1` for. Modes: `override` picks the lowest `rank` present; `merge` (settings) becomes `override` when the key is in `SETTING_RULES.whole` or `mergeable` fails on the values, else no winner; `all` has no winner. Plugin items (kind `plugin`) resolve like settings override; `off` is `!pluginOn(plugin, items, project)` when a `Plugin` record exists, else the winning value is `false`. Entries from items with `layer === "plugin"` use the layer `plugin` and are `off` when their `fromPlugin` record is off in `project`; an off entry is excluded from winner selection so the next source applies.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Add the agreement test** to the same file: build `items` from `tests/fixtures/home` the way `tests/views/effective.test.ts` does, and for every `effective(items, project)` row of kind `setting`, `mcp` or `plugin` that is not `managed` and whose key is not in `SETTING_RULES.noSingleWinner`, expect the matching `relations` entry's `winner` to equal the Effective row's `winner` (Effective's `project-shared` is Map's `project-shared`). Run, PASS.
- [ ] **Step 6: Gates, then commit** `feat(relations): resolve which source applies per entry`.

### Task 4: Graph model

**Files:**
- Modify (rewrite): `src/lib/views/graph.ts`
- Delete: `src/lib/views/lens.ts`, `tests/views/lens.test.ts`
- Modify: `src/lib/views/nodeItem.ts` and `tests/views/node-item.test.ts` (node id formats)
- Modify (rewrite): `tests/views/graph.test.ts` (keep the `related` and `highlight` cases, ported)

**Interfaces:**
- Consumes: `relations`, `Entry` from Task 3; `layerMark`, `LayerKey`; `projectName`.
- Produces:
  - `type Column = "memory" | "settings" | "mcp" | "plugins" | "skills" | "agents"` and `const columnOf: (k: RelKind) => Column` (hooks to `settings`, commands to `skills`).
  - `type Node = { id: string; label: string; group: "source" | Column; layer?: LayerKey; project?: string; rank?: number; winner?: LayerKey; beaten: number; state?: "on" | "off"; reason?: string; note?: string; detail?: string }`. Source ids are `src:<layer>` or `src:<layer>:<project>`; entry ids are `entry:<kind>:<name>`.
  - `type Edge = { from: string; to: string; kind: "applies" | "beaten" | "merges" | "loads" }`
  - `function graph(items: Item[], plugins: Plugin[], opts: { project?: string; showOff: boolean; name: (p: string) => string }): { nodes: Node[]; edges: Edge[] }`
  - `highlight(g, { focus?, query, conflicts })` and `related(g, ids)` keep their current signatures; a node is a conflict when `beaten > 0`.
  - `representative(items, nodeId, project?)` in `nodeItem.ts` returns the first item behind a `src:` or `entry:` id.

- [ ] **Step 1: Write failing tests** in `tests/views/graph.test.ts`: MCP in three layers gives edges `applies` from the winner and `beaten` from the other two, the entry node has `winner` and `beaten: 2`; a memory entry gets only `loads` edges; a merged setting gets `merges` edges and no `winner`; `showOff: false` drops off nodes and their edges; no `project` gives per-project source nodes (`src:project-shared:/p`) and a note on entries they define; a `claude-ai` source node exists only when an item has that layer; Desktop MCP draws from a `src:desktop` node with a `loads` edge; `related`/`highlight` light the sources of a selected entry and the entries of a selected source; `representative` resolves both id forms; empty `items` gives `{ nodes: [], edges: [] }`.
- [ ] **Step 2: Run** `npx vitest run tests/views`. Expected: FAIL.
- [ ] **Step 3: Implement** `graph` over `relations`: a source node per layer that appears (with `rank` from `rank()` for the entry's kind-independent display order: managed, project-local, project-shared, global, plugin, claude-ai), an entry node per `Entry` in `columnOf(kind)`. `applies` edge from `winner`, `beaten` from each beaten layer, `loads` for mode `all` or entries with no winner and a `note`, `merges` for mode `merge`. Delete `lens.ts` and its test; move `withoutOff` behaviour into the `showOff` option. Update `representative`.
- [ ] **Step 4: Run** `npx vitest run tests/views`. Expected: PASS.
- [ ] **Step 5: Keep the build green.** `pages/Map.svelte` imports the old `graph` and `lens`; replace its body with a placeholder (`<h1>Map</h1>` inside `.page`) until Task 6 rewrites it. Gates, then commit `feat(map): graph model with sources, winners and beaten edges`.

### Task 5: Layout and zoom math

**Files:**
- Modify (rewrite): `src/lib/views/layout.ts`
- Create: `src/lib/views/zoom.ts`
- Create: `tests/views/layout.test.ts` (move the layout cases out of `graph.test.ts`), `tests/views/zoom.test.ts`

**Interfaces:**
- Consumes: `Node`, `Edge`, `Column` from Task 4.
- Produces:
  - `const ROW_H`, `HEAD`, `PAD_L`, `GAP`, `PAD_R` (keep names; `GAP` becomes `32`).
  - `function layout(g, width: number): { pos: Record<string, { x: number; y: number }>; colW: number; columns: { label: string; x: number }[]; width: number; height: number }`. Columns are Sources plus every `Column` that has at least one node, in the order Memory, Settings, MCP servers, Plugins, Skills and commands, Agents; width splits evenly with `colW` at least `100`.
  - `zoom.ts`: `MIN = 0.5`, `MAX = 2`, `clamp(z: number): number`, `step(z: number, dir: 1 | -1): number` (10% steps, rounded to one decimal), `fit(content: { w: number; h: number }, view: { w: number; h: number }): number` (never above 1, clamped), `anchor(scroll: { x: number; y: number }, pointer: { x: number; y: number }, from: number, to: number): { x: number; y: number }` (new scroll that keeps the content point under the pointer fixed).

- [ ] **Step 1: Write failing tests.** Layout: six populated columns at `width` 1080 fit (`layout.width <= 1080`) with `colW >= 100`; an empty column is dropped; source rows are ordered by `rank` then label; no two nodes in a column share a `y`; empty graph gives `height >= HEAD`. Zoom: `clamp(0.1) === 0.5`, `clamp(9) === 2`; `step(1, 1) === 1.1`, `step(2, 1) === 2`, `step(0.5, -1) === 0.5`; `fit({w:2000,h:500},{w:1000,h:800}) === 0.5`; `fit({w:500,h:500},{w:1000,h:800}) === 1`; `anchor({x:0,y:0},{x:100,y:50},1,2)` is `{x:100,y:50}`.
- [ ] **Step 2: Run** `npx vitest run tests/views/layout.test.ts tests/views/zoom.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** both. Row order inside an entry column follows the mean row of its source nodes, as the current layout does (keep that function's approach).
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Gates, then commit** `feat(map): column layout per kind and zoom math`.

### Task 6: Map page, mock cases, visual check

**Files:**
- Modify (rewrite): `src/pages/Map.svelte`
- Modify: `tests/mock/main.ts` (cases below), `src/app.css` only if a token-backed utility is needed

**Interfaces:**
- Consumes: `graph`, `highlight`, `columnOf` (Task 4); `layout`, `ROW_H`, `HEAD`, `PAD_L`, `GAP` (Task 5); `clamp`, `step`, `fit`, `anchor` (Task 5); `layerMark`, `LayerMark.svelte`; `representative`, `href`.

- [ ] **Step 1: Implement the page.**
  - Toolbar: project select, search, a kind filter (All kinds or one column), Conflicts only, Show disabled (project only), and zoom controls: zoom out, a percent button (resets to Fit), zoom in, Fit. Controls are native `button`s with `aria-label`s.
  - Source nodes: layer hue stroke, `layerMark` icon chip, label, rank number. Entry nodes: winner's chip and an 18% mix of the layer hue into `--bg` (`color-mix`), a `+N` for beaten, struck name and `off` for off entries, hollow `--line` outline when there is no winner. Edges: `applies` solid 1.8 in the winner's hue, `beaten` dashed `--text-3`, `merges` and `loads` thin solid; dimmed with the existing `highlight` set.
  - Detail line: layer marks for the applying and beaten sources, the rule as one sentence taken from `RULES`/`note`, and "Open on Home" via `representative`.
  - Legend: applies, beaten, winner tint, no winner or off. Empty states: nothing for this selection; no match; no conflicts.
  - Zoom: svg `width`/`height` are the layout size times the zoom, `viewBox` is the layout size. `wheel` listener on the box added with `{ passive: false }`: `ctrlKey` zooms with `step` and `anchor` (and calls `preventDefault`), plain wheel scrolls. `+`, `-`, `0` keys when the box has focus. Zoom resets to `fit` on mount and on project change; not persisted. No animation (`prefers-reduced-motion` safe by default).
  - Use tokens only; text size `--t-xs`; focus ring from the global rule; keep `role="button"`, `aria-pressed` and the live region.
- [ ] **Step 2: Add mock cases** to `tests/mock/main.ts` for one project: an MCP server `github` in project local, project and global; a plugin enabled in project and disabled in project local; a merged `permissions.allow`; `CLAUDE.md` in global and project; a plugin-provided skill beside a global skill of the same short name; an agent in global and project; a claude.ai connector MCP; a second project with nothing set.
- [ ] **Step 3: Gates.** `npm run check` (0/0), `npx vitest run`, `npx vite build`. Expected: all pass, `tests/build.test.ts` included.
- [ ] **Step 4: Look at it.** `npx vite`, open `/tests/mock/#/map`; check light and dark (emulate both), 900px and 1280x800: winner tint matches each case, beaten edges dashed, zoom controls and `ctrl+wheel` work and the page itself does not zoom, Fit and 100% reset, keyboard `+ - 0`, no clipping. Fix what is off.
- [ ] **Step 5: Commit** `feat(map): relationship graph with winners, layer marks and zoom`.

### Task 7: Docs

**Files:**
- Modify: `DESIGN.md`, `docs/ui-behaviour.md`, `README.md`, `docs/claude-config-reference.md`

- [ ] **Step 1: DESIGN.md.** Add the Map node anatomy to Components (source node with layer chip and rank, winning entry tint, hollow no-winner node, dashed beaten edge, `+N`), the zoom controls, and remove "Map override edges" from the Terracotta row of the Colors table (terracotta no longer marks a Map edge). Keep `tests/design.test.ts` green.
- [ ] **Step 2: `docs/ui-behaviour.md`.** New Map section: what each column shows, the winner rules and the all-projects note, selection and highlight, kind filter, zoom and pan (range, steps, wheel, keys, reset).
- [ ] **Step 3: `README.md`** Map line; **`docs/claude-config-reference.md`** sections 2, 6, 7: add a pointer to `config-relationships.md` and mark overlapping passages as superseded by it.
- [ ] **Step 4: Gates** (`npx vitest run` covers `design.test.ts`), then commit `docs(map): design language, behaviour and reference pointers`.

---

### Task 8: Columns, hooks and edge kinds

**Files:**
- Modify: `src/lib/views/graph.ts`, `src/lib/views/layout.ts`
- Test: `tests/views/graph.test.ts`, `tests/views/layout.test.ts`

**Interfaces:**
- Produces:
  - `type Column = "memory" | "plugins" | "hooks" | "mcp" | "skills" | "agents"`.
  - `const columnOf: (k: RelKind) => Column | undefined`: `settings` gives `undefined`, `commands` gives `skills`, every other kind its own column.
  - `Edge["kind"]` is `"applies" | "beaten" | "loads" | "provides" | "uses"` (`merges` is removed; `provides` and `uses` are produced in Tasks 9 and 10).
  - `KINDS` in `layout.ts` in this order: Memory, Plugins, Hooks, MCP servers, Skills and commands, Agents.

- [ ] **Step 1: Write failing tests.** Graph: an entry of kind `settings` produces no node and no edge; a hook defined in global and in project-shared gets one `loads` edge from each and no winner; no edge has kind `merges`. Layout: columns come out in the `KINDS` order; six populated kind columns plus Sources fit `layout(g, 1080)` with `width <= 1080 + 0.001` and `colW >= 100`.
- [ ] **Step 2: Run** `npx vitest run tests/views/graph.test.ts tests/views/layout.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** `graph()` skips entries whose `columnOf` is `undefined` (the resolver is unchanged: Effective still needs settings); mode `all` and hooks draw `loads`; delete the `merges` branch and the settings sentence in `rule()`. Reorder `KINDS`.
- [ ] **Step 4: Run** the tests; PASS. Fix `tests/views/relations.test.ts` and any other test that read the removed behaviour only if it fails.
- [ ] **Step 5: Gates, then commit** `feat(map): drop the settings column, add hooks`.

### Task 9: Fold what a plugin provides

**Files:**
- Modify: `src/lib/views/relations.ts` (`Entry`), `src/lib/views/graph.ts`, `src/lib/views/nodeItem.ts`
- Test: `tests/views/relations.test.ts`, `tests/views/graph.test.ts`, `tests/views/node-item.test.ts`

**Interfaces:**
- Consumes: Task 8's `Column`, `columnOf`, `provides` edge kind.
- Produces:
  - `Entry.plugin?: string`: the full plugin id (`fromPlugin`) when the entry's only source is the plugin layer; unset otherwise.
  - `graph(items, plugins, opts: { project?: string; showOff: boolean; name: (p: string) => string; expanded?: string })`, where `expanded` is a plugin id.
  - `Node.plugin?: string` on plugin nodes, folded nodes and members; folded node id `fold:<pluginId>:<column>`; a plugin node keeps `entry:plugins:<id>` (created even when only its members exist).
  - Folded node label `<short name> · <counts>` with counts by noun (`3 hooks, 4 skills`), `group` the column.
  - `representative(items, nodeId, project?)` resolves `fold:` ids to the first item that plugin provides in that column.

- [ ] **Step 1: Write failing tests.**
  - relations: a plugin skill, server, hook and agent each get `plugin` set to their `fromPlugin`; a plugin agent that also exists as a project agent keeps `plugin` unset.
  - graph: a plugin with 3 skills, 2 servers and 1 hook gives one folded node in each of Skills, MCP and Hooks (counts in the label) and `provides` edges from the plugin node; none of the member nodes exist; with `expanded` set to that plugin the folded nodes are replaced by one node per member, each with a `provides` edge from the plugin node, and a second plugin stays folded; no folded node for a plugin with no members in that column; two plugins providing a skill of the same short name stay two folded rows; a plugin agent that also exists in a project is not folded and keeps its edges; `src:plugin` has no edge to a folded or member node.
  - `representative` returns an item for a `fold:` id and for the plugin node.
- [ ] **Step 2: Run** the three test files. Expected: FAIL.
- [ ] **Step 3: Implement** the signatures above in the files listed. Members of an expanded plugin keep their ordinary `entry:<kind>:<name>` ids.
- [ ] **Step 4: Run** the tests; PASS.
- [ ] **Step 5: Gates, then commit** `feat(map): fold what a plugin provides into one row per column`.

### Task 10: Agent relations

**Files:**
- Modify: `src/lib/views/graph.ts`
- Test: `tests/views/graph.test.ts`

**Interfaces:**
- Consumes: Task 9's folded nodes and ids; agent items whose `value` is `{ frontmatter, body }`.
- Produces:
  - `const agentUses: (agent: Item) => { skills: string[]; servers: string[] }` exported from `graph.ts`: the string entries of `frontmatter.skills` and of `frontmatter.mcpServers`; object (inline) entries are ignored; a plugin agent (`layer` `plugin`) returns no servers.
  - `uses` edges from the matching skill or server node (the folded row when that member is folded) to the agent node (the agent's folded row when folded).

- [ ] **Step 1: Write failing tests:** `agentUses` on frontmatter with strings, with an inline server object, with missing fields and on a plugin agent; graph: a project agent naming a global skill and a server draws one `uses` edge from each; a name that matches nothing draws none; a skill named `fmt:deploy` that sits in a folded plugin row draws the edge from that folded node; selecting the agent lights both through `related`.
- [ ] **Step 2: Run** `npx vitest run tests/views/graph.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `agentUses` and the edge pass in `graph()`. Match skills by entry name (`<plugin>:<name>` for plugin skills) and servers by entry name (`plugin:<plugin>:<name>` for plugin servers). Do not read `tools` or `disallowedTools`.
- [ ] **Step 4: Run** the tests; PASS.
- [ ] **Step 5: Gates, then commit** `feat(map): show the skills and servers an agent uses`.

### Task 11: Map page: expansion, 100% default, new anatomy

**Files:**
- Modify: `src/pages/Map.svelte`, `tests/mock/main.ts`, `tests/design.test.ts` only if a Map assertion legitimately changes

**Interfaces:**
- Consumes: `graph(..., { expanded })`, `Node.plugin`, `fold:` ids, `uses` and `provides` edges, `agentUses`, `KINDS`, `zoom.ts` (`step`, `anchor`, `clamp`, `MIN`, `MAX`, `fit`).

- [ ] **Step 1: Implement the page.**
  - **Expansion:** the pinned node's `plugin` is passed as `expanded`; selecting a plugin node, a folded node or a member of an expanded plugin pins it and keeps that plugin open; selecting another node, the same node again, or pressing Escape closes it. If the pinned id disappears (project change, collapse) clear the pin.
  - **Zoom:** the map opens at 100% and returns to 100% on a project change. Remove the fit-on-open and refit effects and the `manual` flag; `Fit` stays a button that calls `fit()`, the percent button resets to 100%.
  - **Nodes:** a folded node shows the plugin chip (Plugin layer mark), the label with counts and no beaten tag; a member of an expanded plugin is an ordinary entry node. `provides` edges thin solid in `--layer-plugin`; `uses` edges thin dotted `--text-3`; legend gains one entry for each. The kind filter lists Hooks and no Settings; the svg `aria-label` names the new kinds.
  - **Detail line:** a plugin or folded node lists what the plugin provides by kind; an agent lists the skills and servers it uses (by name); everything else as before.
  - Tokens only, no new colours, no `{@html}`.
- [ ] **Step 2: Mock cases** in `tests/mock/main.ts`: a plugin that provides 12 skills, 3 hooks, 2 servers and an agent; a project agent whose frontmatter names a plugin skill and a global server; hooks in global settings; keep the earlier cases that still apply.
- [ ] **Step 3: Gates.** `npm run check` (0/0), `npx vitest run`, `npx vite build`.
- [ ] **Step 4: Look at it** on `/tests/mock/#/map` in light and dark at 900px and 1280px (same-origin iframe at exact widths if `resize_window` does nothing): opens at 100%; plugin rows fold and open on click and close on another click or Escape; `uses` edges light on selecting an agent; no overload; zoom controls and `ctrl+wheel` still work. State plainly if the browser tools fail.
- [ ] **Step 5: Commit** `feat(map): fold plugin contents, open at 100%, show agent relations`.

### Task 12: Docs

**Files:**
- Modify: `DESIGN.md`, `docs/ui-behaviour.md`, `README.md` if its Map line names the columns

- [ ] **Step 1: Update in place** (edit the existing Map passages, do not append new sections): `DESIGN.md` Map components (folded node, expanded members, `provides` and `uses` edge looks, no Settings column, Hooks column); `docs/ui-behaviour.md` Map section (columns and their order, folding and expansion rule, agent relations, 100% default and that Fit is only a button, no refit on resize, hooks drawn and settings keys not).
- [ ] **Step 2: Gates** (`npx vitest run` covers `tests/design.test.ts`), then commit `docs(map): plugin folding, hooks column and 100% default`.

---

### Task 13: Remove the Memory column

**Files:**
- Modify: `src/lib/views/graph.ts`, `src/lib/views/layout.ts`, `src/pages/Map.svelte` (the svg `aria-label` only), `docs/ui-behaviour.md`, `DESIGN.md`, `README.md`
- Test: `tests/views/graph.test.ts`, `tests/views/layout.test.ts`, `tests/views/node-item.test.ts`, `tests/mock/main.ts` only if a case existed for memory on Map

**Interfaces:**
- Produces: `type Column = "plugins" | "hooks" | "mcp" | "skills" | "agents"`; `columnOf("memory")` returns `undefined` (as `settings` does); `KINDS` in `layout.ts` is Plugins, Hooks, MCP servers, Skills and commands, Agents. The resolver and rules table keep memory (Effective needs it).

- [ ] **Step 1: Write failing tests.** Graph: a memory item (e.g. `CLAUDE.md` in global and project-shared) produces no node and no edge, and a source that defines only memory has no node. Layout: the columns come out as Sources then the five kinds in order; five populated kind columns fit `layout(g, 1080)` with `width <= 1080 + 0.001` and `colW >= 100`. Remove the memory cases from `graph.test.ts`, `layout.test.ts` and `node-item.test.ts`.
- [ ] **Step 2: Run** `npx vitest run tests/views`. Expected: FAIL.
- [ ] **Step 3: Implement.** Remove `memory` from `Column` and `KINDS`; `columnOf` gives `undefined` for it; drop the memory sentence in `rule()`; the svg `aria-label` names plugins, hooks, MCP servers, skills and agents.
- [ ] **Step 4: Update docs in place:** `docs/ui-behaviour.md` (column list, the `Loads` line now names hooks only, any memory sentence about Map), `DESIGN.md` (Map column order), `README.md` (Map line drops "memory file"). Do not touch the Inspector/Effective passages that describe memory.
- [ ] **Step 5: Gates** (`npm run check`, `npx vitest run`, `npx vite build`), look at `/tests/mock/#/map` once, then commit `feat(map): remove the memory column`.

---

## Self-review notes

- Spec coverage: rules table and doc test (1), Effective reads table (2), per-kind winners and unverified handling (3), graph with edge kinds and all-projects (4), columns, 1080px fit and zoom math (5), page, chips, tint, detail line, kind filter, zoom UI and mock cases (6), docs (7). Desktop neutral node and `claude-ai` via `itemLayer` are in Global Constraints and Task 4.
- Known limit: Effective still shows a single winner for the `noSingleWinner` settings keys; Map shows none. The agreement test skips them.
