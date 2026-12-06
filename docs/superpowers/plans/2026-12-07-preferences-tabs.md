# Preferences Tabs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Group Preferences into three tabs and give every form field one standard shape.

**Architecture:** Native ARIA tabs driven by the router param (`#/preferences/<tab>`). A shared `.field` pattern in `src/app.css` replaces per-component grids. Panels stay mounted and are hidden, so drafts survive tab switches.

**Tech Stack:** Svelte 5 (runes), TypeScript, Vitest, Vite.

**Spec:** `docs/superpowers/specs/2026-12-07-preferences-tabs-design.md`

## Global Constraints

- No new dependency. No change to `src/lib/write.ts`, `src/lib/actions.ts`, `src/lib/history/` or the `Host` interface.
- Tabs: **Claude Code** (`claude`), **Projects** (`projects`), **App** (`app`). Default is `claude`.
- Claude Code keeps per-field Save. Projects keeps immediate actions. App keeps a Save/Revert footer and shows a dot on its tab while dirty.
- No spec or plan references in code, tests or comments.
- Gates before every task-ending commit: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.

## Review Focus

- Unknown or empty tab param (`#/preferences/nope`): falls back to `claude`.
- Edit an App field, switch tabs, switch back: draft is still there and the dot stayed on.
- Invalid App value (drift under 2 seconds, bad regex, non-integer retention): Save disabled, offending field has `aria-invalid`, message shown beside it.
- No tracked projects: Projects tab still renders the add-folder field.
- Arrow Left on the first tab and Arrow Right on the last wrap around.

## File Structure

- `src/lib/views/prefs.ts`: tab ids, labels, param parsing.
- `src/app.css`: shared field and tab styles.
- `src/pages/Preferences.svelte`: tablist and panels.
- `src/components/ClaudeSettings.svelte`: Claude Code panel body.
- `src/components/AppPrefs.svelte`: Projects and App panel bodies, chosen by a `section` prop.

---

### Task 1: Tab ids and param parsing

**Files:**
- Modify: `src/lib/views/prefs.ts`
- Test: `tests/views/prefs.test.ts`

**Interfaces:**
- Produces: `PREF_TABS: readonly { id: "claude" | "projects" | "app"; label: string }[]` and `prefTab(param?: string): PrefTab["id"]`, where `PrefTab` is the element type of `PREF_TABS`.

