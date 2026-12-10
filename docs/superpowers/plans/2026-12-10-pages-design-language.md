# Pages design language Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring Overview, Timeline, Ask and Preferences into the design language: every view change moves, every file or value shows its layer mark, no part misuses a colour. Then show a believable project in the landing preview and regenerate the README screenshot from it.

**Architecture:** Add three shared CSS parts and their `DESIGN.md` entries first, then apply them page by page. Layer marks reuse `markFor` and `LayerMark.svelte`; motion reuses Svelte `slide`/`fade`/`fly`/`flip` with `dur()`. Two small view-model changes (`overriddenBy`, `ToolEvent.itemId`) are test-first. The landing preview keeps its markup and gets new sample data; the screenshot is a transparent headless-Chrome capture of it.

**Tech Stack:** Svelte 5 (runes), TypeScript, vitest, vite, headless Chrome (capture only, not a dependency).

**Spec:** `docs/superpowers/specs/2026-12-10-pages-design-language-design.md`

## Global Constraints

- Never name plan tasks, spec sections or workflow terms in code, tests or comments.
- Time every transition with `dur("fast" | "base" | "slow")` from `src/lib/motion.ts`; never a literal duration. Reduced motion makes `dur()` return 0.
- Colours, sizes, radii and spacing come from tokens (`--text-2`, `--line`, `--s2`, `--r-full`, `--t-sm`). No new colour tokens.
- Use `LayerMark.svelte` for marks; never inline an icon SVG. A mark is never the only carrier of the layer (it keeps `title` and `aria-label`).
- The selection tint (`--sel`) is for selection only; layers never use `badge warn`.
- Do not touch `src/lib/write.ts`, `src/lib/actions.ts`, `src/lib/history/`, `src/lib/claude/redact.ts`, `src/lib/claude/tools.ts`, `src/lib/platform/host.ts` or the `index.html` manifest. No `{@html}`, no new dependencies.
- The landing page stays light-only, tokens only, with no remote scripts, styles or images.
- Gates before every commit that ends a task: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- Conventional Commits. Any subagent dispatch names its model explicitly.

## Review Focus

- A finding, change or tool event whose file is not a tracked item: no mark, no crash, name still shown.
- "Overridden by" where only managed settings override: one pill, "Managed policy", shield mark.
- Unsaved edits in the Preferences App tab survive a tab switch (panels stay mounted).
- A Timeline entry whose file was since removed: no mark, the diff still opens.
- A `read_item` tool event whose item id no longer exists: plain text line, no mark.
- The screenshot stays transparent with the shadow whole (`file docs/screenshot.png` says RGBA; corners alpha 0).
- The longer preview tree must not overflow the grid at the preview's narrow-width breakpoints.

---

### Task 1: Shared styles and design doc

**Files:**
- Modify: `src/app.css`, `DESIGN.md`

**Interfaces:**
- Produces: global classes `.layer-pill`, `.tool-line` (with `.tool-line.bad`), `.prompt-card`.

- [ ] **Step 1: Add the classes to `src/app.css`**, next to `.layer-chip`:
  - `.layer-pill`: inline-flex, `gap: var(--s1)`, padding `0 var(--s2) 0 2px`, `border: 1px solid var(--line)`, `border-radius: var(--r-full)`, `font-size: var(--t-sm)`, `color: var(--text-2)`, no background.
  - `.tool-line`: inline-flex, `gap: var(--s2)`, `align-items: center`, `font-size: var(--t-sm)`, `color: var(--text-2)`; its `code` child uses `--mono`. `.tool-line.bad`: `color: var(--warn)`, `background: var(--warn-bg)`, `border-radius: var(--r-sm)`, padding `0 var(--s2)`.
  - `.prompt-card`: `background: var(--panel)`, `border: 1px solid var(--line)`, `border-radius: var(--r-md)`, padding `var(--s2) var(--s3)`, `justify-self: end`, `max-width: 80%`.
- [ ] **Step 2: Document in `DESIGN.md` Components** one entry each: Layer pill, Tool line, Prompt card, and a Disclosure line under Motion ("a panel that opens slides on `base` and folds back into its trigger; a list that filters moves rows with `flip` on `base`"). Correct the Dialog entry: an inline panel (the restore panel) slides open on `base`; only a floating dialog scales on `slow`. Remove "Overridden by" from any text that calls it a warn badge.
- [ ] **Step 3: Run gates.** Run `npx vitest run tests/design.test.ts` then `npm run check`. Expected: PASS, 0 errors.
- [ ] **Step 4: Commit** `feat(design): layer pill, tool line and prompt card`.

---

### Task 2: `overriddenBy` returns layers

