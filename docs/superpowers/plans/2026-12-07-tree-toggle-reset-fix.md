# Tree Toggle Reset Fix Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan. Single task.

**Goal:** Collapse all / Expand all must not override sections and groups the user toggled by hand when the tree refreshes.

**Architecture:** A `{@attach}` on each `<details>` reads `expanded` in its own effect, so it runs on mount and when the button flips, never on a data refresh. The button handler shrinks to `expanded = !expanded`.

**Tech Stack:** Svelte 5 (runes), TypeScript, Vitest with happy-dom.

**Spec:** `docs/superpowers/specs/2026-12-07-tree-toggle-reset-fix-design.md`

## Global Constraints

- One new devDependency, `happy-dom`, for the component test. `vitest.config.ts` resolves the `browser` condition under Vitest so `mount` works.
- No spec or plan references in code, tests or comments.
- Gates before the ending commit: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.

## Review Focus

- A section or group added by a refresh after Collapse all starts closed, and after Expand all starts open.
- Collapse all then Expand all still sets every `<details>`.

## Task 1: Keep manual toggles across refreshes

**Files:** `src/components/Tree.svelte`, `tests/ui/tree.svelte.test.ts`, `vitest.config.ts`, `package.json`

- [x] Add `happy-dom`; add the `browser` resolve condition to `vitest.config.ts`.
- [x] Write `tests/ui/tree.svelte.test.ts`: Collapse all / Expand all drive every `<details>`; a group opened by hand stays open after `items` is replaced. Run it. Expected: the second test fails.
- [x] Replace `open={expanded}` with `{@attach follow}` on both `<details>`; drop `root`, `bind:this` and the loop in the toggle handler.
- [x] Run `npm run check`, `npx vitest run`, `npx vite build`. Expected: all pass.
- [x] Commit `fix(home): keep manual tree toggles across refreshes`.
