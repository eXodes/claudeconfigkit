# Home View Improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a proposals-only quick change prompt, a collapse toggle with a draggable divider, manual project ordering, and a Quick Open button to the Home view.

**Architecture:** Pure logic (project order, width clamp, message building) lives in `src/lib/` and is unit tested. Svelte components stay thin. Ask's send logic moves into a shared module so Home reuses instructions, tools and redaction.

**Tech Stack:** Svelte 5 runes, TypeScript, vitest (no component rendering).

**Spec:** `docs/superpowers/specs/2026-12-06-home-view-improvements-design.md`

## Global Constraints

- Branch `feat/home-view-improvements` in a worktree. Never implement on `main`.
- Gates before every task commit: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- Conventional Commits. Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Nothing new reaches Claude without redaction. Writes only through `applyEntry` / `app.writeKey` / `app.writeFile`.
- No `{@html}` with config or Claude output. No remote assets.
- Tree width clamp is 200-600px, default 280px, keyboard step 16px.
- Spec sections and plan task numbers never appear in code, tests or comments.

## Review Focus

- `setProjectOrder` called with a stale list (a project was just removed or added) must reject and leave prefs unchanged. Pinned in Task 2.
- `treeWidth` in prefs.json that is a string, NaN, negative or huge must load as the default or clamped, never break layout. Pinned in Task 1.
- Dragging a project onto itself, or an out-of-range index, must return the list unchanged. Pinned in Task 3.
- Labels that interleave in the manual order (work, oss, work) must still form adjacent groups. Pinned in Task 2.
- A quick change that ends with zero proposals must say so, not render blank. Pinned in Task 5.
- A quick change whose proposal is refused (secret or unsupported item) must show the refusal. Pinned in Task 5.

---

### Task 0: Worktree

- [ ] **Step 1:** Use `superpowers:using-git-worktrees` to create a worktree on `feat/home-view-improvements`.
- [ ] **Step 2:** Copy the spec and this plan from the main checkout (uncommitted there) into the same paths in the worktree, then commit: `docs: design and plan for Home view improvements`.

### Task 1: Saved tree width

**Files:**
- Modify: `src/lib/prefs.ts`, `src/lib/state.svelte.ts`
- Test: `tests/prefs.test.ts`, `tests/ui/prefs-write.test.ts`

**Interfaces:**
- Produces: `Prefs.treeWidth?: number`; `clampTreeWidth(n: number): number` and `TREE_WIDTH = { min: 200, max: 600, default: 280 }` exported from `src/lib/prefs.ts`; `App.setTreeWidth(n: number): Promise<void>`.

- [ ] **Step 1: Write failing tests.**
  - `tests/prefs.test.ts`: `treeWidth` 340 round-trips; 50 and -5 load as 200; 9000 loads as 600; `"wide"` and `null` (what `NaN` serialises to) load with `treeWidth` undefined (so `toEqual` omits it); a missing key loads undefined.
  - `tests/ui/prefs-write.test.ts`: after `await a.setTreeWidth(10)` the saved `prefs.json` holds `treeWidth: 200` and `a.prefs.treeWidth === 200`; the scan was not rerun (items array identity unchanged).
- [ ] **Step 2:** Run `npx vitest run tests/prefs.test.ts tests/ui/prefs-write.test.ts`. Expect FAIL.
- [ ] **Step 3: Implement.** `clampTreeWidth` rounds and clamps. In `loadPrefs` spread `...(typeof r.treeWidth === "number" && Number.isFinite(r.treeWidth) && { treeWidth: clampTreeWidth(r.treeWidth) })`. `setTreeWidth` copies `setProjectMeta`: `exclusive`, `savePrefs` with the clamped value, then assign.
- [ ] **Step 4:** Rerun the two files. Expect PASS.
- [ ] **Step 5:** Run the gates, then commit `feat: remember the tree pane width`.

### Task 2: Project order in prefs and tree

**Files:**
- Modify: `src/lib/state.svelte.ts`, `src/lib/views/tree.ts`
- Test: `tests/views/tree.test.ts`, `tests/ui/prefs-write.test.ts`

**Interfaces:**
- Produces: `App.setProjectOrder(projects: string[]): Promise<void>` (throws `Error("Project list changed")` when not a permutation of `prefs.projects`).
- Changes: `treeSections` keeps project input order instead of A-Z by label.

- [ ] **Step 1: Write failing tests.**
  - `tree.test.ts`: update "uses custom names, groups by label..." so with projects `["/a/app"(work), "/b/app"(oss), "/c/zed"(hidden), "/d/solo"]` the result is `[["Billing","work"],["app","oss"],["solo","Other"]]`. Add: projects `[a(work), b(oss), c(work)]` give group order work, work, oss with `a` and `c` adjacent. Add: unlabelled project listed first still sorts after labelled ones.
  - `prefs-write.test.ts`: `setProjectOrder` with the reversed list saves the new order and does not rescan. With a list missing a project, and with a list containing an unknown project, it rejects and `prefs.json` is unchanged.
