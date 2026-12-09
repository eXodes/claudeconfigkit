# Global Plugin Toggle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development or superpowers:executing-plans, as the user chooses.

**Goal:** every plugin installed at user scope shows in `Global > Plugins` with its on/off state and can be disabled or enabled there.

**Architecture:** emit one global `plugin-state` item per user-installed plugin, route it through the existing CLI path at `--scope user`, and list it in the tree's Global Plugins group.

**Tech Stack:** Svelte 5, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-10-global-plugin-toggle-design.md`

## Global Constraints

- Writes go through `cli()` in `src/lib/actions.ts`; no direct file write.
- A global state never offers the whole-project checkbox.
- A plugin installed only for projects gets no global item.
- No new component, token or interaction pattern.
- Comments carry no plan task numbers or spec section refs.

## Review Focus

- `route()` and `availableActions` for a `plugin-state` with no `project`: nothing may reach `settings.local.json` or a project cwd.
- Item ids stay unique: the global state id differs from the `enabledPlugins` entry id.

---

### Task 1: Global state items and CLI routing

**Files:**
- Modify: `src/lib/scan/plugin-state.ts`
- Modify: `src/lib/actions.ts`
- Test: `tests/scan/model.test.ts`, `tests/actions.test.ts`

- [ ] **Step 1:** Failing tests.
  - `tests/scan/model.test.ts`: a plugin installed at user scope with no `enabledPlugins` entry yields one global `plugin-state` item, `value.enabled` true; the same plugin off yields `disabled: true`; a managed entry adds `locked`; a plugin with `projects` yields none.
  - `tests/actions.test.ts`: a global `plugin-state` that is on offers `["disable"]`, off `["enable"]`; with `wholeProject` it offers `[]`; locked offers `[]`; `runAction(..., "disable")` runs `claude plugin disable --scope user -- 'p@synced'` with cwd `undefined`; an id that is not `name@marketplace` is invalid.
- [ ] **Step 2:** Run the new tests, expect failures.
- [ ] **Step 3:** `pluginStateItems`: add the global items after the per-project ones, per the spec's Item section. `home` is already a parameter.
- [ ] **Step 4:** `actions.ts`: `route()` accepts a global `plugin-state`; `availableActions` returns `[]` for `wholeProject` without a `project`; the `plugin-state` case in `runAction` picks `--scope user` and no cwd without a `project`, and `touched(ctx, "plugin", "user", undefined)`.
- [ ] **Step 5:** Run `npx vitest run`, all green.
- [ ] **Step 6:** Commit `fix(plugins): toggle a plugin at user scope`.

### Task 2: Global Plugins group in the tree

**Files:**
- Modify: `src/lib/views/tree.ts`
- Test: `tests/views/tree.test.ts`

- [ ] **Step 1:** Failing tests. `Global > Plugins` lists a row per global state (name without marketplace, detail `off` when off) whose `item` is the state and whose `def` is the `settings.json` entry when there is one; a global entry with no state row is still listed; `definitionOf` of a global state returns the managed entry, else the `settings.json` one, else nothing.
- [ ] **Step 2:** Run, expect failures.
- [ ] **Step 3:** `pluginEntry` accepts an undefined project and then skips the project-scoped lookups. In `treeSections`, build the Global section's plugin group from the global states plus the remaining entries. Reuse `shortId`, `row` and the detail wording of `pluginRows`; do not duplicate its source logic, extract the shared part if needed.
- [ ] **Step 4:** Run `npx vitest run`, all green.
- [ ] **Step 5:** Commit `fix(tree): list every user plugin under Global`.

### Task 3: Docs and mock

**Files:**
- Modify: `DESIGN.md`
- Modify: `tests/mock/main.ts`

- [ ] **Step 1:** `DESIGN.md`: update the Tree row and State toggle bullets per the spec's Docs section.
- [ ] **Step 2:** `tests/mock/main.ts`: add a user-installed synced plugin with no `enabledPlugins` entry so its Global row shows.
- [ ] **Step 3:** Run `npm run check`, `npx vitest run`, `npx vite build`; all pass.
- [ ] **Step 4:** Look at `/tests/mock/` via `npx vite`: Global > Plugins rows, Disable on an on plugin, Enable on an off one, no checkbox; light, dark, 900px width.
- [ ] **Step 5:** Commit `docs(design): global plugin toggle`.
