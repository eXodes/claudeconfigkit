# Design System and Motion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A documented, test-guarded design system with restyled native elements, subtle motion, unclipped focus rings, and a refreshed landing preview with a README screenshot.

**Architecture:** `DESIGN.md` front matter is the token source; `src/app.css` mirrors it and `tests/design.test.ts` fails on drift. All native element styling is global CSS. Motion is CSS, Svelte built-ins, and the View Transitions API.

**Tech Stack:** Svelte 5, TypeScript, plain CSS, Vitest. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-07-design-system-motion-design.md`

## Global Constraints

- No new npm dependency. No remote script, style, font or image.
- No `{@html}` with config values or Claude output. No wrapper component around a native element.
- Do not touch `write.ts`, `actions.ts`, `history/`, `claude/redact.ts`, `claude/tools.ts`, `platform/host.ts`, `index.html`.
- Palette and system font unchanged. Text contrast stays WCAG AA in light and dark. Landing stays light-only.
- Unsupported CSS degrades to an instant change.
- No plan or spec references in code, tests or comments.
- Gates before each commit: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- Commits are Conventional Commits ending `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Several page switches while a view transition is pending: the app ends on the last hash (Task 3).
2. The build minifier rewrites `120ms` as `.12s`: `dur()` still returns 120 (Task 3).
3. OS dark mode on the landing page: it stays light, new global styles included (Task 1).
4. Reduced motion: every duration is 0 and no view transition starts (Task 3).
5. Focus ring on a control inside an open `<details>` is not clipped (Task 2).

---

### Task 1: Tokens, DESIGN.md and the drift test

**Files:** Create `DESIGN.md`, `tests/design.test.ts`. Modify `src/app.css`, `src/pages/Landing.svelte` (root class), every user of `--shadow-1`.

**Interfaces — Produces:** `--shadow-sm|md|lg`, `--inset`, `--ring`, `--r-lg`, `--r-full`, `--dur-fast|base|slow`, `--ease-out`, `--ease-emph`; class `landing` on Landing's `<main>`.

New values:

```css
--r-lg: 12px;
--r-full: 999px;
--shadow-sm: 0 1px 2px rgb(0 0 0 / 0.06), 0 1px 1px rgb(0 0 0 / 0.04);
--shadow-md: 0 1px 3px rgb(0 0 0 / 0.08), 0 6px 16px rgb(0 0 0 / 0.1);
--shadow-lg: 0 4px 8px rgb(0 0 0 / 0.1), 0 20px 40px rgb(0 0 0 / 0.18);
--inset: inset 0 1px 2px rgb(0 0 0 / 0.05);
--ring: 0 0 0 3px color-mix(in srgb, var(--accent) 35%, transparent);
--dur-fast: 120ms;
--dur-base: 180ms;
--dur-slow: 260ms;
--ease-out: cubic-bezier(0.2, 0, 0, 1);
--ease-emph: cubic-bezier(0.3, 0, 0.1, 1);
```

Token path to property:

| Front matter | CSS |
|---|---|
| `colors.grey.N`, `colors.accent.N` | `--grey-N`, `--accent-N` |
| `colors.light.X` / `colors.dark.X` | `--X` in `:root` / in the dark block |
| `typography.xs…xl.fontSize`, `typography.mono.fontFamily` | `--t-*`, `--mono` |
| `rounded.X`, `spacing.sN` | `--r-X`, `--sN` |
| `motion.X.duration` | `--dur-X` |
| `motion.base.timingFunction`, `motion.slow.timingFunction` | `--ease-out`, `--ease-emph` (`fast` repeats `base`) |

A reference value becomes `var(--…)` using the same table (`{colors.grey.50}` is `var(--grey-50)`, `{colors.dark.text}` is `var(--text)`). Literals such as `--hover` are copied verbatim.

