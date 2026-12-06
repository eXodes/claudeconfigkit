# Map Project Lens Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Choosing a project on the Map shows everything that reaches it (inherited from Global, plugin-provided, project-own) with on/off state and the reason.

**Architecture:** A pure `lensGraph` view builds the per-project graph from existing items: global and plugin servers and plugins, project plugin state (`enabledPlugins` items), and the existing `mcp-state` items for server on/off. `graph.ts`, `layout.ts` and `Map.svelte` learn two new edge kinds and a node `state`. No scanner change: project plugin items and `mcp-state` items already exist.

**Tech Stack:** Svelte 5 runes, TypeScript, vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-map-project-lens-design.md`

## Global Constraints

- Read-only page, no remote assets, no `{@html}`, theme variables only, no spec or plan references in code or tests.
- Server on/off comes only from the existing `mcp-state` items (so Map and Home agree). Plugin precedence: project-local over project-shared over user settings.
- Desktop and managed items never appear in the lens.
- Gates before the final commit of each task: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- Conventional Commits.

## Review Focus

- A project with no plugin entries and no `mcp-state` items: lens shows Global, the project and global servers all "on", no throw.
- A server with no `mcp-state` item for the project: treated as on.
- A plugin on globally but absent from the project: on. A plugin off globally with no project entry: not shown, and its servers not shown.
- Plugin server name clash with a global server of the same bare name: one node, no crash.
- Hiding disabled with every node off: the page shows its empty state, not a blank map.

## File Structure

- `src/lib/views/graph.ts`: new edge kinds and node fields, `related` and `highlight` updates.
- `src/lib/views/lens.ts` (new): `lensGraph`, `withoutOff`.
- `src/lib/views/layout.ts`: parent relation covers the new edge kinds.
- `src/pages/Map.svelte`: lens mode rendering and the "Show disabled" toggle.
- `tests/views/lens.test.ts` (new), `tests/views/graph.test.ts` (updates).

---

### Task 1: Lens graph model

**Files:**
- Modify: `src/lib/views/graph.ts`, `src/lib/views/layout.ts`
- Create: `src/lib/views/lens.ts`
- Test: `tests/views/lens.test.ts`, `tests/views/graph.test.ts`

**Interfaces:**
- Produces (graph.ts):
  - `Node = { id; label; group; warn?: string; state?: "on" | "off"; reason?: string; detail?: string }`
  - `Edge.kind = "provides" | "overrides" | "inherits" | "disabled"`
  - `related` walks every edge kind except `overrides`.
  - `highlight` with `conflicts: true` seeds nodes that have `warn` or `state === "off"`.
- Produces (lens.ts):
  - `lensGraph(items: Item[], project: string, name?: (p: string) => string): { nodes: Node[]; edges: Edge[] }`
  - `withoutOff(g: { nodes: Node[]; edges: Edge[] }): { nodes: Node[]; edges: Edge[] }`: drops `state === "off"` nodes and every edge touching them.
- Consumes: `Item` and `McpState` (`src/lib/scan/mcp-state.ts`; the `mcp-state` item's `name` is the bare server name, or `plugin:<plugin id before @>:<server>` for plugin servers, and `value.enabled`, `value.locked?`).

- [ ] **Step 1: Write failing tests in `tests/views/lens.test.ts`** (use an `item()` helper like `graph.test.ts`; an `mcpState(project, name, enabled, locked?)` helper builds `kind: "mcp-state"`, `layer: "project-local"` items with `value: { origin: "user", enabled, locked? }`)
  - `inherits global servers and plugins`: global `mcp` (`fs`), global plugin `pl@m` = true with a plugin-layer server `ps` (`fromPlugin: "pl@m"`). Edges: `layer:global>mcp:fs:inherits`, `layer:global>plugin:pl@m:inherits`, `plugin:pl@m>mcp:ps:provides`. Every node `state === "on"`. Project node exists with no edges.
  - `server disabled in the project`: `mcpState("/p","fs",false)` gives `mcp:fs` `state "off"`, `reason "Disabled in this project"`, and edge `layer:global>mcp:fs:disabled` (no `inherits`). With `locked: "Disabled in shared settings"` the reason is that text.
  - `plugin disabled by project settings`: global `pl@m` true plus project-shared `pl@m` false for `/p` gives plugin `state "off"`, `reason "Disabled in this project"`, edge `layer:global>plugin:pl@m:disabled`, and its server `ps` off with `reason "Plugin disabled here"` and a `disabled` edge from the plugin.
  - `plugin enabled only by the project`: global `pl@m` false plus project-local `pl@m` true gives the plugin `on`, edge `project:/p>plugin:pl@m:provides`, `detail "Enabled in this project"`. Global false with no project entry: no `plugin:pl@m` node and no `mcp:ps` node.
  - `local settings beat shared beat user`: user true, shared false, local true gives on; user true, shared true, local false gives off.
  - `project's own server`: project-shared `mcp` `own` gives `project:/p>mcp:own:provides` and `detail "Defined in this project"`.
  - `ignores desktop, managed and other projects`: a desktop server, a managed server, and a `/q` project server and `/q` mcp-state are absent from the result.
  - `withoutOff removes off nodes and their edges`.
  - `empty items gives Global and the project only` (no throw).
