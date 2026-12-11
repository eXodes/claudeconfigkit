# Layer mark meaning Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Home tree mark says "applies from" and shows claude.ai for claude.ai-sourced rows; the Inspector meta mark says "stored in" and follows the file layer and the whole-project tick.

**Architecture:** `itemLayer` stays the "applies from" helper. A new `storedIn` in `src/lib/views/layer.ts` is the "stored in" helper. `LayerMark` gets an optional `prefix` that goes in front of the label in `title` and `aria-label`.

**Tech Stack:** Svelte 5 (runes), TypeScript, vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-layer-mark-meaning-design.md`

## Global Constraints

- Gates after every task: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- No spec, plan or task references in code, tests or comments. Conventional Commits.
- UI work reads `DESIGN.md` first and updates it in the same branch.
- Motion and layout of the marks do not change.

## Review Focus

- A tree row for a synced skill or connector in the Global section shows claude.ai; project-section rows are unchanged.
- The Inspector mark for a synced skill or connector shows Global, not claude.ai.
- Ticking "Apply to the whole project" on a state item flips the Inspector mark to Project; unticking restores it.
- Items with no project (a global plugin state) never flip.

---

### Task 1: Helpers and tree

**Files:**
- Modify: `src/lib/views/layer.ts`
- Modify: `src/lib/views/tree.ts` (`row()`, the import on line 6)
- Test: `tests/layer.test.ts`, `tests/views/tree.test.ts`

- [ ] **Step 1: Failing tests.** In `tests/layer.test.ts` add `storedIn` cases: a synced skill item gives `global`; a `skill-state` item with a project gives `project-local`, and `project-shared` with `wholeProject` true; a `plugin-state` item without a project stays `global` with the tick; a non-state item with a project ignores the tick. In `tests/views/tree.test.ts` add: a synced skill and a connector under the Global section have `layer: "claude-ai"`, an ordinary global setting has `layer: "global"`.
- [ ] **Step 2: Run, expect failure.** `npx vitest run tests/layer.test.ts tests/views/tree.test.ts`
- [ ] **Step 3: Implement.** In `layer.ts` add `storedIn(i: Item, wholeProject = false): LayerKey` returning `"project-shared"` when `wholeProject && i.kind.endsWith("-state") && i.project`, else `i.layer`. In `tree.ts` import `itemLayer` and use `layer: itemLayer(i)` in `row()`.
- [ ] **Step 4: Run, expect pass, then all gates.**
- [ ] **Step 5: Commit.** `fix(views): tree marks show claude.ai sources, add stored-in layer helper`

### Task 2: Meaning in the marks

**Files:**
- Modify: `src/components/LayerMark.svelte`
- Modify: `src/components/Tree.svelte` (line 94)
- Modify: `src/components/Inspector.svelte` (line 116, import)
- Test: `tests/ui/tree.svelte.test.ts`, `tests/ui/inspector.svelte.test.ts`

- [ ] **Step 1: Failing tests.** Tree test: a mixed section's mark has `aria-label` "Applies from: Global". Inspector test: the meta mark has `aria-label` "Stored in: Global" for a synced skill, and "Stored in: Project" after the whole-project checkbox is ticked on a state item.
- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3: Implement.** `LayerMark`: optional `prefix`; label is `prefix ? \`${prefix}: ${m.label}\` : m.label` for both `title` and `aria-label`. `Tree`: `prefix="Applies from"`. `Inspector`: `<LayerMark layer={storedIn(item, wholeProject)} prefix="Stored in" />`.
- [ ] **Step 4: Run, expect pass, then all gates.**
- [ ] **Step 5: Commit.** `feat(ui): layer marks say applies from in the tree and stored in in the inspector`

### Task 3: Design doc and mock check

**Files:**
- Modify: `DESIGN.md` (§ Layer mark: "Where it shows" and a new bullet)
- Modify: `tests/mock/main.ts` (a synced skill and a connector, if missing)

- [ ] **Step 1:** Add to § Layer mark: the tree mark means applies from, the Inspector meta mark means stored in (the item's own file layer, Project when the whole-project tick is on); tooltip and aria carry the prefix.
- [ ] **Step 2:** `npx vite`, open `/tests/mock/`, emulate light and dark, check at 900px: synced skill and connector show claude.ai in the tree and Global in the Inspector; ticking the whole-project box on a state item flips the Inspector mark to Project; tooltips read "Applies from: …" and "Stored in: …".
- [ ] **Step 3:** All gates, then commit. `docs(design): layer mark meaning per place`
