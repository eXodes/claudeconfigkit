# Effective soft winner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Soften the winning-layer fill everywhere it appears, show the full effective value in the expanded Effective row with each line coloured by the layer that owns it (overridden lines struck), and slide that row open and closed.

**Architecture:** The winner becomes a CSS `color-mix` tint of `--hue` into `--bg` with `--text` on it (no new token). Task 2 shipped a per-layer grid under the table columns; Task 3 replaces it with one block of owned lines, computed by a provenance walk (`ownedLines`) beside `resolve` in `src/lib/views/effective.ts`. Disclosure uses Svelte's `slide` with `dur("base")`, as `src/components/Inspector.svelte` does.

**Tech Stack:** Svelte 5, TypeScript, vitest (source-level CSS assertions in `tests/design.test.ts`).

**Spec:** `docs/superpowers/specs/2026-12-10-effective-soft-winner-design.md`

## Global Constraints

- No new component or token; the tint is derived in CSS, like `--ring`.
- Motion uses `dur("base")` from `src/lib/motion.ts`; never a literal duration.
- The winner keeps weight 600 and an underline (Effective) and the bold "applies" (Inspector): never colour alone.
- Forced-colours 2px `CanvasText` outline on an applying cell or row stays.
- Plan task numbers and spec section refs stay in `docs/superpowers/`; never in code, tests or comments.
- Gates before every commit that ends a task: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.

## Review Focus

- A long value with no spaces (a path, a token) must wrap inside its block, not widen the table.
- Under `prefers-reduced-motion` the panel opens instantly (`dur` returns 0).
- A key set only in Desktop: that cell applies and is tinted; the expanded block shows its lines owned by Desktop, with the Desktop mark in the gutter.
- A hook or memory key (all mode, no `result`): the expanded block stacks each layer's lines, each owned, with that layer's mark in the gutter on the first line of its run; never an empty line.
- A managed-only key (no layer values): no blocks, only the managed note.
- Dark scheme: `--text` on every hue's winner tint, and the hue icon on the stronger band tint, still clear their contrast floors.

---

### Task 1: Soft winner fill (Effective, Inspector, Landing)

**Files:**
- Modify: `tests/design.test.ts` (winner tests at ~lines 211-221, 400-455)
- Modify: `src/pages/Effective.svelte` (styles `td.applies`, `td.applies a`, `td.applies a:focus-visible`)
- Modify: `src/components/Inspector.svelte` (styles `li.applies`, `li.applies .band`, `li.applies .name, li.applies .val`)
- Modify: `src/pages/Landing.svelte` (styles `.layer.applies`, `.layer.applies .band`)
- Modify: `src/app.css` (remove `--on-layer`, both schemes), `DESIGN.md`

**Interfaces:**
- Produces: the winner recipe, used verbatim by all three views: row/cell `background: color-mix(in srgb, var(--hue) 18%, var(--bg))`; applying band `background: color-mix(in srgb, var(--hue) 32%, var(--bg))`. Percentages may be tuned if a contrast test fails.

- [ ] **Step 1: Rewrite the failing tests in `tests/design.test.ts`**
  - Replace `text on a solid layer fill meets AA` with `text on a winner tint meets AA`: for each scheme and each name in `LAYERS`, over `--bg` and `--panel`, blend `hue * 0.18 + under * 0.82` and assert `contrast(rgb(hex(scheme, "--text")), tint) >= 4.5`.
  - Extend `layer icons meet 3:1 on their tint` with a second tint at 0.32 (the applying band), same 3:1 floor.
  - In `the Inspector lists the layers with the winner filled`: `li.applies` must match `/background:\s*color-mix\(in srgb,\s*var\(--hue\)/`, must not contain `--on-layer`, must not set `outline` outside the forced-colours block; `li.applies .band` must match the 32% mix.
  - In `the Effective table fills winners ...`: `td.applies` matches the 18% mix and not `--on-layer`; `td.applies a` keeps `text-decoration: underline` and `font-weight: 600`; assert the style block no longer contains `td.applies a:focus-visible`.
  - Add `the Landing sample uses the same winner tint`: `.layer.applies` matches the 18% mix.
  - Add `--on-layer is gone`: neither `src/app.css` nor `DESIGN.md` contains `on-layer`, and no file under `src/` does.