**Files:**
- Modify: `src/lib/views/prefs.ts`, `src/components/ClaudeSettings.svelte` (call site only, kept compiling)
- Test: `tests/views/prefs.test.ts`

**Interfaces:**
- Produces: `export type Override = { layer: LayerKey; label: string }`; `overriddenBy(...)` keeps its parameters and returns `Override[]`. `LayerKey` comes from `src/lib/views/layer.ts`.

- [ ] **Step 1: Update the existing `overriddenBy` assertions and add tests** in `tests/views/prefs.test.ts`:
  - `"reports the layer key with each label"`: a project-local value over a global target gives `[{ layer: "project-local", label: <targetLabel> }]`.
  - `"a managed value comes first as managed policy"`: result starts with `{ layer: "managed", label: "managed policy" }`.
  - `"project-shared outranks nothing above a project-local target"`: unchanged ordering, now as objects.
- [ ] **Step 2: Run** `npx vitest run tests/views/prefs.test.ts`. Expected: FAIL (strings, not objects).
- [ ] **Step 3: Change `overriddenBy` in `src/lib/views/prefs.ts`** to push `{ layer: "managed", label: "managed policy" }` and `{ layer: col, label: targetLabel(...) }`. Update `ClaudeSettings.svelte` to compile (`over.map((o) => o.label).join(", ")` for now).
- [ ] **Step 4: Run** the same test file, then `npm run check`. Expected: PASS.
- [ ] **Step 5: Commit** `refactor(prefs): overriddenBy returns the layer with each label`.

---

### Task 3: Preferences page

**Files:**
- Modify: `src/components/ClaudeSettings.svelte`, `src/components/AppPrefs.svelte`, `src/pages/Preferences.svelte`
- Test: `tests/ui/prefs-write.test.ts` (extend)

**Interfaces:**
- Consumes: `Override` (Task 2), `.layer-pill` (Task 1), `LayerMark` (`{ layer, size?, decorative? }`).

- [ ] **Step 1: Write the failing UI tests** in `tests/ui/prefs-write.test.ts` (match its mount style):
  - `"overridden by shows one layer pill per beating layer"`: a setting overridden at project and project-local renders two `.layer-pill` elements, each containing a `[role=img]` with the layer name, and no `.badge.warn` with the text "Overridden by".
  - `"write target shows its layer mark"`: the "Write to" row contains a `[role=img]` labelled "Global" for the Global target.
  - `"unsaved App tab edits survive a tab switch"`: type in an App field, switch to Claude then back, the value is kept.
- [ ] **Step 2: Run** `npx vitest run tests/ui/prefs-write.test.ts`. Expected: the two pill and mark tests FAIL.
- [ ] **Step 3: `ClaudeSettings.svelte`.**
  - Replace the "Overridden by" badge with the text "Overridden by" in `text-2` followed by one `.layer-pill` per `Override` (a `LayerMark` with `decorative` plus the label). Keep the "Ignored from project files" `badge warn`.
  - Show `LayerMark` beside the "Write to" path, using the target's layer.
  - Agent rows: replace `<small>` Global text with a `LayerMark` plus the project name (global agents: Global mark).
  - `legend` and `summary` use `font-size: var(--t-sm)`, `font-weight: 600`, `color: var(--text-2)`.
  - "All settings" `<details>`: drive it with a `bind:open` and wrap the content in a block that uses `transition:slide={{ duration: dur("base") }}`; filtered rows get `animate:flip={{ duration: dur("base") }}`.
- [ ] **Step 4: `Preferences.svelte`.** Keep all three panels mounted. Give each `tabpanel` a `fast` opacity transition (CSS with `--dur-fast` and `--ease-out`) on a `data-active` flag instead of relying on `hidden` alone; hidden panels stay `hidden` after the transition (`transition-behavior: allow-discrete`, falling back to instant).
- [ ] **Step 5: `AppPrefs.svelte`.** Project rows show their layer mark (`project-shared`); a newly added or removed project row enters and leaves with `slide` on `base`.
- [ ] **Step 6: Run** `npx vitest run` and `npm run check`. Expected: PASS, 0 errors, 0 warnings.
- [ ] **Step 7: Commit** `feat(preferences): layer pills, marks and motion`.

---

### Task 4: Ask page

**Files:**
- Modify: `src/lib/views/segments.ts`, `src/lib/claude/ask.svelte.ts`, `src/pages/Ask.svelte`, `src/components/ProposalCard.svelte`
- Test: `tests/views/segments.test.ts`, `tests/claude/ask.test.ts`, `tests/ui/` (new `ask.svelte.test.ts` only if no Ask test exists)

