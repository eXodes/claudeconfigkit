# Design language Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give ClaudeConfigKit a layer-based visual identity (a layer mark on every value and file), a calmer hierarchy, layout tokens, and a rewritten `DESIGN.md`.

**Architecture:** One pure helper (`layerMark`) maps a layer key to a letter or icon plus a label. One small component (`LayerMark.svelte`) renders the chip from seven new colour tokens. The tree view model carries a `layer` per row; other pages derive it from the item they already have. `DESIGN.md` and `src/app.css` stay in step through the existing drift test, extended for the new tokens.

**Tech Stack:** Svelte 5 (runes), TypeScript, Vitest, plain CSS custom properties. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-09-design-language-design.md`

## Global Constraints

- No new npm dependency; no remote script, style, font or image (`tests/build.test.ts` must pass).
- No `{@html}` with config values or Claude output; no wrapper component around a native element just to style it.
- Do not touch `src/lib/write.ts`, `src/lib/actions.ts`, `src/lib/history/`, `src/lib/claude/redact.ts`, `src/lib/claude/tools.ts`, `src/lib/platform/host.ts` or the `index.html` manifest.
- Keep the warm palette, system font and accent. No token renames.
- A layer is never shown by colour alone: every chip has `title` and `aria-label` with the full layer name.
- Text contrast is WCAG AA (4.5:1) in light and dark, including chip text on its 14% tint.
- Works at the 900px minimum window width. The landing page stays light-only.
- Layout sizes are tokens: `--side-w` 200px, `--bar-h` 36px, `--row-h` 28px, `--inspector-min` 260px.
- Plan task numbers and spec section refs never appear in code, tests or comments.
- Gates before each task's commit: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- Conventional Commits. Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- A tree section whose rows all share one source shows no chips (not a chip on every row).
- A synced plugin or claude.ai connector row shows the cloud, not the plug.
- A Timeline file whose item no longer exists shows no mark and no error.
- A long row name next to a chip still truncates at the 900px minimum width without pushing the count off-row.
- Chip text meets 4.5:1 on its tint in dark mode, not only in light.

## File Structure

- Create `src/lib/views/layer.ts`: `LayerKey`, `layerMark`, `mixesLayers`.
- Create `src/components/LayerMark.svelte`: the chip.
- Create `docs/ui-behaviour.md`: behaviour rules moved out of `DESIGN.md`.
- Modify `src/lib/views/tree.ts`, `src/components/{Tree,Inspector,Sidebar,Overview,Icon,Editor}.svelte`, `src/pages/{Effective,Timeline,Map,Landing}.svelte`, `src/App.svelte`, `src/app.css`, `src/lib/checks/*.ts`, `DESIGN.md`, `tests/design.test.ts`, `tests/mock/main.ts`.
- Tests: `tests/layer.test.ts` (new), `tests/design.test.ts`, existing tree view tests (find with `grep -l views/tree tests`), `tests/checks.test.ts` or the existing check tests.

---

### Task 1: Layout tokens

**Files:**
- Modify: `DESIGN.md` (front matter: `spacing.layout`), `src/app.css`, `tests/design.test.ts`, `src/App.svelte`, `src/components/Sidebar.svelte`, `src/components/Tree.svelte`, `src/components/Editor.svelte`

**Interfaces:**
- Produces: CSS properties `--side-w`, `--bar-h`, `--row-h`, `--inspector-min`; badge radius uses `--r-full`.

- [ ] **Step 1: Failing tests in `tests/design.test.ts`.** Extend `cssName` so `spacing.layout.<name>` maps to `--<name>`. Add test `layout sizes are tokens, not literals` asserting: `css.light` contains `--side-w: 200px`, `--bar-h: 36px`, `--row-h: 28px`, `--inspector-min: 260px`; and, reading the five component files, none contains `200px` in a grid column, `height: 36px`, `min-height: 28px`, or a `font:`/`font-size:` pixel literal (Editor).
- [ ] **Step 2: Run `npx vitest run tests/design.test.ts`; expect FAIL** (tokens missing).
- [ ] **Step 3: Add `spacing.layout` group to `DESIGN.md` front matter and the four properties to `:root` in `src/app.css`.** Replace literals: `src/App.svelte` (`grid-template-columns` and `.drag` height), `src/components/Sidebar.svelte` (`.drag` height), `src/components/Tree.svelte` (row `min-height`), `src/components/Editor.svelte` (`font-size: 12px` becomes `var(--t-sm)`, the `font:` shorthand uses `var(--mono)`), `.badge` radius becomes `var(--r-full)` in `src/app.css`.
- [ ] **Step 4: Run `npx vitest run tests/design.test.ts`; expect PASS.**
- [ ] **Step 5: Gates, then commit** `refactor(design): layout sizes as tokens`.

---

### Task 2: Layer colour tokens and chip style

**Files:**
- Modify: `DESIGN.md` (front matter `colors.light.layer-*`, `colors.dark.layer-*`), `src/app.css`, `tests/design.test.ts`

**Interfaces:**
- Produces: CSS properties `--layer-managed`, `--layer-desktop`, `--layer-global`, `--layer-project`, `--layer-local`, `--layer-plugin`, `--layer-claude-ai` in both schemes; class `.layer-chip` (16px tall pill, `--r-full`, `--t-xs`, weight 600, `--mono`) that reads `--hue` and sets text `var(--hue)` and background `color-mix(in srgb, var(--hue) 14%, var(--panel))`.

- [ ] **Step 1: Failing test `layer chips meet AA contrast`** in `tests/design.test.ts`. For each of the seven names and each scheme, take the hex from `tokens[scheme]`, compute the tint as a 14% mix over that scheme's `--panel` and `--bg`, and assert contrast ≥ 4.5 against both (write a small `contrast(hexA, hexB)` helper in the test using the WCAG relative-luminance formula; layer values are hex literals, not references). Also assert none of the seven equals `--err`, `--warn` or `--ok` in its scheme.
- [ ] **Step 2: Run; expect FAIL** (tokens missing).
- [ ] **Step 3: Choose seven muted, warm-leaning hex hues per scheme** that pass, add them to `DESIGN.md` front matter and `src/app.css` (`:root` and the dark block), and add `.layer-chip` to `src/app.css`. The 14% tint is CSS `color-mix` (add no token); nothing else is exempted.
- [ ] **Step 4: Run; expect PASS.** Also run the "app.css has no token DESIGN.md lacks" test (it covers the new names).
- [ ] **Step 5: Gates, then commit** `feat(design): layer colour tokens and chip style`.

---

### Task 3: `layerMark` helper, icons and `LayerMark.svelte`

**Files:**
- Create: `src/lib/views/layer.ts`, `src/components/LayerMark.svelte`, `tests/layer.test.ts`
- Modify: `src/components/Icon.svelte` (add `plug` and `cloud` to `IconName` and draw them on the 16px grid, stroke 1.5)

**Interfaces:**
- Produces in `layer.ts`:
  - `type LayerKey = Layer | "claude-ai"` (`Layer` from `src/lib/scan/tracked.ts`).
  - `type Mark = { key: LayerKey; letter?: string; icon?: IconName; label: string; token: string }`.
  - `layerMark(key: LayerKey): Mark`. Letters and labels: `managed` M "Managed", `desktop` D "Claude Desktop", `global` G "Global", `project-shared` P "Project", `project-local` L "Project local", `plugin` icon `plug` "Plugin", `claude-ai` icon `cloud` "claude.ai". `token` is the property name, for example `--layer-project` for both project keys' own tokens (`--layer-project`, `--layer-local`).
  - `mixesLayers(rows: { layer?: LayerKey }[]): boolean`, true when at least two distinct defined layers appear.
- `LayerMark.svelte` props: `{ layer: LayerKey; size?: number }`. Renders a `<span class="layer-chip" style="--hue: var(token)" title={label} aria-label={label} role="img">` with the letter or `<Icon>`.

- [ ] **Step 1: Failing tests in `tests/layer.test.ts`:** `layerMark` returns the letter, label and token above for all seven keys (one assertion block per key); `mixesLayers([])` and a single-source list are false; a list with `global` and `plugin` is true; undefined layers are ignored.
- [ ] **Step 2: Run `npx vitest run tests/layer.test.ts`; expect FAIL** (module missing).
- [ ] **Step 3: Implement `layer.ts`, the two icon paths and `LayerMark.svelte`.**
- [ ] **Step 4: Run tests; expect PASS.**
- [ ] **Step 5: Gates, then commit** `feat(ui): layer mark helper and chip`.

---

### Task 4: Tree rows carry a layer and show chips

**Files:**
- Modify: `src/lib/views/tree.ts`, `src/components/Tree.svelte`, the existing tree view test file

**Interfaces:**
- Consumes: `LayerKey`, `mixesLayers` from Task 3; `LayerMark` component.
- Produces: `Row` gains `layer?: LayerKey`. `Sourced` gains `layer: LayerKey`; `bySource` copies it onto the row.

- [ ] **Step 1: Failing tests in the tree view tests** (use the existing fixtures style there): a project's own `.claude/settings.json` row has layer `project-shared`; its `settings.local.json` row has `project-local`; an inherited global row has `global`; a managed row has `managed`; a plugin-provided row has `plugin`; a synced plugin row, a connector MCP row and a `SYNCED_SKILL` skill row have `claude-ai`. A pure-global section's rows are all `global` (so `mixesLayers` is false for it).
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Set `layer` at each `Sourced` construction in `fileRows`, `mcpRows` and `pluginRows`** (MCP origin mapping: managed to `managed`, user to `global`, connector to `claude-ai`, plugin to `plugin`, local to `project-local`, project to `project-shared`; plugin rows use rank: managed, claude-ai, own to `project-shared`, otherwise `global`). Drop the word `local` from the detail text of own `project-local` rows (the chip carries it). In `Tree.svelte`, render `<LayerMark>` before the name when `mixesLayers(section rows)`; keep `.detail` for state words; the chip never shrinks (`flex: none`) and the name truncates.
- [ ] **Step 4: Run; expect PASS.** Update any existing assertion that expected `local` in detail text.
- [ ] **Step 5: Gates, then commit** `feat(tree): layer mark on mixed-source sections`.

---

### Task 5: Marks in Inspector, Effective, Timeline and Map

**Files:**
- Modify: `src/components/Inspector.svelte`, `src/pages/Effective.svelte`, `src/pages/Timeline.svelte`, `src/pages/Map.svelte`, `tests/layer.test.ts`

**Interfaces:**
- Consumes: `LayerMark`, `layerMark`, `LayerKey`.

- [ ] **Step 1: Failing test in `tests/layer.test.ts`:** a pure helper `markFor(items: Item[], file: string): LayerKey | undefined` (add to `layer.ts`) returns the layer of the first item whose `file` matches, `claude-ai` for a `SYNCED_SKILL` item, and `undefined` for an unknown file.
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Implement `markFor`, then wire the marks:** Inspector replaces the layer `badge` (the `LAYER[item.layer]` span in the meta line) with `<LayerMark>` before the kind badge; Effective puts a chip beside each of the four column headers (D, G, P, L) and in the "wins in" link text; Timeline file lines show `markFor(app.items, f.path)` when defined; Map layer nodes take the hue stroke via `var(--layer-*)` and draw the letter (use a `<text>`; plugin and claude.ai nodes use the same colour with their letter-less icon omitted in SVG, label via `<title>`).
- [ ] **Step 4: Run tests; expect PASS.**
- [ ] **Step 5: Gates, then commit** `feat(ui): layer mark in inspector, effective, timeline and map`.

---

### Task 6: Hierarchy fixes

**Files:**
- Modify: `src/components/Sidebar.svelte`, `src/app.css` (disabled primary), `src/lib/checks/types.ts` and each check in `src/lib/checks/`, `src/components/Overview.svelte`, check tests

**Interfaces:**
- Produces: `Check` gains `title: string`. `src/lib/checks/index.ts` exports `checkTitle(id: string): string` (returns the title, or the id when unknown).

- [ ] **Step 1: Failing tests:** every entry in `CHECKS` has a non-empty `title` in sentence case (first letter upper, not all-caps); `checkTitle("mcp-duplicate")` returns that check's title; `checkTitle("nope")` returns `"nope"`. A design test asserts `button.primary:disabled` in `src/app.css` does not use `var(--primary)` as its background.
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Add titles to all eight checks, `checkTitle`, use it for the group heading in `Overview.svelte` (and drop the tracked-capitals style on that heading), dim idle sidebar links to `--text-2` with icons in `--text-3` (active link unchanged), and give `button.primary:disabled` the neutral surface with `--text-3`.**
- [ ] **Step 4: Run; expect PASS.**
- [ ] **Step 5: Gates, then commit** `feat(ui): calmer nav, readable check titles, neutral disabled primary`.

---

### Task 7: DESIGN.md rewrite and behaviour doc

**Files:**
- Modify: `DESIGN.md`
- Create: `docs/ui-behaviour.md`
- Modify: `tests/design.test.ts`

- [ ] **Step 1: Failing tests in `tests/design.test.ts`:** `DESIGN.md` Overview contains the brief sentence "Chrome recedes; the config is the content." and the four principle names ("Layers are the story", "Work over chrome", "Structure felt, not seen", "Text is the interface"); `DESIGN.md` references `@docs/ui-behaviour.md` and the file exists; `DESIGN.md` mentions "Layer mark" and "Icons"; it contains neither "Tree row:" nor "State toggle:" (moved).
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Rewrite `DESIGN.md` body per the spec** (brief, principles, audience, density; typography role table; layout regions and tokens plus the 900px minimum; Layer mark and Icons entries; Do's and Don'ts additions). Keep the front matter in sync with Tasks 1 and 2. Move the Tree row, Inspector, State toggle, Expandable table row and List rows behaviour text to `docs/ui-behaviour.md` unchanged in meaning.
- [ ] **Step 4: Run; expect PASS.**
- [ ] **Step 5: Gates, then commit** `docs(design): brief, principles and layer mark; move behaviour rules`.

---

### Task 8: Landing, mock data and visual check

**Files:**
- Modify: `src/pages/Landing.svelte`, `tests/mock/main.ts`, `docs/screenshot.png`

- [ ] **Step 1: Extend `tests/mock/main.ts`** so managed, Desktop, plugin and claude.ai (synced plugin, connector MCP, synced skill) items all exist alongside project shared and local items.
- [ ] **Step 2: Update the `.preview` mock in `Landing.svelte`** with chips (static markup using the same `.layer-chip` class) and the dimmer nav. It stays light-only; use ramp tokens only where `.landing` already does. The existing landing tests in `tests/design.test.ts` must still pass.
- [ ] **Step 3: Visual check.** Run `npx vite`, open `/tests/mock/`; check Home tree, Inspector, Effective, Map, Timeline and Overview in light, dark (emulate `prefers-color-scheme`) and at 900px width; confirm no chip clips, each chip has a readable label on tab or hover, and hues are visibly apart from error, warning and ok. Fix any defect found in the owning file.
- [ ] **Step 4: Regenerate `docs/screenshot.png`** from the landing preview (same capture method as the earlier screenshot commit; transparent background).
- [ ] **Step 5: Gates, then commit** `feat(landing): preview shows layer marks`.

---

## Self-review

- **Spec coverage:** brief and principles, typography roles, layout, Layer mark and Icons, do's and don'ts, behaviour doc (Task 7); layer tokens and contrast (Task 2); mark helper, icons, component (Task 3); tree rule and claude.ai handling (Task 4); Inspector, Effective, Timeline, Map (Task 5); sidebar, check titles, disabled primary (Task 6); layout tokens (Task 1); landing, screenshot, mock, visual check (Task 8).
- **Types:** `LayerKey`, `Mark`, `layerMark`, `mixesLayers`, `markFor`, `checkTitle` are defined in Tasks 3, 5 and 6 and used with those names after.
- **Proportion:** each task carries only signatures, values and assertions the spec pins.