- [ ] **Step 2: Run `npx vitest run tests/design.test.ts`; expect the new and changed tests to FAIL.**

- [ ] **Step 3: Change the three components' styles to the recipe above.** Winner text is `var(--text)`. Delete the `--on-layer` colour lines and the `td.applies a:focus-visible` rule with its comment. Keep the forced-colours blocks. In the Inspector and Landing the applying band keeps `color: var(--hue)`.

- [ ] **Step 4: Remove `--on-layer` from `src/app.css` (light block and dark block) and from `DESIGN.md` front matter and prose.** In `DESIGN.md`: principle 5 and the overview line say the winner is filled with a soft tint, not solid; the Winner treatment table's Applies row describes the tint, `--text`, and the stronger band; the Focus ring bullet drops the "except over a layer fill" clause; the Layer contrast bullet reads "`--text` on a winner tint clears 4.5:1"; the Links bullet keeps its note on the winning cell's underline.

- [ ] **Step 5: Run `npx vitest run`; expect PASS, including `tests/design.test.ts` token-mirror checks.** If a contrast test fails for one hue, lower or raise that percentage in all three views and in the tests together.

- [ ] **Step 6: Commit** `git add -A && git commit -m "feat(design): soften the winner fill to a layer tint"`

### Task 2: Full layer values in the expanded row, with motion

**Files:**
- Modify: `src/pages/Effective.svelte` (detail row markup and styles)
- Modify: `tests/design.test.ts` (Effective markup assertions), `tests/mock/main.ts`
- Modify: `docs/ui-behaviour.md` (Effective section), `DESIGN.md` (Motion table, Expandable row)

**Interfaces:**
- Consumes: `cellState(r, col): CellState`, `fullText(v)`, `COLS`, `LABELS`, `open`, `r.result`, `r.contributes`, `r.managed` already in `Effective.svelte`; `dur(name)` from `src/lib/motion.ts`; `slide` from `svelte/transition`.
- Produces: no new exports.

- [ ] **Step 1: Write failing assertions in `tests/design.test.ts`** under a test named `the Effective detail row shows every layer in full and slides`:
  - markup contains `transition:slide={{ duration: dur("base") }}` and imports `dur` and `slide`;
  - markup loops `COLS` inside the detail row and calls `fullText(` on `r.cells[col]`;
  - markup contains `all {r.contributes.length} apply` at least twice (table cell and detail block);
  - style: `.detail pre` has `overflow-wrap: anywhere` and `max-height`; `.block.applies` uses the 18% tint; `.block.beaten` contains `line-through`;
  - style block has no literal `ms` durations.

- [ ] **Step 2: Run `npx vitest run tests/design.test.ts -t "detail row"`; expect FAIL.**

- [ ] **Step 3: Rebuild the detail row in `src/pages/Effective.svelte`.** Inside `{#if open.has(r.key)}` keep the `<tr>`/`<td class="detail" colspan>`, put a single `<div class="panel" transition:slide={{ duration: dur("base") }}>` in it (padding on the div, not the cell). The panel is a grid with the same column split as the table: a key block (full `r.key`, mono, wrapping), one `.block {cellState}` per `COLS` entry with a heading from `LABELS` and a `<pre tabindex="0">` of `fullText(cell.value)` (a faint dash when the layer is empty), then an Effective block: `fullText(r.result)` when defined, else "all {r.contributes.length} apply" when `r.contributes.length`, else nothing. The managed note stays below. Use the winner recipe from Task 1 for `.block.applies`, `text-2` plus `line-through` for `.block.beaten`.