- [ ] **Step 1: Write the failing test** `tests/design.test.ts`:
  - `front matter tokens match app.css`: line-walk the front matter (indent stack, strip quotes), map with the table, `expect(css.light).toEqual(expect.objectContaining(tokens.light))`, same for dark.
  - `app.css has no token DESIGN.md lacks`: every property in either block is in the tokens or in `EXEMPT = ["--primary-hover","--err-bg","--warn-bg","--ok-bg","--ring","--inset","--shadow-sm","--shadow-md","--shadow-lg"]`.
  - `component references resolve`: every `{a.b.c}` under `components` is a defined token path.
  - `the landing page is excluded from dark mode`: `appCss` contains `:root:not(:has(.landing))`.
  - Light block = first `:root {…}`; dark block = the `:root:not(:has(.landing)) {…}` inside `prefers-color-scheme: dark`. Normalise whitespace in values.
- [ ] **Step 2:** `npx vitest run tests/design.test.ts` — FAIL, `DESIGN.md` missing.
- [ ] **Step 3:** Add the tokens to `src/app.css`; change the dark selector to `:root:not(:has(.landing))`; add `class="landing"` to Landing's `<main>`; replace `--shadow-1` (`rtk grep "shadow-1" src`): dialogs `--shadow-lg`, QuickOpen `--shadow-lg`, Restore panel `--shadow-md`, cards `--shadow-sm`; delete `--shadow-1`.
- [ ] **Step 4:** Write `DESIGN.md`: front matter (`version: alpha`, `name: ClaudeConfigKit`, `colors`, `typography`, `rounded`, `spacing`, `motion`, `components`: `button-primary button input checkbox badge callout tab dialog`), then `##` sections in order: Overview, Colors, Typography, Layout, Elevation & Depth (document shadow, inset and ring values here), Shapes, Motion, Voice & Content Strategy, Components, Do's and Don'ts. Include the mapping table in Overview.
- [ ] **Step 5:** `npx vitest run tests/design.test.ts` — PASS. Change `--s4` to `17px`, confirm FAIL, revert.
- [ ] **Step 6:** Gates, then commit `feat(design): add DESIGN.md and guard tokens against drift`.

### Task 2: Native elements and focus rings

**Files:** Modify `src/app.css`, `tests/design.test.ts`, `src/components/{Tree,QuickOpen,Onboarding,DiffView,Markdown}.svelte`, `src/pages/{Timeline,Effective,Home}.svelte`.

**Interfaces — Consumes:** Task 1 tokens.

- [ ] **Step 1: Failing tests** in `tests/design.test.ts`: `appCss` matches `/appearance:\s*none/`, contains `select`, `input[type="checkbox"]`, `::details-content`, `overflow-clip-margin: 4px`, `::backdrop`, `scrollbar-color`, `::selection`.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3: Global rules in `src/app.css`:**
  - `:where(button)`: `box-shadow: var(--shadow-sm)`, transition background, border-color, box-shadow, transform with `--dur-fast`; `:active:not(:disabled)` is `translateY(1px)` plus `--inset`. `.link-btn` and `.tabs [role="tab"]` set `box-shadow: none`.
  - Text inputs, textarea, select: `box-shadow: var(--inset)`; on `:focus-visible` use `outline: 2px solid transparent`, `border-color: var(--accent)`, `box-shadow: var(--inset), var(--ring)`.
  - `select`: `appearance: none`, right padding, background chevron as an inline SVG data URI stroked `#969084`.
  - checkbox and radio: `appearance: none`, 16px, 1px border, accent fill when checked, `::before` mark scaled from 0 with `--dur-fast`; radio round; `:indeterminate` shows a bar.
  - `summary`: no marker, `::before` chevron rotating on `[open]`. `details::details-content`: `block-size: 0; overflow: clip; overflow-clip-margin: 4px;` transition `block-size` and `content-visibility allow-discrete`; `[open]` is `block-size: auto`; `:root { interpolate-size: allow-keywords }`.
  - `dialog`: `--r-lg`, `--shadow-lg`; opacity and `scale(0.97)` transition with `@starting-style`, `display`/`overlay allow-discrete`; `::backdrop` fades.
  - `table`: collapsed, header `--text-2` 600 with a bottom line, row hover `--hover`, no vertical borders.
  - `:root { scrollbar-width: thin; scrollbar-color }` using `--line` and transparent; `::selection` `--sel`; `hr` 1px `--line`; `kbd` mono, 1px border, `--r-sm`; `a` color `--link`.
  - `summary:focus-visible, [role="tab"]:focus-visible { outline-offset: -2px }`.
  - `.page` top padding `var(--s1)`.
