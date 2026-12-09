# Tree Collapsed By Default Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.

**Goal:** the sidebar tree loads with every section and group closed.

**Architecture:** change the initial value of the `expanded` state in `Tree.svelte`.

**Tech Stack:** Svelte 5, Vitest, happy-dom.

**Spec:** `docs/superpowers/specs/2026-12-09-tree-collapsed-default-design.md`

## Global Constraints

- The toggle reads "Expand all" on load.
- A refresh never closes or reopens what the user arranged.

## Review Focus

- Opening the app on a link to an item: the way to that item is open.

---

### Task 1: Start collapsed

**Files:**
- Modify: `src/components/Tree.svelte`
- Test: `tests/ui/tree.svelte.test.ts`

- [ ] **Step 1:** Update tests. All `details` are closed on mount; one toggle click opens all; a second closes all. Drop the now-wrong initial toggle clicks. Add: mounting with `selected: "/a/app:model"` leaves every `details` open.
- [ ] **Step 2:** Run `npx vitest run tests/ui/tree.svelte.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Set `let expanded = $state(false);`.
- [ ] **Step 4:** Run `npm run check && npx vitest run && npx vite build`. Expected: all pass.
- [ ] **Step 5:** Commit `fix(tree): start collapsed`.