- [ ] **Step 4: Extend `tests/mock/main.ts`** so the layer cases include a merged object key set in two layers, a value with a 200-character unbroken string, and a hook key (all mode).

- [ ] **Step 5: Update docs.** `docs/ui-behaviour.md` Effective: the expanded row lists the full key, each layer's full value under its column with the cell's state, then the effective result (or "all N apply"). `DESIGN.md` Expandable row and Motion table: disclosure of a table row slides on `base`.

- [ ] **Step 6: Run the gates** `npm run check`, `npx vitest run`, `npx vite build`; expect 0/0, all pass, build ok.

- [ ] **Step 7: Look at it.** `npx vite`, open `/tests/mock/`, Effective page, light and dark, at 900px: expand the merged, long-value and hook rows; check the slide, the wrap, the focus ring on a tinted cell, and instant open with reduced motion emulated.

- [ ] **Step 8: Commit** `git add -A && git commit -m "feat(effective): show every layer's full value in the expanded row"`

---

### Task 3: One merged block with per-line owners (replaces Task 2's grid)

Note: Task 4 supersedes this task's gutter and `.line.owned` / `.line.lost` styling. The mark is now one per run, centred against the run, and the tint, outline and strike live on `.run`.

Tasks 1 and 2 are shipped on this branch. This task removes Task 2's per-layer grid (it wasted space: most layers do not set most keys) and keeps its slide, sr state text idea, panel padding rule and tests' intent. Chosen from the mockup: option B, overridden lines struck.

**Files:**
- Modify: `src/lib/views/effective.ts` (add `OwnedLine`, `ownedLines`)
- Test: `tests/views/effective.test.ts` (reuses its `item`, `row`, `setting` helpers)
- Modify: `src/pages/Effective.svelte` (detail markup and styles)
- Modify: `tests/ui/effective.svelte.test.ts`, `tests/design.test.ts` (detail-row assertions), `tests/mock/main.ts` (cases)
- Modify: `DESIGN.md` (Expandable row, Winner treatment table), `docs/ui-behaviour.md` (Expandable row)

**Interfaces:**
- Consumes: `Row`, `Column`, `CODE`, `stable()`, `cellState()` from `src/lib/views/effective.ts`; `fullText` from `src/lib/views/format.ts`; `LayerMark` (`layer`, `size`, `decorative`) and `layerMark(col).token`; `dur`, `slide`.
- Produces: `export type OwnedLine = { text: string; layer?: Column; lost?: boolean }` and `export function ownedLines(r: Row): OwnedLine[]`. `layer` unset means structure. Order: for a conflict, lost lines (lowest precedence first) then the winning line; all-mode stacks layers lowest precedence first.

- [ ] **Step 1: Failing tests for `ownedLines` in `tests/views/effective.test.ts`**, new `describe("ownedLines")`, one `it` each, asserting the `{ text, layer, lost }` list:
  - override: global `"a"`, local `"b"` on `model` gives `[{text:'a', layer:'global', lost:true}, {text:'b', layer:'project-local'}]`.
  - same value in two layers: no lost line.
  - merge: `permissions` from the Task 2 mockup (global allow `["npm","notes"]` and deny `["rm"]` and `defaultMode:"default"`; shared allow `["diff"]` and deny `[".env"]`; local allow `["audit"]` and `defaultMode:"acceptEdits"`): structural lines have no `layer`; each array element owned by the layer that set it; `"defaultMode": "default"` lost in global directly above `"defaultMode": "acceptEdits"` owned by local.
  - an array element equal in two layers: one line, owned by the higher layer, none lost.
  - a key set only by a lower layer inside a merged object: owned by that layer.
  - all mode (hook in global and local): lines of global then local, each owned, none lost.
  - Desktop-only key: owned by `desktop`. Desktop plus a Claude Code layer: no Desktop line.
  - managed override (`r.managed`, override mode): every layer's lines lost.
  - values `false`, `0`, `null` and `""` each give one line (`false`, `0`, `null`, `""`).
  - invariant, over each merge-mode fixture above: `JSON.parse(lines.filter(l => !l.lost).map(l => l.text).join("\n"))` equals `r.result`.