- [ ] **Step 2:** Run both files. Expect FAIL.
- [ ] **Step 3: Implement.** In `tree.ts` drop `byLabel` and `.sort(byLabel)`; after building `all`, stable-sort by rank where rank is the index of the first project having the same label (unlabelled: `Infinity`). Add `setProjectOrder` next to `setProjectMeta`, same pattern, comparing sorted copies for the permutation check.
- [ ] **Step 4:** Run both files. Expect PASS.
- [ ] **Step 5:** Run the gates, then commit `feat: order tracked projects by hand`.

### Task 3: Reorder controls in Preferences

**Files:**
- Modify: `src/lib/views/prefs.ts`, `src/components/AppPrefs.svelte`
- Test: `tests/views/prefs.test.ts`

**Interfaces:**
- Consumes: `App.setProjectOrder` (Task 2).
- Produces: `reorder(list: string[], from: number, to: number): string[]` in `src/lib/views/prefs.ts`.

- [ ] **Step 1: Write failing tests** in `tests/views/prefs.test.ts`: `reorder(["a","b","c"], 0, 2)` is `["b","c","a"]`; `(2, 0)` is `["c","a","b"]`; `from === to` returns an equal list; negative or out-of-range `from` or `to` returns an equal list; the input array is not mutated.
- [ ] **Step 2:** Run `npx vitest run tests/views/prefs.test.ts`. Expect FAIL.
- [ ] **Step 3: Implement `reorder`**, then wire `AppPrefs.svelte`: each tracked-project `<li>` gets up/down buttons (`aria-label="Move {p} up"`, disabled at the ends) and `draggable="true"` with `dragstart` storing the index, `dragover` calling `preventDefault`, `drop` computing `reorder`. Both call `app.setProjectOrder(...)` through the existing `meta`-style error handler that writes `trackMsg`.
- [ ] **Step 4:** Run the file. Expect PASS.
- [ ] **Step 5:** Run the gates, then commit `feat: reorder tracked projects in Preferences`.

### Task 4: Extract Ask's send logic

**Files:**
- Create: `src/lib/claude/ask.svelte.ts`
- Modify: `src/pages/Ask.svelte`
- Test: `tests/claude/ask.test.ts`

**Interfaces:**
- Produces, all exported from `ask.svelte.ts`:
  - `type Turn` (the shape currently in `Ask.svelte`)
  - `askState = $state({ blocked: false })`
  - `newTurn(id: number, prompt: string): Turn`
  - `buildMessages(prompt: string, history: Turn[], o: { scope?: Item; quick?: boolean; home?: string; redact: string[] }): SampleMessage[]`
  - `runTurn(t: Turn, sample: Sample, history: Turn[], o: { scope?: Item; quick?: boolean }, signal: AbortSignal): Promise<void>` (does what `send()` does after pushing the turn: tools with events and rejected, sample call, status, error mapping, `askState.blocked` on `not_granted`)
  - `writer: Writer`

- [ ] **Step 1: Write failing tests** in `tests/claude/ask.test.ts` for `buildMessages`: with two prior turns (one with empty text) the output has user/assistant pairs only for the turn with text, then a final user message starting with the instructions and ending `User request:\n<prompt>`; a `scope` item adds the "opened this from the item" line with its name, kind, id and file; `quick: true` adds the proposals-only line and `quick` false or absent does not; a prior turn with proposals gets the `[Proposals: ...]` note appended to its assistant text.
- [ ] **Step 2:** Run `npx vitest run tests/claude/ask.test.ts`. Expect FAIL.
- [ ] **Step 3: Move code.** Move `Turn`, `INSTRUCTIONS`, message building, tool wrapping, the sample call and error mapping, and `writer` from `Ask.svelte` into `ask.svelte.ts` without changing their behavior. Quick line to add to the instructions when `quick`: `The user sees only your proposals, not your text. Make every change with propose_change.` `Ask.svelte` keeps its module-level `turns`, `nextId`, `controller` and its markup, and calls `newTurn`, `runTurn` and `writer`. Replace its `blocked` with `askState.blocked`.
- [ ] **Step 4:** Run the whole suite (`npx vitest run`). Expect PASS, including existing Ask-related tests.
- [ ] **Step 5:** Run the gates, then commit `refactor: share Ask's send logic`.

### Task 5: Quick change prompt on Overview

**Files:**
- Create: `src/components/QuickChange.svelte`
- Modify: `src/components/Overview.svelte`
- Test: `tests/views/quickchange.test.ts`

