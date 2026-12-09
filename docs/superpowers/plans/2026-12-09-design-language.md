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

---

# Part 2: Strata (second pass)

Tasks 1 to 8 are built and on the open PR. The owner reviewed it and asked for a bolder look, so the spec was amended in place (see its "Strata" sections and "Second-pass additions"). Tasks 9 to 16 implement that, in order, on the same branch. The earlier global constraints still apply, except where the spec amendment replaces them: the warm palette no longer stays (superseded: Task 17 restores the warm palette), token names may change where the palette swap makes one false, and letters M D G P L are removed.

## Part 2 Global Constraints

- System font stacks only: titles `ui-serif, "New York", Georgia, serif` (weight 600, slight negative tracking, page title and Inspector item name only), body `system-ui`, code `ui-monospace`. No bundled or remote font.
- Palette (amended after Task 16): the previous warm palette is restored by Task 17 (warm `grey-*` ramp, terracotta `accent-*` ramp and the original semantic tokens from commit `ec0952f`). Tasks 9 to 16 built a cool chalk-and-ink palette; the owner preferred the warm one and Task 17 reverses it. The cool values (paper `#F0F2EE`, ink `#14181F`, graphite `#566070`, line `#D8DCD5`) no longer apply.
- Layer hues (light / dark): managed `#5B3FD0` / `#A594FF`; desktop `#7A4A8C` / `#D3A0E6`; global `#0E7C86` / `#4FC3CF`; project `#2D6AE3` / `#7EA8FF`; local `#9F5409` (light moves, see Task 9) / `#F0A55A` (superseded by the warm restore: local ships as berry plum `#b0287a` / `#f27ac8`; the spec's layer table has the shipped values); plugin `#5E7A1E` / `#B4D467`; claude-ai `#3A6E8F` / `#8CC4E8`.
- Contrast: icon on its 14% tint at least 3:1; text on a solid layer fill at least 4.5:1; `--on-layer` is `#fff` in light and `var(--grey-900)` (`#1f1e1c`) in dark (the cool `#14181F` is superseded by the warm restore); `--text-2` and `--text-3` stay AA on bg, panel and side.
- Accent: the terracotta accent returns in Task 17 (focus ring, selection, links, primary button use it as before); no `--focus` token.
- `err`, `warn`, `ok` keep their values; light `local` must differ clearly from both `warn` (`#93600a`) and `err` (`#b3261e`); tests assert it.
- A layer is never shown by colour alone: icon plus name text (or `title`/`aria-label`), and "applies" text on the applying Inspector row.
- Only winning rows and cells get a layer-hue fill. Hollow rows use `--line` outline, struck mono value, `--text-2` name.
- What applies follows `effective()`: override mode has one winner; merge and all modes mark every contributing layer as applying; a managed value applies whenever it exists and beats the others in override mode; Desktop is solid only when it wins, otherwise hollow without strike.

## Part 2 Review Focus

- A merge-mode key (for example `permissions`) set in two layers: both rows solid, none struck (Task 12).
- A key with a managed value in override mode: managed solid, every other row hollow and struck (Task 12).
- A key set only in Desktop, and a key set in Desktop and a Claude Code layer: Desktop solid in the first, hollow and not struck in the second (Task 12).
- A global or Desktop setting, or any non-setting item, shows no Layers section (Task 12 and Task 13).
- Winner text contrast on solid fills in dark mode (`--on-layer`, `#1f1e1c` since the warm restore, on the pastel fills), and band rows still legible at 900px (Tasks 9 and 16).

---

### Task 9: Strata palette tokens

> Superseded by Task 17: the cool palette and the `local` hue below were replaced by the warm restore; the shipped values are in the spec's layer table.

**Files:**
- Modify: `DESIGN.md` (front matter `colors`), `src/app.css`, `tests/design.test.ts`, `src/pages/Map.svelte`, `src/pages/Landing.svelte`, `src/pages/Effective.svelte`, `src/components/RestoreDialog.svelte`

**Interfaces:**
- Produces: cool `--grey-*` ramp (names kept); no `--accent*`; `--focus` (ink), `--on-layer`, `--serif` is Task 10's; seven `--layer-*` values replaced by the table above (light `local` moved); `--primary` is ink and `--on-primary` is paper; `--sel`, `--sel-text`, `--link` ink-based.

- [ ] **Step 1: Failing tests in `tests/design.test.ts`.** (a) `app.css` contains no `--accent` and `DESIGN.md` front matter has no `colors.accent`; (b) the focus rule regexes at the existing `:focus-visible` assertions use `var(--focus)` instead of `var(--accent)`; (c) `icons meet 3:1 on their tint`: for each of the seven `--layer-*` in both schemes, the hue against a 14% mix over `--panel` and `--bg` is at least 3 (replace the 4.5 chip-text test; keep the helper); (d) `text on a solid layer fill meets AA`: `--on-layer` against each `--layer-*` in both schemes is at least 4.5; (e) `light local differs from warn and err`: hex distance greater than a threshold you choose and justify in the test name, and not equal; (f) `primary text meets AA`: `--on-primary` on `--primary` at least 4.5 in both schemes. Run `npx vitest run tests/design.test.ts`; expect FAIL.
- [ ] **Step 2: Implement the palette.** Derive a complete cool `grey-50`..`grey-900` ramp (names kept) and the light and dark semantic tokens from the named values in Global Constraints; delete `accent-*` and `--accent`; add `--focus` and `--on-layer` to both `DESIGN.md` front matter and `src/app.css`; set `--primary` to ink, `--on-primary` to paper, `--sel` to ink at about 8% over the surface, `--link` to ink; replace the seven layer values (move light `local` to a hue clearly apart from `warn` and `err` that keeps white at 4.5:1; check by eye in Task 16). Update every `--accent` user: `src/app.css` (focus ring, selection, link, form controls), `src/pages/Map.svelte` (hue fallback), `src/pages/Landing.svelte` (reads raw ramps; use ink and the grey ramp, primary button ink), `src/pages/Effective.svelte`, `src/components/RestoreDialog.svelte`. Keep the dark block in step.
- [ ] **Step 3: Run `npx vitest run tests/design.test.ts` and the full suite; expect PASS** (adjust token tests that named accent values).
- [ ] **Step 4: Commit** `feat(design): Strata palette; remove the accent colour`.

---

### Task 10: Serif titles and sentence-case labels

**Files:**
- Modify: `DESIGN.md` (front matter `typography.serif`), `src/app.css`, `tests/design.test.ts`, and each component or page that sets `text-transform: uppercase` (find with `grep -rn "text-transform" src`), plus the page title and Inspector item name styles (`src/components/Inspector.svelte`, `.page-head` in `src/app.css`).

**Interfaces:**
- Produces: `--serif` custom property; `typography.serif.fontFamily` in front matter (the drift test's `cssName` maps it to `--serif`).

- [ ] **Step 1: Failing tests.** `cssName` maps `typography.serif.fontFamily` to `--serif` and `app.css` defines `--serif: ui-serif, "New York", Georgia, serif`; a test asserts the `.page-head h1` rule (or the equivalent page-title rule) and the Inspector item-name rule use `var(--serif)`; a test asserts no `src/**/*.svelte` or `src/app.css` contains `text-transform: uppercase`. Run; expect FAIL.
- [ ] **Step 2: Implement.** Add `--serif`; apply it with weight 600 and `letter-spacing: -0.01em` to the page title and Inspector item name only; replace every uppercase tracked label (Tree section headings, Overview and Inspector section labels, Landing `.label`) with sentence case in the existing `sm` size, weight 600, `--text-2`, no tracking.
- [ ] **Step 3: Run tests; expect PASS.**
- [ ] **Step 4: Commit** `feat(design): serif titles and sentence-case labels`.

---

### Task 11: Icon layer marks

**Files:**
- Modify: `src/components/Icon.svelte` (add `shield`, `monitor`, `globe`, `folder`, `folder-dashed`; `plug` and `cloud` exist), `src/lib/views/layer.ts`, `src/components/LayerMark.svelte`, `src/pages/Map.svelte`, `src/pages/Effective.svelte`, `tests/layer.test.ts`, `tests/views/tree.test.ts` if it asserts letters

**Interfaces:**
- Produces: `type Mark = { key: LayerKey; icon: IconName; label: string; token: string }` (no `letter`); `layerMark(key: LayerKey): Mark` icons: managed `shield`, desktop `monitor`, global `globe`, project-shared `folder`, project-local `folder-dashed`, plugin `plug`, claude-ai `cloud`; labels and tokens unchanged.

- [ ] **Step 1: Failing tests in `tests/layer.test.ts`.** `layerMark` returns exactly the icon, label and token above for all seven keys and has no `letter` property; `LayerMark.svelte` source contains no `letter` rendering (source-assertion in the style the file already uses). Run; expect FAIL.
- [ ] **Step 2: Implement.** Draw the five new icons on the 16px grid with the 1.5 stroke, close to the owner-approved mockup (shield with a check, monitor with a stand, globe with a meridian, folder, folder with a dashed outline via `stroke-dasharray`); `layerMark` returns icons only; `LayerMark.svelte` renders the icon at 13px by default (`size` prop kept); Map layer nodes draw the layer icon instead of the letter (nested `<svg>` or `<use>`, keep the `<title>` label); Effective column headers use the icon chip.
- [ ] **Step 3: Run tests; expect PASS.** Fix any test that asserted letters.
- [ ] **Step 4: Commit** `feat(ui): icons for every layer mark`.

---

### Task 12: Cell and layer-row view models

**Files:**
- Modify: `src/lib/views/effective.ts`
- Create: `src/lib/views/layers.ts`, `tests/views/layers.test.ts`
- Test: `tests/views/effective.test.ts` (existing file; find it with `grep -rl "views/effective" tests`)

**Interfaces:**
- Consumes: `Row`, `Column`, `effective(items, project)` from `effective.ts`; `LayerKey`, `itemLayer` from `layer.ts`; `isManaged` from `src/lib/scan/plugins.ts`.
- Produces in `effective.ts`: `type CellState = "applies" | "beaten" | "neutral" | "empty"` and `cellState(r: Row, col: Column): CellState`: `empty` when `r.cells[col]` is absent; `applies` when `r.contributes` includes `col`; `neutral` when `col === "desktop"` and it does not apply; otherwise `beaten`.
- Produces in `layers.ts`: `type LayerState = "applies" | "beaten" | "neutral" | "unset"`; `type LayerRow = { layer: LayerKey; state: LayerState; value?: unknown; itemId?: string }`; `layerRows(items: Item[], item: Item): LayerRow[] | undefined`. Returns `undefined` unless `item.kind === "setting"` and `item.layer` is `project-shared` or `project-local`. Otherwise rows in this order: `managed`, `project-local`, `project-shared`, `global`, then `desktop` only when Desktop sets the key. `managed` is the first item whose key matches and is managed (`isManaged` or layer `managed`): `applies` when it exists, else `unset`. The other layers take `cellState` from `effective(items, item.project!)` for the key `setting:<name>`; a layer with no cell is `unset`, and `cellState` `empty` maps to `unset`. In override mode with a managed value every non-managed cell is `beaten` (they are not in `contributes`).

- [ ] **Step 1: Failing tests.** `cellState`: applying cell, beaten cell, Desktop alongside a Claude Code layer is `neutral`, Desktop alone (wins) is `applies`, absent cell is `empty`. `layerRows`: (a) override key set in global, project and local: local `applies`, project and global `beaten`, managed `unset`; (b) merge key (array or object value) set in global and project: both `applies`; (c) override key with a managed value and a project value: managed `applies`, project `beaten`; (d) merge key with a managed value: managed and project both `applies`; (e) Desktop-only: desktop `applies`; Desktop plus global: desktop `neutral`; (f) a global or Desktop setting, and a hook item, return `undefined`; (g) row order is managed, local, shared, global. Run `npx vitest run tests/views/layers.test.ts tests/views/effective.test.ts`; expect FAIL.
- [ ] **Step 2: Implement** `cellState` and `layerRows` as specified; `layerRows` reuses `effective` and `cellState` (no second precedence logic).
- [ ] **Step 3: Run; expect PASS.**
- [ ] **Step 4: Commit** `feat(views): cell state and layer rows for the winner treatment`.

---

### Task 13: Inspector Layers section

**Files:**
- Modify: `src/components/Inspector.svelte`, `src/app.css` (or the component's style block), `tests/layer.test.ts` or `tests/design.test.ts` for the source assertions

**Interfaces:**
- Consumes: `layerRows`, `LayerRow` (Task 12); `layerMark` (Task 11); `valueText`, `truncate` from `src/lib/views/format.ts`.

- [ ] **Step 1: Failing tests (source assertions in the style `tests/design.test.ts` already uses).** `Inspector.svelte` calls `layerRows(`, renders a "Layers" heading, and renders the text "applies" for `applies` rows; a row element carries one class per state (`applies`, `beaten`, `neutral`, `unset`); the `applies` rule fills with `var(--hue)` and uses `var(--on-layer)` for text; the `beaten` rule strikes the value (`text-decoration: line-through`) and sets no fill; `neutral` sets no `line-through`. Run; expect FAIL.
- [ ] **Step 2: Implement.** In the Inspector, when `layerRows(app.items, item)` is defined, render a "Layers" section above the existing "Overridden by" links: one `<li>` per row, `[icon band] [layer name] [value]`, with `style="--hue: var(<token>)"`; icon from `layerMark(row.layer).icon` through `Icon` (decorative: the name is text beside it); `applies` rows fill solid and show "applies" after the name; `beaten` rows are hollow with `--line` outline and a struck mono value; `neutral` rows are hollow, not struck; `unset` rows are italic `--text-2` "not set". The value uses `valueText` and `truncate`; the full value is in `title`. Everything else in the Inspector is unchanged.
- [ ] **Step 3: Run tests and gates; expect PASS.**
- [ ] **Step 4: Commit** `feat(inspector): layers section with the winner filled`.

---

### Task 14: Effective winner treatment

**Files:**
- Modify: `src/pages/Effective.svelte`, `tests/design.test.ts` or `tests/layer.test.ts` for the source assertions

**Interfaces:**
- Consumes: `cellState` (Task 12), `layerMark` (Task 11).

- [ ] **Step 1: Failing tests (source assertions).** `Effective.svelte` calls `cellState(`; cell classes follow the four states; the `applies` rule fills with the column's hue and `var(--on-layer)`; `beaten` is hollow with a struck value; `neutral` is hollow without strike; an `empty` cell renders a faint dash that is `aria-hidden`. Run; expect FAIL.
- [ ] **Step 2: Implement.** Replace the `.winner`/`.loser` class logic with the `cellState` result per cell; each column gets its hue from `layerMark(col).token` through `--hue`; keep the link, `title` and `aria-label` text (including ", applies") as they are; the "Effective" column is unchanged.
- [ ] **Step 3: Run tests and gates; expect PASS.**
- [ ] **Step 4: Commit** `feat(effective): solid winners and hollow beaten cells`.

---

### Task 15: DESIGN.md and behaviour docs for Strata

**Files:**
- Modify: `DESIGN.md`, `docs/ui-behaviour.md`, `tests/design.test.ts`

- [ ] **Step 1: Failing tests.** `DESIGN.md` Overview contains the new brief opening "Stratified and quiet" and a fifth principle named "The winner is solid"; mentions the serif role and "sentence case"; lists the seven icon names (`shield`, `monitor`, `globe`, `folder`, `folder-dashed`, `plug`, `cloud`); contains no word "terracotta" and no `--accent`; `docs/ui-behaviour.md` describes the Inspector Layers section (rows, "applies", "not set") and the Effective cell states. Run; expect FAIL.
- [ ] **Step 2: Update the docs.** Rewrite Overview (brief, five principles), Colors (the Strata palette, no accent, ink focus and selection, links underlined, status colours, layer hues and `on-layer`), Typography role table (serif for page title and Inspector item name), Layer mark and Icons entries (icons, not letters; seven icon names), add a "Winner treatment" component entry (solid, hollow, struck, neutral Desktop); update the focus-ring and button entries. Move the Layers-section and Effective cell rules to `docs/ui-behaviour.md`. Keep every claim true against the code (spot-check at least six against `src/app.css` and the components).
- [ ] **Step 3: Run tests; expect PASS.**
- [ ] **Step 4: Commit** `docs(design): Strata brief, palette, icons and winner treatment`.

---

### Task 16: Landing, mock data and visual pass

**Files:**
- Modify: `src/pages/Landing.svelte`, `tests/mock/main.ts`, `docs/screenshot.png`; any file where the visual pass finds a defect

- [ ] **Step 1: Extend `tests/mock/main.ts`** with a project setting set in several layers (one applies, others beaten), a merge-mode setting (`permissions`) set in two layers, a key with a managed value, and a Desktop-only key, alongside the existing managed, Desktop, plugin and claude.ai items.
- [ ] **Step 2: Redraw the Landing `.preview`** in the Strata palette, serif title and icon marks (static markup; light-only; keep the 320px fit and no-dark-mode tests passing).
- [ ] **Step 3: Visual pass.** Run `npx vite`, open `/tests/mock/` in a browser, check Inspector Layers rows, Effective, tree, Map, Timeline and Home in light, dark and at 900px width. Look for: winner text contrast and legibility; hollow rows readable; the new `local` hue clearly apart from `warn` and `err`; icons legible at 13px in the tree; focus rings visible on ink and chalk; serif title and sentence-case labels consistent. Fix defects with the smallest change in the owning file, list them in the report, and add a test where the defect is testable.
- [ ] **Step 4: Regenerate `docs/screenshot.png`** from the landing preview (same size, transparent background as the existing file) and stop any dev server or browser you opened.
- [ ] **Step 5: Gates, then commit** `feat(landing): Strata preview` (and a separate `fix(ui): ...` commit for visual-pass defects).

---

### Task 17: Restore the warm palette

**Files:**
- Modify: `DESIGN.md` (front matter `colors`, plus the body wherever it describes the cool palette), `src/app.css`, `tests/design.test.ts`, `src/pages/Map.svelte`, `src/pages/Landing.svelte`, `src/pages/Effective.svelte`, `src/components/RestoreDialog.svelte`, `docs/screenshot.png`, `docs/ui-behaviour.md` if it names palette values

**Interfaces:**
- Consumes: the earlier palette at commit `ec0952f` (`git show ec0952f:src/app.css`, `git show ec0952f:DESIGN.md`, `git show ec0952f:tests/design.test.ts`); the current `--layer-*`, `--on-layer`, `--serif`, contrast helpers and tests.
- Produces: the original warm `--grey-*` ramp, `--accent-*` ramp and semantic tokens (`--bg --panel --side --line --hover --text --text-2 --text-3 --accent --primary --on-primary --sel --sel-text --link`, light and dark); no `--focus`; retuned `--layer-*` values (see spec "Palette and type").

- [ ] **Step 1: Failing tests in `tests/design.test.ts`.** Flip the cool-palette assertions: `app.css` has `--accent` and `--accent-100`..`--accent-700` again; DESIGN.md front matter has `colors.accent`; the focus-ring rule regexes name `var(--accent)` again (as at `ec0952f`); no `--focus` anywhere; DESIGN.md prose contains no "no accent colour", "cool" or "chalk" palette description and mentions terracotta in the Colors section; `--grey-50` is `#faf9f5` and `--bg` is `var(--grey-50)` in light, `--sel` is `var(--accent-100)`, `--sel-text` is `var(--accent-700)`. Keep and re-run: icon on tint at least 3:1 and text on solid fill at least 4.5:1 for all seven layers in both schemes; `--on-layer` values; text-2 and text-3 AA on bg, panel, side, and on nothing else selected-surface related (a selected surface uses `--sel-text`); the primary text test on `--primary`/`--on-primary`; replace the "local differs from warn and err" test with "light local is at least 60 away in RGB from `accent-600`, `warn` and `err`" (RGB Euclidean). Remove the "selection is stronger than hover by 6 points" test only if the restored `--sel` (an accent tint, not an alpha mix) cannot be measured the same way: instead assert `--sel` differs from `--hover`'s resulting surface by a visible margin (compute both composited over `--bg` and require a distance of at least 12 in RGB). Run `npx vitest run tests/design.test.ts`; expect FAIL.
- [ ] **Step 2: Restore the palette.** Bring back the warm `grey-*` and the `accent-*` ramps and all semantic tokens from `ec0952f` in both DESIGN.md front matter and `src/app.css` (light and dark blocks), including the original comment about accent-500 and white contrast; delete `--focus` and set the focus ring (and per-control rings) back to `--accent`; restore `--sel`, `--sel-text`, `--link`, `--primary`, `--primary-hover` as they were. Keep every second-pass addition listed in the spec ("Kept from the second pass"). Re-verify the seven layer hues on the warm `bg` and `panel` and adjust only those that fail 3:1 (icon on tint) or 4.5:1 (white on the light fill; `--on-layer` on the dark fill), or that read as the terracotta accent; move light `local` to a clearly different hue (plum, teal-green or slate family not used by another layer) with a test-backed RGB distance of at least 60 from `accent-600`, `warn` and `err`. Update every file that names the cool palette: `src/pages/Map.svelte` (hue fallback), `src/pages/Landing.svelte` (ramps back to the warm values; primary button terracotta again; keep the winner preview and icon marks), `src/pages/Effective.svelte`, `src/components/RestoreDialog.svelte`, and the selected-surface rules (the `--text-2`/`--text-3` rebind to `--sel-text` stays and must stay AA on the accent tint).
- [ ] **Step 3: Update DESIGN.md prose** so it is true again: brief (warm cream, terracotta accent; keep "Stratified and quiet" and "Chrome recedes; the config is the content."), Colors (warm greys, accent, ink-free), Typography unchanged, Winner treatment unchanged except where it names ink, Focus ring, Button, Selection entries back to the accent forms. Remove "no accent" and cool-palette statements; keep the five principles; spot-check at least six claims against `src/app.css`.
- [ ] **Step 4: Visual pass and screenshot.** Run `npx vite`, open `/tests/mock/` in a browser (claude-in-chrome tools via ToolSearch, own tab, closed at the end; or headless Chrome screenshots viewed with Read), and check the Inspector Layers rows, Effective, tree (selected vs hovered row), Map, Timeline and Home in light, dark and at 900px. Look for: the seven layer hues on cream (apart from each other and from the terracotta accent, `warn` and `err`); winner text legibility; focus rings visible on cream and on solid cells; disabled primary; icons legible at 13px. Fix defects with the smallest change and a test where testable. Regenerate `docs/screenshot.png` from the Landing preview (same size, transparent background as now). Leave no dev server, headless Chrome or tab open.
- [ ] **Step 5: Gates, then commit** `feat(design): restore the warm palette and terracotta accent` (and a separate `fix(ui): ...` commit for visual-pass defects, and `docs: ...` for the screenshot if separate).

---

## Part 2 Self-review

- **Spec coverage:** palette tokens (Task 9; reversed to the warm palette in Task 17); serif and sentence case (Task 10); icons (Task 11); applies, beaten, merge, managed and Desktop rules (Task 12); Inspector Layers section for project settings only (Tasks 12 and 13); Effective cells (Task 14); brief, principles, Colors, Typography, Layer mark and Icons docs (Task 15); landing, screenshot, mock cases and verification (Task 16).
- **Types:** `CellState`, `cellState`, `LayerState`, `LayerRow` and `layerRows` are defined in Task 12 and used under those names in Tasks 13 and 14; `Mark` loses `letter` in Task 11 and nothing later reads it.
- **Proportion:** each task carries signatures, values and test assertions only.