- [ ] **Step 1: Write failing tests** in `tests/views/prefs.test.ts`: `prefTab("projects")` is `"projects"`, `prefTab("app")` is `"app"`, `prefTab(undefined)`, `prefTab("")` and `prefTab("nope")` are `"claude"`, and `PREF_TABS.map(t => t.id)` equals `["claude", "projects", "app"]`.
- [ ] **Step 2: Run** `npx vitest run tests/views/prefs.test.ts`. Expected: FAIL, `prefTab` is not exported.
- [ ] **Step 3: Implement** `PREF_TABS` (labels "Claude Code", "Projects", "App") and `prefTab` in `src/lib/views/prefs.ts`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: preference tab ids`.

### Task 2: Shared field and tab styles

**Files:**
- Modify: `src/app.css`

**Interfaces:**
- Produces classes: `.fields` (vertical stack, `--s4` gap, `max-width: 36rem`), `.field` (stacked label, control at `width: 100%`, then `.help`), `.help` (`--t-sm`, `--text-2`), `.check` (label row: checkbox, text, optional `.help`), `.form-foot` (button row), `.tabs` and `.tabs [role="tab"]` (underline style, `aria-selected="true"` uses `--accent`), `.tabs .dot` reuses the existing `.dot`.
- Input rule additions: `:disabled` dims the control, `[aria-invalid="true"]` uses `border-color: var(--err)`.

- [ ] **Step 1: Add the styles** using existing tokens only (`--s*`, `--line`, `--text-2`, `--accent`, `--err`, `--t-sm`).
- [ ] **Step 2: Run** `npx vite build`. Expected: success.
- [ ] **Step 3: Commit** `feat: shared form field styles`.

### Task 3: Tabs on the Preferences page

**Files:**
- Modify: `src/pages/Preferences.svelte`, `src/components/AppPrefs.svelte`

**Interfaces:**
- Consumes: `PREF_TABS`, `prefTab` (Task 1); `route`, `go` from `src/lib/router.svelte.ts`.
- Produces: `AppPrefs` props `{ section: "projects" | "app"; dirty?: boolean }`, with `dirty` bindable. `section="projects"` renders the tracked-projects block. `section="app"` renders Built-in Claude, Checks, History, Redaction and the Save/Revert footer. The draft state stays at component level so both sections share the `busy` flag, and `dirty` is only set by the App section.

- [ ] **Step 1: In `AppPrefs.svelte`**, add the `section` prop and show each half only for its section with `{#if}`. The page mounts one instance per section (both stay mounted), so each keeps its own state. Expose `dirty` via `$bindable`.
- [ ] **Step 2: In `Preferences.svelte`**, render a `role="tablist"` of `<button role="tab" id="tab-{id}" aria-selected aria-controls="panel-{id}" tabindex>` from `PREF_TABS`, selecting with `go("preferences", id)`. Left/Right/Home/End move selection, wrapping at the ends. Render three `role="tabpanel"` sections with `hidden` for the inactive ones. The App tab shows `<span class="dot info">` and a visually hidden "unsaved changes" label while `dirty`. Remove the `<hr>`.
- [ ] **Step 3: Run** the three gates. Expected: all pass.
- [ ] **Step 4: Manual check**: tabs switch, hash updates, reload keeps the tab, an App edit survives a tab switch.
- [ ] **Step 5: Commit** `feat: group preferences into tabs`.

### Task 4: Claude Code panel fields

**Files:**
- Modify: `src/components/ClaudeSettings.svelte`

**Interfaces:**
- Consumes: `.fields`, `.field`, `.help` (Task 2).

- [ ] **Step 1: Drop the `<h2>`.** Make "Write to" a `.field` with a `<label for>` and the file path as `.help`.
- [ ] **Step 2: Rewrite the `row` snippet** as a `.field`: `<label for="s-{key}">` with the key as `<code>`, the control plus inline Save, then `.help` holding the override badge or the description. Give each control the matching `id`. Keep `aria-label` off controls that now have a label.
- [ ] **Step 3: Wrap Agent models in** `<fieldset>` with `<legend>`, one `.field` per agent. Keep "All settings" `<details>` and the filter. Delete the local `.grid`, `.control` and width CSS.
- [ ] **Step 4: Run** the three gates. Expected: all pass.
- [ ] **Step 5: Manual check**: clicking a label focuses its control; per-field Save still writes and shows the status.
- [ ] **Step 6: Commit** `feat: standard fields for Claude Code settings`.

### Task 5: Projects and App panel fields

**Files:**
- Modify: `src/components/AppPrefs.svelte`

**Interfaces:**
- Consumes: `.fields`, `.field`, `.help`, `.check`, `.form-foot` (Task 2).

- [ ] **Step 1: Projects section**: add-folder becomes a `.field` with a label and the full-path hint as `.help` (the existing `trackMsg` shows there as an `aria-invalid` message). Include-Desktop becomes a `.check`. Keep row drag, reorder and Name/Label inputs, restyled with the shared input rule.
- [ ] **Step 2: App section**: one `<fieldset>` with `<legend>` each for Built-in Claude, Checks, History, Redaction. Every row is a `.field` or `.check`. Replace the single `problem` callout with per-field messages: split `problem` into a `Record<"drift" | "retention" | "model" | "patterns", string | undefined>` derived value, set `aria-invalid` and show the message as `.help`. Save stays disabled while any entry is set.
- [ ] **Step 3: Keep the footer** as `.form-foot` with Save and Revert, and the saved/error status callout. Delete the local `.grid`, `.row` and width CSS.
- [ ] **Step 4: Run** the three gates. Expected: all pass.
- [ ] **Step 5: Manual check**: drift `1` marks the drift field; `(` in redaction marks that field; Save clears the dot.
- [ ] **Step 6: Commit** `feat: standard fields for project and app preferences`.
