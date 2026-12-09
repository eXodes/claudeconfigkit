# Effective soft winner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Soften the winning-layer fill everywhere it appears, show every layer's full value in the expanded Effective row, and slide that row open and closed.

**Architecture:** The winner becomes a CSS `color-mix` tint of `--hue` into `--bg` with `--text` on it (no new token). The detail row becomes a grid whose columns mirror the table, built from existing `cellState`, `fullText` and `LABELS`. Disclosure uses Svelte's `slide` with `dur("base")`, as `src/components/Inspector.svelte` does.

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
- A key set only in Desktop: that cell applies and is tinted; the block shows it in the Desktop column.
- A hook or memory key (all mode, no `result`): the Effective block reads "all N apply", never an empty `<pre>`.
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
