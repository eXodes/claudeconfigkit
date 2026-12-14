# Fix the E2E Findings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the four app findings PR #43 recorded: batch proposal actions during streaming, the ownership warning on proposal ticks, the colour-only failed tool line and the class-only tree selection.

**Architecture:** Component-level changes only. `ProposalGroup` learns whether its turn is still running (`live`) and owns writes to `include`. `ToolLine` says "failed" in words. `Tree` marks highlighted rows with `aria-current="true"` instead of a class.

**Tech Stack:** Svelte 5 runes, TypeScript, Vitest + happy-dom (`tests/ui`), Playwright (`tests/e2e`, CI only here).

**Spec:** `docs/superpowers/specs/2026-12-14-e2e-findings-design.md`

## Global Constraints

- Branch `fix/e2e-findings`; never commit to `main`, never merge.
- Gates before each task's commit: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`. `npx playwright test` cannot run in the cloud workspace; it runs in CI once the PR opens. E2E edits are still written and must type-check.
- Motion only through `dur()` from `src/lib/motion`; no literal durations.
- No code comments unless an edge case needs one. No em dashes in copy or docs.
- Conventional Commits. Plan task numbers and spec refs never appear in code, tests or comments.

## Review Focus

- A proposal that arrives after the user unticked everything: it arrives ticked, but batch buttons stay disabled until the turn ends (Task 1 test covers the live gate).
- A turn that ends by Stop or error: `live` must turn false so batch buttons come back (Task 1 test flips `live` to false).
- A single proposal (no group) while streaming: its own Apply stays usable; out of scope, unchanged.
- A failed tool line with a target: the word follows the mono target, not inside `<code>` (Task 3 test).
- A state row highlighted for its definition: gets `aria-current="true"` too (Task 4 updates the existing def test).

---

### Task 1: Batch proposal actions wait for the turn to end

**Files:**
- Modify: `src/components/ProposalGroup.svelte`, `src/pages/Ask.svelte`, `src/components/QuickChange.svelte`, `docs/ui-behaviour.md`
- Create: `tests/ui/proposals.svelte.test.ts`
- Modify: `tests/e2e/ask.e2e.ts`, `tests/e2e/home-actions.e2e.ts`

**Interfaces:**
- Produces: `ProposalGroup` prop `live?: boolean` (default `false`).

- [ ] **Step 1: Write the failing unit test** in `tests/ui/proposals.svelte.test.ts` (`// @vitest-environment happy-dom`). Mount `ProposalGroup` with `$state` props `{ entries: [two open entries, include: true], prompt: "x", writer: {} as Writer, live: true }` (build entries as `{ p: { itemId, file: "/h/s.json", keyPath: [k], before: "{}", after: "{}" }, status: "open", include: true }`).
  - `it("holds the batch actions while the turn is still running")`: button "Apply selected (2)" and "Discard rest" are `disabled`; text "More changes may still arrive." is present. Set `props.live = false`, `flushSync()`: both enabled.
- [ ] **Step 2: Run** `npx vitest run tests/ui/proposals.svelte.test.ts`. Expected: FAIL (buttons enabled).
- [ ] **Step 3: Implement.** `ProposalGroup`: add `live = false`; Apply selected `disabled={!k || busy || live}`; Discard rest `disabled={busy || live}`; inside the action branch, `{#if live}<p class="muted" transition:slide={{ duration: dur("base") }}>More changes may still arrive.</p>{/if}`. `Ask.svelte`: `live={t.status === "running"}`. `QuickChange.svelte`: `live={v.running}`.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: E2E.** `ask.e2e.ts`: delete the `test.fixme(...)` line in "proposals cannot be applied while more are still arriving" and add `await expect(button(page, "Discard rest")).toBeDisabled();`. `home-actions.e2e.ts`: new test "a quick change holds the batch actions while the turn runs": send a quick change that proposes several edits (same prompt as the existing quick change test), wait for the group header, assert Stop visible and `/^Apply selected/` and "Discard rest" disabled.
- [ ] **Step 6: Docs.** `docs/ui-behaviour.md`: new `## Proposals` section before `## Lists`: "While Claude is still answering, Apply selected and Discard rest stay disabled under the line \"More changes may still arrive.\", because new proposals arrive ticked. Select all, Select none and each card's Discard stay usable. Applies to Ask Claude and Quick change."
- [ ] **Step 7: Gates** (check, vitest, build) pass. **Commit:** `fix(ask): hold batch proposal actions while the turn runs`.

### Task 2: Proposal ticks go through the group

