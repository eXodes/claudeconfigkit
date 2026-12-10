# Map follows source relationships Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Map draws which source applies for every config kind, using one shared rules table, in the DESIGN.md language, with zoom and pan.

**Architecture:** `src/lib/relationships.ts` holds the per-kind rules (order, mode, settings exceptions) and is checked against `docs/config-relationships.md` by a test. `views/effective.ts` and a new pure resolver `views/relations.ts` read it. `views/graph.ts` turns resolved entries into source nodes, entry nodes and edges; `views/layout.ts` places them in one column per kind; `views/zoom.ts` holds the zoom math; `pages/Map.svelte` draws it.

**Tech Stack:** Svelte 5 runes, TypeScript, Vitest, vite (single-file build).

**Spec:** `docs/superpowers/specs/2026-12-10-map-relationships-design.md`. Reference rules: `docs/config-relationships.md`.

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

## Self-review notes

- Spec coverage: rules table and doc test (1), Effective reads table (2), per-kind winners and unverified handling (3), graph with edge kinds and all-projects (4), columns, 1080px fit and zoom math (5), page, chips, tint, detail line, kind filter, zoom UI and mock cases (6), docs (7). Desktop neutral node and `claude-ai` via `itemLayer` are in Global Constraints and Task 4.
- Known limit: Effective still shows a single winner for the `noSingleWinner` settings keys; Map shows none. The agreement test skips them.
