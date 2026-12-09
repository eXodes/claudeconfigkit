# Plugin Tree Label Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Plugin names in the tree use the same type as the group rows, and group rows get the standard chevron gap.

**Architecture:** CSS change in one Svelte component.

**Tech Stack:** Svelte 5 scoped CSS.

**Spec:** `docs/superpowers/specs/2026-12-09-plugin-tree-label-design.md`

## Global Constraints

- Existing tokens only. The status note looks unchanged.
- Gates: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.

## Review Focus

- Long status note: wraps as it did before.
- Off plugin: name and note stay faded.

---

### Task 1: Plugin label type

**Files:**
- Modify: `src/components/Tree.svelte` (`<style>`)

No unit test: jsdom cannot see computed type. The visual check is the proof.

- [ ] **Step 1:** Share `font-size: var(--t-md); font-weight: 500; text-transform: none; letter-spacing: normal;` between `.group summary` and `.plugin > summary`. Flex, gap and padding stay on `.group summary`.
- [ ] **Step 2:** Add `font-size: var(--t-xs)` to `.plugin .note`.
- [ ] **Step 3:** Delete `gap: var(--s1)` from `.group summary` and the whole `.group summary::before` rule, so the global 8px chevron margin applies. The count stays right through `.n { margin-left: auto }`.
- [ ] **Step 4:** Run the gates.
- [ ] **Step 5:** `npx vite`, open `/tests/mock/`, check light and dark, and 900px width.
- [ ] **Step 6:** Commit `fix(tree): align plugin labels and group chevron gap`.