- [ ] **Step 2: Update `tests/views/graph.test.ts`**: `related` follows an `inherits` and a `disabled` edge both ways but not `overrides`; `highlight(..., conflicts: true)` includes a node with `state: "off"` and no `warn`. In the layout describe: a child whose only parent edge is `inherits` is ordered by that parent's row (reuse the barycenter test shape with `inherits` edges).
- [ ] **Step 3: Run `npx vitest run tests/views`.** Expected: new tests FAIL.
- [ ] **Step 4: Implement**
  - `graph.ts`: widen the types; `related` skips only `overrides`; `highlight`'s conflict seed adds `|| n.state === "off"`.
  - `layout.ts`: the parent relation ignores only `overrides` edges (was: only `provides` counted).
  - `lens.ts`: build as in the spec's Design section. Plugin ids come from `plugin` items in the global layer and in this project's `project-shared`/`project-local` layers; effective state is local over shared over user, and a plugin is in scope when it is on at user level or has any project entry. Server state looks up the project's `mcp-state` item by bare name, or by `plugin:<id before "@">:<server>` for plugin servers, defaulting to on; a plugin that is off here turns its servers off with reason "Plugin disabled here". Reason for an off server is the `locked` text when present, else "Disabled in this project". Details: "Inherited from Global", "From plugin <id>", "Defined in this project", "Enabled in this project". Edge kind `disabled` replaces `inherits`/`provides` into an off target. Reuse `baseName` as the default `name`.
- [ ] **Step 5: Run `npx vitest run`.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(map): lens graph with inheritance and disabled state`. (`npm run check` may fail on `Map.svelte` only if the widened types break it; fix any such type error in this task.)

---

### Task 2: Lens mode in the Map page

**Files:**
- Modify: `src/pages/Map.svelte`

**Interfaces:**
- Consumes: `lensGraph`, `withoutOff` (Task 1), the widened `Node`/`Edge`.

- [ ] **Step 1: Implement in `Map.svelte`**
  - When `project` is set, `g = lensGraph(<items filtered like today>, project, name)`, and `withoutOff(g)` when "Show disabled" is cleared. With no project, `graph(...)` as today.
  - Toolbar: a "Show disabled" checkbox (default on), visible only when a project is chosen.
  - Edges: `inherits` is a solid bezier like `provides`; `disabled` is a dashed muted bezier (use `--text-3`). Both dim like other edges.
  - Nodes with `state === "off"`: label struck through and muted, a small "off" marker where warned nodes show ⚠, full reason in `<title>`.
  - Detail bar: show `focused.detail`, and for an off node its reason, next to the label.
  - Legend in lens mode: provides, inherited, disabled here. Overview legend unchanged.
  - `aria-pressed`, keyboard and pin behavior unchanged. The empty state covers "every node hidden".
- [ ] **Step 2: Run the gates.** `npm run check` (0/0), `npx vitest run`, `npx vite build`. Expected: all pass.
- [ ] **Step 3: Commit** `feat(map): project lens with inherited and disabled items`