- [ ] **Step 4: Component cleanup:** remove Tree's own summary markers and `kbd` rule; `.toggle` and Timeline `.summary` get `box-shadow: none`; `outline-offset: -2px` on Tree rows and Timeline `.summary`; Home `.pane` gets `padding: var(--s1) 0` only where the child has none; Onboarding's scrolling list gets `padding: var(--s1)`; QuickOpen input gets `box-shadow: none` and keeps its inset outline (restore a visible outline over the global transparent one); delete table rules in Effective and Markdown that now repeat the global ones; delete QuickOpen's `dialog` border/radius/shadow duplicates.
- [ ] **Step 5:** Run tests — PASS. Gates, commit `feat(design): restyle native elements and stop clipping focus rings`.

### Task 3: Motion helper and page transitions

**Files:** Create `src/lib/motion.ts`, `tests/ui/motion.test.ts`. Modify `src/lib/router.svelte.ts`, `src/app.css`, `src/App.svelte`.

**Interfaces — Produces:** `export function dur(name: "fast" | "base" | "slow"): number` (milliseconds from `--dur-<name>`; 0 when unset or without a DOM).

- [ ] **Step 1: Failing tests** `tests/ui/motion.test.ts` (`// @vitest-environment happy-dom`):
  - `dur reads milliseconds and seconds`: set `--dur-fast` on `documentElement` to `120ms`, expect 120; to `.12s`, expect 120; unset, expect 0.
  - `a page change runs in a view transition and ends on the last hash`: stub `document.startViewTransition` to queue callbacks; set hash `#/map`, then `#/map/x`, dispatch `hashchange` each; run the queue; expect `route` to be `{page:"map", param:"x"}`.
  - `route changes apply without view transition support`: no stub, `route.page` follows the hash.
  - `reduced motion skips the transition`: stub `matchMedia` to match, expect the stub not called.
  - `reduced motion zeroes every duration`: read `src/app.css`, the reduce block sets all three `--dur-*` to `0ms`.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Write `dur`. In `router.svelte.ts`, the `hashchange` handler calls `apply()` (which parses `location.hash` at call time) inside `document.startViewTransition(() => { apply(); flushSync(); })` only when the page differs, the API exists and reduced motion does not match; otherwise calls `apply()`. `go` is unchanged.
- [ ] **Step 4:** CSS: `.view { view-transition-name: view }` in `App.svelte`; in `app.css` `:root { view-transition-name: none }`, `::view-transition-old(view)` fades out and `::view-transition-new(view)` fades in with a 4px rise over `--dur-fast`; the `prefers-reduced-motion: reduce` block sets durations to `0ms` on `:root`. The block sits after the dark block so the drift test ignores it.
- [ ] **Step 5:** Run tests — PASS. Gates, commit `feat(motion): transition page changes`.

### Task 4: Component motion

**Files:** Modify `src/pages/{Home,Timeline,Ask,Map}.svelte`, `src/components/{Overview,QuickOpen,ProposalCard,RestoreDialog,Sidebar,Tree,ClaudeSettings,AppPrefs,Inspector}.svelte`.

**Interfaces — Consumes:** `dur()`.

Markup and CSS only; no unit test beyond the existing suite. Use `in:` only (no `out:`).

