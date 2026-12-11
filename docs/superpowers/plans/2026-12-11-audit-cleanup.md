# Audit cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove duplicated helpers and outdated Svelte patterns without changing behaviour.

**Architecture:** One `src/lib/util.ts` for tiny shared helpers; `actions.ts` funnels whole-file JSON reads and writes through two functions; components swap state-writing effects for writable deriveds, platform elements and class arrays.

**Tech Stack:** Svelte 5 (runes), TypeScript, vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-audit-cleanup-design.md`

## Global Constraints

- Gates after every task: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- Behaviour preserving: existing tests pass unchanged. New code gets a test first.
- No spec, plan or task references in code, tests or comments. Conventional Commits with `refactor:`.
- No comments that restate the line.

## Review Focus

- A keyed `{#each}` whose key can repeat (throws at runtime).
- `errorText` in a template that used `${e}` must print the same text for a non-Error value.
- `parentDir` of a top-level path returns `/` where the old code did; nowhere else changes.
- Writable deriveds reset on the same inputs the old effects tracked, and not on others.
- FileDiff still loads when mounted with `open` true and after a failed load shows the error.

---

### Task 1: Shared helpers

**Files:** Create `src/lib/util.ts`, `tests/util.test.ts`. Modify every file that defines `isObj` (except `json/keypath.ts`), `msg`, `base`/`dir`, or inlines `e instanceof Error ? e.message : …`.

**Interfaces:** Produces `isObj(v): v is Record<string, unknown>`, `errorText(e: unknown): string`, `fileName(p: string): string`, `parentDir(p: string): string` (`|| "/"` for a top-level path).

- [ ] Step 1: Write `tests/util.test.ts` covering arrays/null for `isObj`, Error vs string vs object for `errorText`, `/a/b.json`, `/a` for `fileName` and `parentDir`.
- [ ] Step 2: Run `npx vitest run tests/util.test.ts`. Expected: FAIL (module missing).
- [ ] Step 3: Implement `util.ts`; Expected: the test passes.
- [ ] Step 4: Replace the local copies and inline expressions; delete the dead `isObj` in `history/restore.ts`.
- [ ] Step 5: Gates. Expected: all pass. Commit `refactor: share small helpers through lib/util`.

### Task 2: One JSON read and write path in actions

**Files:** Modify `src/lib/actions.ts`. Tests: `tests/actions.test.ts` (unchanged).

- [ ] Step 1: `readJson` also returns the raw `text` (null when missing). `mcpProject` and `projectToggle` use it instead of their inline parse.
- [ ] Step 2: One `writeWhole(ctx, file, next, text)` holds the new-file format and base hash; both callers use it.
- [ ] Step 3: Gates. Expected: all pass, `tests/actions.test.ts` unchanged. Commit `refactor(actions): one path to read and write settings JSON`.

### Task 3: Key dynamic each blocks

**Files:** `Inspector.svelte`, `Map.svelte`, `Effective.svelte`, `RestoreDialog.svelte`, `App.svelte`, others the audit lists, only where the key is unique by construction.

- [ ] Step 1: Add keys; record each list left unkeyed and why in the ledger.
- [ ] Step 2: Gates. Commit `refactor(ui): key dynamic each blocks`.

### Task 4: Writable deriveds for reset-on-change state

**Files:** `src/pages/Timeline.svelte` (`limit`), `src/pages/Map.svelte` (`pin`), `src/pages/Home.svelte` (`editing`). Tests: `tests/ui/*`.

- [ ] Step 1: Write a failing UI test where one is missing (Timeline: page limit resets when the file filter changes).
- [ ] Step 2: Replace each effect with `$derived.by` writable state; keep Home's `app.notice = null` reset as an effect because it writes outside the component.
- [ ] Step 3: Gates. Commit `refactor(ui): reset view state with writable deriveds`.

### Task 5: Landing listens through svelte:window and svelte:document

- [ ] Step 1: Replace the listener effect; keep the initial `refresh` call.
- [ ] Step 2: Gates (`tests/ui/landing.svelte.test.ts`). Commit `refactor(landing): listen through svelte:window and svelte:document`.

### Task 6: FileDiff loads on open

- [ ] Step 1: Failing test if none covers open-at-mount and toggle load.
- [ ] Step 2: Move the load into a `load()` called by the toggle and at init when `open`.
- [ ] Step 3: Gates. Commit `refactor(timeline): load file diffs when opened`.

### Task 7: Class arrays instead of class directives

- [ ] Step 1: Replace each `class:` directive with a `class` array or object; same class names.
- [ ] Step 2: Gates (design and UI tests read classes). Commit `refactor(ui): use class arrays instead of class directives`.

### Task 8: App class cleanup

**Files:** `src/lib/state.svelte.ts`, `tests/ui/state.test.ts`.

- [ ] Step 1: Inline `noAccess`/`unwatch` wrappers; make `finishOnboarding` sync if nothing awaits it; rename `boot1`.
- [ ] Step 2: Gates. Commit `refactor(state): drop pass-through wrappers in App`.

### Task 9: Trim exports and stale ignores

- [ ] Step 1: Unexport `trackingGroups`, `SOURCE_LABEL`, `targetLabel`, `PAD_R`, `isWorktree`, `SHARED_OFF`.
- [ ] Step 2: Remove a `svelte-ignore` only if `npm run check` stays 0/0 without it.
- [ ] Step 3: Gates. Commit `refactor: trim unused exports and ignores`.