- [ ] **Step 2: Run `npx vitest run tests/views/effective.test.ts -t ownedLines`; expect FAIL (`ownedLines` not exported).**

- [ ] **Step 3: Implement `ownedLines(r: Row): OwnedLine[]`** in `src/lib/views/effective.ts` per the spec's Data section. Walk with a tagged-node approach: build from the layers' values in `CODE` order (lowest precedence first) a node tree (`scalar | object | array` carrying `layer`), then render to lines with the same two-space indentation `JSON.stringify(v, null, 2)` produces (including trailing commas on all but the last entry). Reuse `stable()` and `isObj()`; do not copy `layer()`. A conflict that is not both-objects or both-arrays follows `layer()`'s "higher wins" rule.

- [ ] **Step 4: Run the tests from Step 1; expect PASS.**

- [ ] **Step 5: Failing UI tests in `tests/ui/effective.svelte.test.ts`.** Replace the grid assertions: opening a row shows `.detail .key` with the full key and one `.lines` container; each line is `.line` with class `owned` or `lost` and `style` carrying the owner's `--hue`; a lost line's text is struck (class assertion); the first line of a run has a `LayerMark` (an element with the layer label) and the run's sr text says "overridden" or "applies"; later lines of the run have an empty gutter; a hook row shows both layers' lines; a managed-override row shows lost lines and the note; a 200-character unbroken value stays inside the container (no `.page` horizontal overflow assertion in happy-dom, so assert the wrap classes); `false` renders as a line. Keep the existing toggle, link-click and key-button tests.

- [ ] **Step 6: Failing design assertions in `tests/design.test.ts`** (rename the detail-row test accordingly): the markup uses `ownedLines(`, `transition:slide={{ duration: dur("base") }}` and `LayerMark`; `.line.owned` uses the 18% `color-mix` tint and `--text`; `.line.lost` has `line-through`, a `--line` outline and `--text-2`; `.lines` has `max-height`, `overflow-wrap: anywhere`; forced-colours coverage includes `.line.owned` (3px `CanvasText` left border); no literal `ms`; the old `.block` and `.grid` selectors are gone.

- [ ] **Step 7: Run both files; expect FAIL.**

- [ ] **Step 8: Replace the detail markup in `src/pages/Effective.svelte`.** Keep `<div class="panel" transition:slide=...>` with `padding: var(--s2) 0` and keep the managed note. Inside: the key `<pre>` (full key, wraps), then `<div class="lines" tabindex="0">` of `{#each ownedLines(r) as l, i}` rows: a gutter cell (a non-decorative `LayerMark` plus the sr ", overridden" or ", applies" on the first line of a run of the same `layer` and `lost`, empty otherwise) and a `<code>` text cell; structural lines have no `layer`, no tint, no gutter content. Delete the grid, the `.block` styles and the `.sr` rule only if still unused (it is still needed for the sr text). Never use `{@html}`.

- [ ] **Step 9: Extend `tests/mock/main.ts`** with the mockup's `setting:permissions` across global, shared and local, a hook in two layers, a managed-overridden `model`, and a 200-character unbroken value.

- [ ] **Step 10: Docs.** `DESIGN.md` Expandable row and Winner treatment (add a detail-line row: owned = tint, lost = hollow, struck, `--text-2`), `docs/ui-behaviour.md` Expandable row (what is shown, what is lost, all-mode stacking, Desktop and managed rules).

- [ ] **Step 11: Run the gates**: `npm run check`, `npx vitest run`, `npx vite build`; expect 0/0, all pass, build ok.