- [ ] **Step 1:**
  - Home pane: wrap each branch's component in a keyed element with `in:fly={{ y: 4, duration: dur("base") }}`.
  - QuickOpen results, Overview finding rows, Timeline entries: `animate:flip={{ duration: dur("base") }}` and `in:fade={{ duration: dur("fast") }}` (`animate:` needs the element as the only child of a keyed `each`).
  - Status and error callouts that appear after an action (ClaudeSettings, AppPrefs, Inspector, RestoreDialog failure): `transition:slide` as `in:slide={{ duration: dur("base") }}`.
  - ProposalCard `article`: `in:fly={{ y: 8, duration: dur("slow") }}`. Restore panel: `in:fade`.
  - Map: add `fill`, `stroke` to the node `rect` transition using `--dur-fast`; replace `0.15s` with `var(--dur-base)`.
  - Sidebar badge: `{#key}` on the count, CSS pop (`scale 0.8` to 1, `--dur-base --ease-emph`).
  - Tree and Sidebar rows: `transition: background var(--dur-fast)`. Timeline and FileDiff chevrons use `var(--dur-fast)`.
- [ ] **Step 2:** Gates, commit `feat(motion): animate panes, lists and status messages`.

### Task 5: Polish and empty states

**Files:** Modify `src/pages/{Timeline,Ask,Home}.svelte`, `src/components/{Overview,Sidebar,Inspector,DiffView}.svelte`, `src/app.css`.

**Interfaces — Produces:** global class `.empty-state` (centred column, `--s7` padding, icon in `--text-3`, `h2` at `--t-lg`).

Markup and CSS only.

- [ ] **Step 1:** Empty states:
  - Timeline, no history: icon, "No history yet", link "Browse config" to `href("home")`.
  - Timeline filtered: icon, "No recorded changes to this file", link "Show all" to `href("timeline")`.
  - Ask, no turns: icon, "Ask Claude", the existing sentence. No action.
  - Overview all clear: keep headline and sentence; no action.
- [ ] **Step 2:** Fewer borders: drop the sidebar's right border (surface colour separates it), the DiffView border (use `--side`-tinted background), QuickOpen's input line stays. Overview rows and Inspector sections get hover and spacing instead of lines.
- [ ] **Step 3:** Gates, commit `feat(design): add empty states and quieten borders`.

### Task 6: Landing preview and README screenshot

**Files:** Modify `src/pages/Landing.svelte`, `README.md`, `tests/design.test.ts`. Create `docs/screenshot.png`.

- [ ] **Step 1: Failing test:** `the README shows the screenshot`: README contains `](docs/screenshot.png)` and the file exists.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Rebuild `.preview` to match Home: sidebar with icons, active item and error badge; tree with "Quick open ⌘K", section labels, group rows with chevrons and counts; overview with "1 error · 2 warnings", rows with dots, recent changes. Reuse `.badge` and `.dot`; delete the duplicated dot styles. Buttons use tokens (`--shadow-sm`, `--dur-fast`). Preview fades in over `--dur-slow`.
- [ ] **Step 4:** With `npx vite dev` running:
  `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --force-device-scale-factor=2 --window-size=1000,900 --virtual-time-budget=3000 --screenshot=docs/screenshot.png http://localhost:5173/`
  then crop to the preview with `sips -c <height> <width> --cropOffset <y> <x> docs/screenshot.png`. Read the PNG and confirm it shows the whole preview and nothing clipped.
- [ ] **Step 5:** Add `![ClaudeConfigKit home view](docs/screenshot.png)` under the README intro line. Tests PASS, gates, commit `docs: refresh landing preview and add README screenshot`.

### Task 7: Verify in a browser

**Files:** none committed.

- [ ] **Step 1:** Make a throwaway, untracked harness that mounts the app on `tests/support/fake-desktop.ts` (dev server only), so installed-app pages can be seen. Delete it afterwards; `git status` must be clean.
- [ ] **Step 2:** On every page: tab through controls (no clipped ring, including inside an open `<details>`), check light, dark and reduced motion, open QuickOpen, a Restore panel and an empty state. Fix what fails, in the task's commit style.
- [ ] **Step 3:** Landing under OS dark mode stays light.
- [ ] **Step 4:** Final gates, show output.