**Interfaces:**
- Produces: `ToolEvent = { name: string; label: string; ok: boolean; at: number; itemId?: string }`.
- Consumes: `.prompt-card`, `.tool-line` (Task 1), `markFor` / `itemLayer` from `src/lib/views/layer.ts`.

- [ ] **Step 1: Write failing tests.**
  - `ask.test.ts` `"a read_item event records the item id"`: after a `read_item` call with `item_id: "x"`, `t.events[0].itemId === "x"`; a `list_items` event has `itemId === undefined`.
  - A UI test `"a tool line shows the item's layer mark, and none for an unknown id"`: one event with a real item id renders a `[role=img]` inside `.tool-line`; one with an unknown id renders none and does not throw.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Add `itemId?: string`** to `ToolEvent` and set it in `runTurn` where `id` is already read (only when it is a string).
- [ ] **Step 4: `Ask.svelte`.**
  - `.you` becomes `class="prompt-card"` (delete its `sel` tint rules; keep the `Markdown` inside).
  - Replace `.chip` with `<span class="tool-line" class:bad={!s.e.ok}>`: the layer mark when `s.e.itemId` resolves (via `app.items`), then the label.
  - New turns enter with `fly={{ y: 8, duration: dur("base") }}`; the `scope` line uses `slide` on `base`.
- [ ] **Step 5: `ProposalCard.svelte`.** Add the file's `LayerMark` (from `markFor(app.items, p.file)`) before the `code` path, when it resolves.
- [ ] **Step 6: Run** `npx vitest run` and `npm run check`. Expected: PASS.
- [ ] **Step 7: Commit** `feat(ask): prompt card, tool line with layer mark and motion`.

---

### Task 5: Overview

**Files:**
- Modify: `src/lib/views/timeline.ts`, `src/components/Overview.svelte`, `src/components/QuickChange.svelte`
- Test: `tests/views/timeline.test.ts`, `tests/ui/` (an Overview test)

**Interfaces:**
- Produces: `export const baseName = (path: string): string` in `src/lib/views/timeline.ts` (the last path segment; an empty string for an empty path).
- Consumes: `markFor`, `LayerMark`, `sourceLabel`, `relativeTime`, `href("timeline", path)`.

- [ ] **Step 1: Write failing tests.**
  - `timeline.test.ts` `"baseName returns the last segment"`: `baseName("/a/b/settings.json") === "settings.json"`, `baseName("settings.json") === "settings.json"`, `baseName("") === ""`.
  - Overview UI: `"a finding row ends with the mark and the short file name"`: the row's last children are a `[role=img]` and the text `settings.json`, and its `title` is the full path; `"a finding for an untracked file shows the name and no mark"`; `"recent changes render as cards linking to the timeline for the first file"`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement `baseName`.**
- [ ] **Step 4: `Overview.svelte`.**
  - Finding rows: dot, name, message, then `LayerMark` (when `markFor(app.items, r.file)` resolves) and `baseName(r.file)` in mono `xs` `text-3`, with `title` set to the shortened full path.
  - Recent changes: each entry is a card matching the Timeline entry (source `badge`, relative time, mark, `baseName` or "N files"), and an `<a>` to `href("timeline", firstFilePath)`; the muted list goes away.
  - Findings groups and recent cards enter with `fade` on `fast` (the file already uses `flip`); the "All clear" and "Checks didn't run" headings are unchanged.
- [ ] **Step 5: `QuickChange.svelte`.** The result block (`asked`, working, proposals, errors) enters with `slide` on `base`.
- [ ] **Step 6: Run** `npx vitest run` and `npm run check`. Expected: PASS.
- [ ] **Step 7: Commit** `feat(overview): layer marks, history cards and motion`.

---

### Task 6: Timeline

**Files:**
- Modify: `src/pages/Timeline.svelte`, `src/components/FileDiff.svelte`, `src/components/RestoreDialog.svelte`
- Test: `tests/ui/restore.test.ts` (extend), a Timeline UI test

**Interfaces:**
- Consumes: `markFor`, `LayerMark`, `slide`/`fade` with `dur`.

- [ ] **Step 1: Write failing tests.**
  - `"a one-file entry shows the file's layer mark in its summary"`; `"a file no longer tracked shows no mark and its diff still opens"`.
  - `restore.test.ts`: `"each change row in the restore panel shows its layer mark"`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: `Timeline.svelte`.** The entry body and the "Restore to here" row sit in a block with `transition:slide={{ duration: dur("base") }}`. For a one-file entry, the summary shows the file's mark before the name. Entries added by "Show more" enter with `fade` on `fast` (the entries already use `fade` for new items; keep it for appended ones too).