- [ ] **Step 12: Look at it with the visual companion's mockup beside the real page.** `npx vite`, open `/tests/mock/#/effective`, expand the permissions, hook, managed and long-value rows in light and dark (dark by replaying the `prefers-color-scheme: dark` rules, since there is no toggle), check the slide, the wrap, the gutter runs, and focus ring on the scroll container. Compare against `.superpowers/brainstorm/*/content/merged-value.html` option B.

- [ ] **Step 13: Commit** `git add -A && git commit -m "feat(effective): show the merged value with each line coloured by its owner"`

## Task 3 review focus
- A key set by three layers where the middle one is overridden by the top: the middle's lost lines sit between, in its colour.
- An array whose elements are objects (hooks arrays): equal objects collapse by `stable()`, distinct ones keep their own owner and their nested lines inherit it.
- Trailing commas stay valid after lost lines are removed (the non-lost text parses to `r.result`).
- A merged container with a lost scalar conflict inside it keeps the container's braces plain.

---

### Task 4: Centre the gutter mark against the whole run

The mark was centred on its own line, which is the first line of a run, so on a 12-line Global block it sat at the top. The user wants it centred against the whole run of same-layer, same-state lines.

**Files:**
- Modify: `src/pages/Effective.svelte` (group lines into runs; run markup and styles)
- Modify: `tests/ui/effective.svelte.test.ts`, `tests/design.test.ts`
- Modify: `tests/mock/main.ts` (a long same-layer run, so the real page shows it)
- Modify: `DESIGN.md` (Expandable row, Layer mark anatomy), `docs/ui-behaviour.md` only if it describes the gutter

**Interfaces:**
- Consumes: `ownedLines(r): OwnedLine[]` (unchanged), `LayerMark`, `layerMark(col).token`.
- Produces: no new exports. A local derived grouping in the component turns the `OwnedLine[]` into runs `{ layer?: Column; lost: boolean; lines: OwnedLine[] }`, breaking where `layer` or `lost` changes. Structural lines (no layer) are runs of their own.

- [ ] **Step 1: Failing tests.** UI: a row with a three-line same-layer run renders one gutter mark for that run (not three, not on the first line only), the mark's run element contains all three lines, and its sr text appears once; a one-line run and a structural run behave as before; the existing owned/lost/line assertions keep passing. Design: the run's gutter cell is `align-self: center`, the run is a grid with the gutter and a lines column, lines inside a run have no extra gutter, and the earlier `.line`/`.gutter` centring assertions are rewritten for the new structure.
- [ ] **Step 2: Run both files; expect FAIL.**
- [ ] **Step 3: Implement.** In `Effective.svelte` group `ownedLines(r)` into runs and render `.run` (grid: gutter column `var(--s7)`, lines column `minmax(0, 1fr)`) with one `.gutter` (`align-self: center`, `LayerMark` plus sr text, empty for structural runs) and the run's `.line` rows in the second column. Keep the tint, hollow outline, strike and forced-colours rules working per line (the tint must still fill the gutter area, so put the run's background on `.run` for owned runs and keep per-line outline for lost lines). Keep the `.lines` scroll container, role and aria-label.
- [ ] **Step 4: Mock.** Add a global `permissions.allow` list of about twelve entries (as in the user's real config) with a project-local run after it.
- [ ] **Step 5: Docs.** DESIGN.md Expandable row and Layer mark: one mark per run, centred against the run.
- [ ] **Step 6: Gates** `npm run check`, `npx vitest run`, `npx vite build`.
- [ ] **Step 7: Controller looks at it** on `/tests/mock/#/effective` in light and dark: the mark sits at the vertical middle of the 12-line block, a one-line run and a lost run still centre, wrapped lines still look right.
- [ ] **Step 8: Commit** `fix(effective): centre the layer mark against its whole run`.

## Task 4 review focus
- A run taller than the 20rem scroll area: the centred mark may be scrolled out of sight. Check it is still reachable and decide if a sticky centre is needed.
- Copying a selection still yields the value text only (gutter `user-select: none`).
- The 18% tint fills the gutter area under the mark, not just the text column.