### Task 8: One focus ring everywhere

**Files:** `src/app.css`, `tests/design.test.ts`, `DESIGN.md`, `src/components/{QuickOpen,Tree,RestoreDialog}.svelte`, `src/pages/{Timeline,Home,Map,Landing}.svelte`.

**Interfaces — Produces:** `--ring-inset` (the glow drawn inside; exempt from the drift test).

- [ ] **Step 1: Failing test:** the global `:focus-visible` rule has `outline: 1px solid var(--accent); outline-offset: 0; box-shadow: var(--ring) !important`; no `.svelte` file sets a `2px`/`-2px` outline offset, or (except the SVG map) `outline: none` or an accent outline.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Global rule as above (`!important` beats flat buttons' `box-shadow: none`). Flush controls set `--ring: var(--ring-inset); outline-offset: -1px`. Invalid fields set a red `--ring` and `outline-color`. Remove component overrides; map node uses `drop-shadow`. Update `DESIGN.md`.
- [ ] **Step 4:** Gates, browser tab sweep with fake data, commit `fix(design): use one focus ring everywhere`.

### Task 9: Loading progress

**Files:** `src/lib/state.svelte.ts`, `src/App.svelte`, `src/app.css`, `DESIGN.md`, `tests/ui/state.test.ts`, `tests/design.test.ts`.

**Interfaces — Produces:** `export const BOOT_STEPS: readonly string[]` (5 labels); `App.bootStep` (index of the current step, back to 0 on every boot).

- [ ] **Step 1: Failing tests:** step is 0 when access is checked and `BOOT_STEPS.length - 1` after boot; a retry that stops at no-access reads 0; `progress` has a themed global rule.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Set `bootStep` in `boot1`; loading screen in `App.svelte`; `progress` styles with token-based durations.
- [ ] **Step 4:** Gates, browser check, commit `feat(design): show loading progress`.

### Task 10: Proposal placement and wrapped diffs

**Files:** `src/lib/views/segments.ts`, `src/pages/Ask.svelte`, `src/components/DiffView.svelte`, `tests/views/segments.test.ts`, `tests/design.test.ts`.

**Interfaces — Produces:** `proposalAnchor(segs: Segment[]): number` (index of the first successful `propose_change` chip, or -1).

- [ ] **Step 1: Failing tests:** the anchor does not move as text grows, skips a refused call, is -1 without one; the diff wraps.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Render the proposals after the anchor chip (at the end if none); wrap diff lines with a hanging indent.
- [ ] **Step 4:** Gates, browser check with a fake streaming sample, commit `fix(ask): keep proposals where they were made and wrap diff lines`.

### Task 11: Diff wrapping as a preference

**Files:** `src/lib/prefs.ts`, `src/components/{DiffView,AppPrefs,ProposalCard,ProposalGroup,QuickChange}.svelte`, `tests/prefs.test.ts`, `tests/design.test.ts`.

**Interfaces — Produces:** `Prefs.wrapDiff: boolean`, default `false`.

- [ ] **Step 1: Failing tests:** default and invalid values read `false`; `true` round-trips; `DiffView` scrolls by default with a full-width highlight and wraps under `.wrap`; grids holding a diff cannot be widened by it.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Add the preference and checkbox; style both modes.
- [ ] **Step 4:** Gates, browser check, commit `feat(prefs): make diff line wrapping optional`.

### Task 12: Reveal the selected item in the tree

**Files:** `src/components/Tree.svelte`, `tests/ui/tree.svelte.test.ts`.

- [ ] **Step 1: Failing test:** with everything collapsed, setting `selected` opens the sections around it; a later items refresh does not reopen a section closed by hand.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** An effect that depends on `selected` only: open ancestor `details`, wait for their open animation, scroll to the middle if outside the visible list.
- [ ] **Step 4:** Gates, browser check, commit `feat(home): reveal the selected item in the tree`.
