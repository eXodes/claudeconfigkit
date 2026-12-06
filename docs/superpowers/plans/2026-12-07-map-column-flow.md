# Map Column Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Map page readable and useful at 60+ MCP servers, with trace, search and conflict highlighting.

**Architecture:** `graph.ts` stays the pure model (adds warnings, drops the pairwise duplicates edge, adds focus helpers). `layout.ts` becomes a three-column layout with barycenter ordering. `Map.svelte` renders it as SVG rows with bezier edges, a toolbar and a detail bar.

**Tech Stack:** Svelte 5 runes, TypeScript, vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-07-map-column-flow-design.md`

## Global Constraints

- Single-file build, no remote assets, no `{@html}`.
- Theme variables only (`--accent`, `--warn`, `--text`, `--text-2`, `--text-3`, `--s*`, `--t-*`).
- Code and tests carry no spec or plan references.
- Read-only page: no writes.
- Gates before every task-ending commit: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- Conventional Commits.

## Review Focus

- Empty item list: `graph` and `layout` return empty results and the page shows "Nothing to show for this selection." without throwing.
- Pinned node that disappears after the Project select changes: `highlight` ignores it and falls back to no focus.
- Search with no match: everything dims and the page says "No match".
- MCP server defined twice by the same owner: no warning (only distinct owners count).
- Very long labels (`claude-ai-Google-Calendar@…`): truncated to the column width with the full text in `<title>`.

## File Structure

- `src/lib/views/graph.ts`: model, warnings, `related`, `highlight`.
- `src/lib/views/layout.ts`: column layout.
- `src/pages/Map.svelte`: rendering and interaction.
- `tests/views/graph.test.ts`: all pure-function tests (graph, related, highlight, layout).

---

### Task 1: Graph model: warnings, flipped plugin edge, focus helpers

**Files:**
- Modify: `src/lib/views/graph.ts`
- Test: `tests/views/graph.test.ts`

**Interfaces:**
- Produces:
  - `type Node = { id: string; label: string; group: "layer" | "project" | "plugin" | "mcp"; warn?: string }`
  - `type Edge = { from: string; to: string; kind: "provides" | "overrides" }`
  - `graph(items, filter, name?)` (same signature as today)
  - `related(g: { nodes: Node[]; edges: Edge[] }, ids: string[]): Set<string>`: the ids plus all ancestors and descendants over `provides` edges.
  - `highlight(g, o: { focus?: string; query: string; conflicts: boolean }): Set<string> | null`: `null` means nothing is active (everything lit).

- [ ] **Step 1: Update and add failing tests in `tests/views/graph.test.ts`**
  - In "builds nodes and edges": expect `layer:global>plugin:pl@m:provides`, no edge ending in `:duplicates`, and keep the other expectations except the duplicates one.
  - `it("warns on servers defined in several places")`: with the module's `items`, `mcp:fs` has `warn` equal to `"Defined in 2 places: Desktop, Global"` (owner labels sorted by id), and `mcp:only` has no `warn`.
  - `it("warns when a project overrides Global")`: `project:/p` has `warn` equal to `"Overrides Global: model"`.
  - `it("does not warn for one owner defining a server twice")`: two global `fs` items give no `warn`.
  - `it("related walks ancestors and descendants")`: `related(g, ["plugin:pl@m"])` contains `layer:global` and the plugin; `related(g, ["mcp:fs"])` contains `layer:desktop` and `layer:global`; it does not contain `project:/p`.
  - `it("highlight combines focus, query and conflicts")`: no focus, empty query, `conflicts: false` gives `null`; `query: "FS"` matches case-insensitively and includes `mcp:fs` and its owners; `conflicts: true` includes every node with a `warn` and their related sets; a `focus` id missing from the graph is ignored (falls through to the other filters, here `null`); when `focus` is valid it wins over query and conflicts.

- [ ] **Step 2: Run `npx vitest run tests/views/graph.test.ts`.** Expected: the new and changed tests FAIL.

- [ ] **Step 3: Implement in `src/lib/views/graph.ts`**
  - Remove the `duplicates` edge kind and its loop. Flip the plugin edge to `edge("layer:global", owner, "provides")`.
  - After the item loop, set `warn` on each `mcp:` node whose `owners` set has more than one distinct owner (`"Defined in N places: " + labels joined by ", "`, labels from `nodes`, ordered by owner id).
  - Track the overlapping setting keys per project (the project keys that also exist in `globalKeys`, sorted) and set `warn: "Overrides Global: " + keys.join(", ")` on that project node. The `overrides` edge stays.
  - `related`: build parent and child maps from `provides` edges and walk both directions. `highlight`: the focus applies only when it names a node in `g`; otherwise the query (case-insensitive substring on label) and `conflicts` (nodes with `warn`) apply together as an intersection when both are active. Return `related(g, seeds)`, or `null` when nothing is active.

- [ ] **Step 4: Run `npx vitest run tests/views/graph.test.ts`.** Expected: PASS (the old layout test still passes until Task 2).

- [ ] **Step 5: Commit** `feat(map): warnings and focus helpers in the graph model`

---

### Task 2: Column layout

**Files:**
- Modify: `src/lib/views/layout.ts`
- Test: `tests/views/graph.test.ts` (replace the existing `layout` describe)

**Interfaces:**
- Consumes: `Node`, `Edge` from Task 1.
- Produces:
  - `export const ROW_H = 28`, `HEAD = 28`, `PAD_L = 24`, `GAP = 56`
  - `layout(g, width: number): { pos: Record<string, { x: number; y: number }>; colW: number; height: number }`: `x` is the left edge of the node box and `y` is the row center. `colW = (width - PAD_L - 2 * GAP) / 3`. Columns sit at `PAD_L + col * (colW + GAP)`: layer and project are column 0, plugin is column 1, mcp is column 2. `y = HEAD + i * ROW_H + ROW_H / 2`. `height = HEAD + ROW_H * (longest column length)`, and with no nodes it is `HEAD`.

- [ ] **Step 1: Replace the layout tests**
  - `it("puts groups in three columns")`: `x` of `layer:desktop`, `plugin:pl@m` and `mcp:fs` equals `PAD_L`, `PAD_L + colW + GAP` and `PAD_L + 2 * (colW + GAP)`.
  - `it("orders column 0 as layers then projects")`: Desktop and Global come before `project:/p` and `project:/q`.
  - `it("orders children by the average row of their parents")`: with a custom graph where `mcp:a` hangs off the second source and `mcp:b` off the first, `mcp:b` gets the smaller `y` regardless of id.
  - `it("is deterministic and sizes the height")`: two runs deep-equal, `height === HEAD + ROW_H * longestColumn`, and an empty graph returns `height === HEAD` and an empty `pos`.

- [ ] **Step 2: Run `npx vitest run tests/views/graph.test.ts`.** Expected: layout tests FAIL.

- [ ] **Step 3: Implement `layout` in `src/lib/views/layout.ts`**
  - Column 0 order: layer nodes (`layer:desktop` before `layer:global`), then projects by label, ties by id.
  - Columns 1 and 2: sort by the mean row index of parents (nodes connected by a `provides` edge in column 0 or 1), ties by id. Nodes without parents sort last. Plugins use their parent Global's row, and MCP servers use their owners' rows (plugin rows for plugin-owned servers).
  - `colW` is clamped at a minimum of 80.

- [ ] **Step 4: Run the tests.** Expected: PASS.

- [ ] **Step 5: Commit** `feat(map): three-column layout with crossing-aware ordering`

---

### Task 3: Map page

**Files:**
- Modify: `src/pages/Map.svelte`

**Interfaces:**
- Consumes: `graph`, `related`, `highlight`, `Node` (Task 1); `layout`, `ROW_H`, `HEAD`, `PAD_L` (Task 2); `representative`, `href`, `truncate`, `projectName` as today.

- [ ] **Step 1: Rework `Map.svelte`**
  - State: `choice`, `width` (ResizeObserver as today), `query`, `conflicts`, `hover` and `pinned` (node ids).
  - `focus = $derived(pinned ?? hover)` and `lit = $derived(highlight(g, { focus, query, conflicts }))`. Nodes and edges not in `lit` (edges need both ends lit) get a `dim` class (opacity 0.15, with a transition).
  - Markup order: the header with the Project select, a toolbar (`input type="search"` with a label, and a "Conflicts only" checkbox), a detail bar (`aria-live="polite"`: full label, `warn` text, and an "Open on Home" link built with `representative()` and `href("home", id)` when a node is pinned), then the SVG.
  - SVG: column headers ("Sources", "Plugins", "MCP servers") at `y = HEAD / 2`. Provides edges are cubic beziers from `x + colW` to the child's `x` with horizontal control points. Overrides edges are dashed arcs on the left of column 0 (control point at `PAD_L / 2`). Nodes are `<g role="button" tabindex="0" aria-pressed>` with a rounded `rect` of width `colW` and height `ROW_H - 4`, a truncated label (`truncate(label, floor(colW / 7))`, full text in `<title>`) and a ⚠ glyph at the right edge when `warn` is set. `pointerenter` and `pointerleave` set `hover`. Click, Enter or Space toggle `pinned`. Escape (on the SVG wrapper) clears it.
  - Empty and filter states: keep "Nothing to show for this selection."; show "No match" when `query` is non-empty and `lit` is empty.
  - Legend: provides, overrides, ⚠ conflict (drop the duplicates entry).
  - A pinned id absent from `g` is reset in an `$effect`.

- [ ] **Step 2: Run the gates.** `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`. Expected: all pass.

- [ ] **Step 3: Visual check in the app.** Run the `run` skill (or `/publish-artifact preview`) and confirm with real data: full labels, vertical scroll, hovering a server lights its owners, Conflicts only dims the rest, "Open on Home" lands on the item, keyboard focus and Enter work.

- [ ] **Step 4: Commit** `feat(map): column-flow map with trace, search and conflict highlighting`