- [ ] **Step 4: `FileDiff.svelte`.** The diff body (`{#if shown}`) slides on `base`.
- [ ] **Step 5: `RestoreDialog.svelte`.** The panel slides open on `base` (replace the `fade`); each change row shows its mark from `markFor(app.items, s.change.path)` beside the file label.
- [ ] **Step 6: Run** `npx vitest run` and `npm run check`. Expected: PASS.
- [ ] **Step 7: Commit** `feat(timeline): layer marks and disclosure motion`.

---

### Task 7: Mock data, visual check, gates

**Files:**
- Modify: `tests/mock/main.ts`, `DESIGN.md` (only if a class changed during the build)

- [ ] **Step 1: Extend `tests/mock/main.ts`** with: a baseline entry, a tool-change entry and an outside-edit entry; an Ask turn with a `read_item` tool event, a failed tool event and a three-change proposal; findings in global, project and project-local files; a setting overridden at two layers.
- [ ] **Step 2: Look at it.** Run `npx vite`, open `/tests/mock/`, and check Overview, Timeline, Ask and Preferences in light, in dark (emulate the colour scheme) and at 900px width. Confirm every disclosure, tab change, filter and new turn animates, and is instant with reduced motion emulated. Fix what jumps or clips.
- [ ] **Step 3: Run all gates.** `npm run check`, `npx vitest run`, `npx vite build`. Show the output.
- [ ] **Step 4: Commit** `test(mock): cases for the four pages`.

---

### Task 8: Landing preview data and README screenshot

**Files:**
- Modify: `src/pages/Landing.svelte` (the `TREE` and `LAYERS` data, the inspector text and file path, `.who b`)
- Modify: `tests/ui/landing.svelte.test.ts`
- Regenerate: `docs/screenshot.png`

- [ ] **Step 1: Write the failing test** in `tests/ui/landing.svelte.test.ts`, `"the preview shows a realistic project"`: the mounted landing page's `.preview` text contains `acme-web`, `review-pr`, `postgres`, `~/code/acme-web/.claude/settings.local.json` and `Override the default model used by Claude Code.`, and does not contain `demo-shop`.
- [ ] **Step 2: Run** `npx vitest run tests/ui/landing.svelte.test.ts`. Expected: FAIL.
- [ ] **Step 3: Update `Landing.svelte`** with the data in the spec's "Landing preview and README screenshot" section (Global: Settings `model`, `permissions`, `env`, Hooks `PreToolUse` error; `acme-web`: Settings `model` selected project-local; MCP servers `github` warning project-shared, `postgres` project-shared, `claude.ai Gmail` claude-ai; Skills `review-pr` project-local, `deploy-preview` global, `frontend-design` plugin). Keep the layer values: Managed not set, `"haiku"` applies, `"opus"` and `"sonnet"` beaten. Add `font-weight: 600` to `.who b`.
- [ ] **Step 4: Run** the test, expected PASS, then `npm run check`.
- [ ] **Step 5: Regenerate `docs/screenshot.png`:** run `npx vite`, headless Chrome with `--remote-debugging-port`, driven from a scratchpad Node script over the built-in `WebSocket`: `Emulation.setDeviceMetricsOverride` 1000x900 at scale 2, `Emulation.setDefaultBackgroundColorOverride` alpha 0, `html, body` background transparent, wait 1s, `Page.captureScreenshot` clipped to the `.preview` rect plus 24px. Stop only the processes you started.
- [ ] **Step 6: Check the image:** `file docs/screenshot.png` reports `RGBA`; view it: corners transparent, shadow whole, text readable, "applies" no heavier than the Inspector's. The longer tree must not overflow the preview grid at the existing narrow-width breakpoints.
- [ ] **Step 7: Gates**, then commit `docs: realistic landing preview and README screenshot`.

---

## Self-review

- Spec coverage: shared parts (Task 1), Preferences (2, 3), Ask incl. tool line mark and `ProposalCard` (4), Overview incl. recent cards and quick change (5), Timeline incl. restore panel (6), mock data and verification (7), landing preview data, `.who b` weight and regenerated screenshot (8). All spec "builder's calls" appear: dialog slide (6), mark and name only pills (2, 3), managed shield (2), several-file entry no mark (6), recent link (5), tool-line `itemId` (4), tab panels stay mounted (3), no new tokens (1).
- Names: `Override`, `ToolEvent.itemId`, `baseName`, `.layer-pill`, `.tool-line`, `.prompt-card` are defined once and reused unchanged.
- Review Focus: untracked file (Tasks 5, 6), managed-only override (2), unsaved edits (3), removed file (6), missing item id (4).