**Files:**
- Modify: `src/components/ProposalCard.svelte`, `src/components/ProposalGroup.svelte`
- Test: `tests/ui/proposals.svelte.test.ts`

**Interfaces:**
- Consumes: Task 1 test helpers.
- Produces: `ProposalCard` prop `oninclude?: (v: boolean) => void`.

- [ ] **Step 1: Failing test** `it("ticking a proposal changes it without an ownership warning")`: spy `console.warn`; mount the group with `live: false`; click the first `input[type=checkbox]`; `flushSync()`. Expect `entries[0].include === false`, "Apply selected (1)" present, and no warn call whose first argument contains `ownership_invalid_mutation`.
- [ ] **Step 2: Run.** Expected: FAIL on the warning assertion.
- [ ] **Step 3: Implement.** `ProposalCard`: add `oninclude`; checkbox `checked={entry.include} onchange={(e) => oninclude?.(e.currentTarget.checked)}` (drop `bind:`). `ProposalGroup`: pass `oninclude={(v) => (e.include = v)}`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Gates. Commit:** `fix(ask): let the proposal group own the include tick`.

### Task 3: A failed tool line says so

**Files:**
- Modify: `src/components/ToolLine.svelte`, `DESIGN.md` (Tool line bullet)
- Test: `tests/ui/ask.svelte.test.ts`, `tests/e2e/ask.e2e.ts`

- [ ] **Step 1: Failing test.** Replace "a failed tool line keeps the warn style" with `it("a failed tool line keeps the warn style and says it failed")`: failed line has class `bad` and `textContent` ends with "failed"; a failed line with label "Read item · model" has `code` text exactly "model"; an ok line's text does not contain "failed".
- [ ] **Step 2: Run** `npx vitest run tests/ui/ask.svelte.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** In `ToolLine.svelte`, after the target: `{#if !e.ok}<span>failed</span>{/if}`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: E2E + docs.** `ask.e2e.ts` first test: the failed line locator becomes `page.locator(".tool-line.bad")`, assert `toContainText("Read item")` and `toContainText("failed")`; keep the colour check; update the comment to say the line names the failure. DESIGN.md Tool line bullet: "`.bad` (a failed call) takes `warn` text on `warn-bg`, `sm` radius, and ends with the word \"failed\", so the failure is not colour alone."
- [ ] **Step 6: Gates. Commit:** `fix(ask): name a failed tool call in words`.

### Task 4: Tree marks the selected item with aria-current

**Files:**
- Modify: `src/components/Tree.svelte`, `DESIGN.md` (Tree bullet), `docs/ui-behaviour.md` (Tree > Highlighting)
- Test: `tests/ui/tree.svelte.test.ts`, `tests/e2e/home.e2e.ts`

- [ ] **Step 1: Failing tests.** In `tree.svelte.test.ts`, every `a.sel` selector becomes `a[aria-current="true"]`, and `links[0].classList.contains("sel")` becomes `links[0].getAttribute("aria-current") === "true"`. Add to the def test: no link has class `sel`.
- [ ] **Step 2: Run** `npx vitest run tests/ui/tree.svelte.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** `Tree.svelte`: link gets `aria-current={sel ? "true" : undefined}` and `class={{ off: r.off }}`; `reveal()` queries `a[aria-current="true"]`; CSS rule `a.sel` becomes `a[aria-current="true"]` with the same body (keeps the `--text-2`/`--text-3` rebinds `tests/design.test.ts` checks).
- [ ] **Step 4: Run** tree tests and `tests/design.test.ts`. Expected: PASS.
- [ ] **Step 5: E2E + docs.** `home.e2e.ts`: `toHaveClass(/\bsel\b/)` becomes `toHaveAttribute("aria-current", "true")`, `not.toHaveClass(...)` becomes `not.toHaveAttribute("aria-current")`. DESIGN.md Tree bullet: "the selected row uses `sel` with `sel-text` and carries `aria-current=\"true\"`, the one marker of selection". `docs/ui-behaviour.md` Highlighting: add "Each highlighted copy carries `aria-current=\"true\"`, so assistive tech hears which rows are the selection."
- [ ] **Step 6: Gates. Commit:** `fix(tree): expose the selected rows with aria-current`.

### Finish

- [ ] Fresh gates: `npm run check`, `npx vitest run`, `npx vite build`; show output.
- [ ] Whole-branch review.
- [ ] Ask Exo before opening the PR (they asked to reconfirm). Then push, open the PR from `.github/pull_request_template.md` with "Playwright runs in CI; the light and dark look at 900px is left to Exo on the PR preview", and watch CI.