**Interfaces:**
- Consumes: `newTurn`, `runTurn`, `askState`, `writer` (Task 4); `getSample` from `src/lib/platform/claude`; `ProposalGroup`, `ProposalCard`, `applyEntry`.
- Produces: `quickView(t: Turn | null): { proposals: ProposalEntry[]; rejected: string[]; error?: string; running: boolean; empty: boolean }` in `src/lib/views/quickchange.ts`. `empty` is true only when `status === "done"`, no proposals and no rejected.

- [ ] **Step 1: Write failing tests** for `quickView`: `null` gives no proposals, not running, not empty; a running turn gives `running: true` and `empty: false`; a done turn with no proposals gives `empty: true`; a done turn with only `rejected` gives the refusals and `empty: false`; an error turn gives `error` and `empty: false`; answer text on the turn never appears in the result.
- [ ] **Step 2:** Run `npx vitest run tests/views/quickchange.test.ts`. Expect FAIL.
- [ ] **Step 3: Implement `quickView`**, then `QuickChange.svelte`: one-line `<input>` (Enter sends, `aria-label="Describe a change"`), Send or Stop button, `let turn = $state<Turn | null>(null)`. Send replaces `turn` with `newTurn(...)` and calls `runTurn(turn, sample, [], { quick: true }, signal)`. Render from `quickView(turn)`: running line, `ProposalGroup` for more than one proposal else `ProposalCard` (same wiring as `Ask.svelte`), a `callout warn` line per refusal, a `callout err` for the error, "No changes proposed" for `empty`. Render nothing when `sample === null` or `askState.blocked`. Mount it under the heading in `Overview.svelte`.
- [ ] **Step 4:** Run the test file. Expect PASS.
- [ ] **Step 5:** Run the gates, then commit `feat: quick change prompt on Home`.

### Task 6: Tree header (collapse toggle and Quick Open button)

**Files:**
- Modify: `src/components/Tree.svelte`, `src/components/QuickOpen.svelte`

**Interfaces:**
- Produces: `openQuickOpen(): void`, exported from a `<script module>` block in `QuickOpen.svelte`. It resets the query and calls `showModal()` on the mounted dialog, matching the Cmd+K handler, and does nothing if none is mounted.

- [ ] **Step 1:** In `QuickOpen.svelte`, add the module script holding `let open: (() => void) | null` and the exported function; the instance sets it on mount and clears it on destroy, reusing the Cmd+K handler's open branch.
- [ ] **Step 2:** In `Tree.svelte`, add a sticky header above the sections: a full-width `<button class="search">` showing "Search config..." and a `Cmd+K` hint, styled like the repo's input tokens, calling `openQuickOpen()`; and a Collapse all / Expand all text button. Bind `open={expanded}` on both `<details>` levels (replacing the hardcoded `open`), with `let expanded = $state(true)` and the toggle flipping it.
- [ ] **Step 3:** Run the gates. Then check by hand: the button opens the dialog, Cmd+K still works, the toggle collapses and expands all groups, and a group can still be toggled by hand afterwards.
- [ ] **Step 4:** Commit `feat: search button and collapse toggle in the tree`.

### Task 7: Draggable divider

**Files:**
- Modify: `src/pages/Home.svelte`
- Test: none (the width logic is covered in Task 1)

**Interfaces:**
- Consumes: `Prefs.treeWidth`, `clampTreeWidth`, `TREE_WIDTH`, `App.setTreeWidth` (Task 1).

- [ ] **Step 1:** In `Home.svelte`, keep a local `width` `$state` initialised from `app.prefs.treeWidth ?? TREE_WIDTH.default`. Set the grid to `var(--tree-w) auto 1fr` with `style:--tree-w="{width}px"`. Remove the tree pane's `border-right` and give the divider that border.
- [ ] **Step 2:** Add `<div role="separator" aria-orientation="vertical" tabindex="0" aria-valuenow={width} aria-valuemin={TREE_WIDTH.min} aria-valuemax={TREE_WIDTH.max}>`. `pointerdown` calls `setPointerCapture`; `pointermove` sets `width` to `clampTreeWidth(e.clientX - home.left)` while dragging; `pointerup` calls `app.setTreeWidth(width)`. ArrowLeft and ArrowRight change `width` by 16 and save. `dblclick` resets to `TREE_WIDTH.default` and saves. Show a col-resize cursor and a hover/focus highlight.
- [ ] **Step 3:** Run the gates. Then check by hand: drag live, the width survives an app restart, keyboard steps work, double-click resets, and the width never leaves 200-600px.
- [ ] **Step 4:** Commit `feat: draggable divider between the tree and detail panes`.

### Task 8: Final proof

- [ ] **Step 1:** Run `npm run check`, `npx vitest run`, `npx vite build` and show the output.
- [ ] **Step 2:** Use `superpowers:requesting-code-review`, fix findings with `superpowers:receiving-code-review`.
- [ ] **Step 3:** `superpowers:verification-before-completion`, then `superpowers:finishing-a-development-branch` (push and PR into `main` using `.github/pull_request_template.md`). Do not merge.
