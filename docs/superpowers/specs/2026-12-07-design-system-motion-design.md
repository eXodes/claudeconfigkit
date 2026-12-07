# Design system, motion and native polish — design

Date: 2026-12-07 · Status: draft, awaiting approval

## Intent

The 2026-12-04 UI revamp gave ClaudeConfigKit tokens in `src/app.css`. The owner now wants a second pass:

- Better overall design and interactivity, with motion and transitions.
- Every native element restyled.
- A documented design system (`DESIGN.md`).
- Focus rings on inputs and buttons that are no longer cropped by scroll containers.
- A refreshed landing page preview, plus a screenshot of it in the README.

## Goals

- `DESIGN.md` at the repo root is the source of truth for tokens; a test fails when `src/app.css` disagrees.
- No native control keeps its platform default look.
- Subtle, purposeful motion that respects `prefers-reduced-motion`.
- No focus ring is clipped on any page.
- The landing preview matches the app, and the README shows it.

## Non-goals

- New pages, checks or write actions.
- Preferences beyond the diff wrapping option.
- Changes to `write.ts`, `actions.ts`, `history/`, `claude/redact.ts`, `claude/tools.ts`, `platform/host.ts` or the `index.html` manifest.
- A new look. The "Warm Claude" palette and system font stay.
- Expressive motion: no springs, staggers, hover lifts or Map layout animation.
- A demo mode for the app.
- Dark mode for the landing page. It stays light-only (builder's call), so new global styles must not turn dark there.
- Making `RestoreDialog` a modal `<dialog>`. It confirms writes; its behaviour does not change.

## Constraints / anti-goals

- No new npm dependency.
- No remote script, style, font or image. `tests/build.test.ts` must still pass.
- No `{@html}` with config values or Claude output.
- No wrapper component around a native element just to style it.
- Text contrast stays WCAG AA in light and dark.
- Unsupported CSS features degrade to an instant change, never to a broken control.

## Approaches

Keeping `DESIGN.md` and the CSS in step:

| Approach | Trade-off | Outcome |
|---|---|---|
| Mirror plus drift test | No dependency or generator; hand sync, caught by CI | **Picked by owner** |
| Generate `:root` from `DESIGN.md` | Drift impossible, but needs a hand-written YAML parser and a generated region in a hand-edited file | Rejected |
| Docs only | Least code; will drift | Rejected |

Motion (builder's call): Svelte `svelte/transition` and `svelte/animate`, CSS transitions, and the View Transitions API for page changes. Rejected: a motion library (new dependency), JS springs (more code than the effect is worth).

## Design

### DESIGN.md

Google Labs DESIGN.md format ([spec](https://github.com/google-labs-code/design.md/blob/main/docs/spec.md)), `version: alpha`.

Front matter:

- `colors`: `grey` and `accent` ramps, plus `light` and `dark` semantic groups. Semantic values are literals or `{colors.…}` references.
- `typography`: `xs sm md lg xl mono`.
- `rounded`: `sm md lg full`.
- `spacing`: `s1`–`s8`.
- `motion`: `fast` (120ms), `base` (180ms), `slow` (260ms), each with its easing.
- `components`: `button-primary`, `button`, `input`, `checkbox`, `badge`, `callout`, `tab`, `dialog`.

Body sections, in this order: Overview, Colors, Typography, Layout, Elevation & Depth, Shapes, Motion, Voice & Content Strategy, Components, Do's and Don'ts. The body also states how a token path maps to its CSS custom property.

### Drift test

`tests/design.test.ts` reads only the front matter with a small line walker (no YAML dependency), resolves references, and asserts every colour, size, radius, spacing, duration and easing token appears with the same value in `src/app.css`. Dark tokens are checked against the `prefers-color-scheme: dark` block. `components` entries are not mirrored; the test only checks their references resolve.

The check runs both ways (builder's call): a custom property in a `:root` block with no token also fails, except a short exempt list in the test for values derived in CSS (`--primary-hover`, `--err-bg`, `--warn-bg`, `--ok-bg`, `--ring`, `--ring-inset`) and aliases that only point at another property.

### New tokens in `src/app.css`

- Shadows, two-part: `--shadow-sm` (buttons, cards), `--shadow-md` (popovers), `--shadow-lg` (dialogs). `--shadow-1` is replaced.
- `--inset` for inputs.
- `--dur-fast --dur-base --dur-slow --ease-out --ease-emph`.
- `--ring` and `--ring-inset` (focus glow).
- `--r-lg` (12px), `--r-full`.
- One reduced-motion block sets the durations to 0 and disables view transitions.

### Native elements (global CSS only)

| Element | Treatment |
|---|---|
| `button` | Raised (`--shadow-sm`), pressed state, transitions; `primary` and `danger` kept |
| text `input`, `textarea`, `select` | Inset cue; accent border on focus |
| `select` | `appearance: none`, inline SVG chevron |
| checkbox, radio | `appearance: none`, 16px, animated mark |
| `details` / `summary` | Rotating chevron, animated open where `::details-content` is supported |
| `dialog`, `::backdrop` | Fade and scale via `@starting-style`, large shadow and radius |
| `table` | Quiet header, hover rows, no vertical borders |
| scrollbars | Thin, themed |
| `::selection`, `hr`, `kbd`, `a` | Themed |

A switch style (`input[role=switch]`) is added only if a view already has an on/off toggle that should read as one.

### Focus rings

Every focusable element shows one ring: a 1px solid accent edge plus a 3px soft glow (`--ring`), from one global `:focus-visible` rule. Glow alone is under 3:1, so the solid edge stays.

- Cause of cropping: `overflow` containers clip anything drawn outside a flush control. Rows, tabs and other flush controls draw the glow inside (`--ring: var(--ring-inset)`).
- Scroll containers keep at least 4px padding where they hold controls.
- Invalid fields use the same ring in red.
- The solid outline survives forced-colors mode, where shadows are dropped.
- SVG map nodes cannot take a box shadow and draw the glow as a drop shadow.

Rejected: per-component focus classes (repetitive, new controls would miss it); glow only (contrast).

### Motion map

| Where | Motion |
|---|---|
| Page change | `startViewTransition` around route updates (feature-checked): short cross-fade and 4px rise |
| Home pane (Overview, Inspector, Editor) | Fade and fly 4px on item change |
| Tree | `details` open transition; row hover and select fade |
| QuickOpen results, Overview findings, Timeline entries | `animate:flip`, fade in |
| QuickOpen dialog | Fade and scale |
| Restore panel | Fade in; stays an inline panel (builder's call) |
| Callouts, status messages | Slide in |
| Ask proposal cards | Fly 8px in |
| Map | Existing opacity fade plus stroke/fill transition |
| Sidebar badge | Small pop when the count changes |

Svelte transition durations come from one helper, `src/lib/motion.ts`, which returns 0 under reduced motion.

### Loading screen

The app icon, a themed native `<progress>` bar and the name of the current boot step ("3 of 5"). Steps follow the real boot: checking access, opening history, finding config files, recording changes, reading and checking config. The bar fill glides between steps and shimmers during a long one; both stop under reduced motion.

Rejected: a looping bar (cannot tell where it is or whether it is stuck); a skeleton of Home (more markup to keep in step).

### Ask Claude answers

- Proposal cards sit where Claude proposed them, and stay there while the rest of the answer streams in below. Several proposals stay one group at the first one. Rejected: holding cards until the answer ends (the owner wants them usable at once).
- Diff lines do not wrap: they scroll sideways, and the red and green highlight covers each whole line.
- "Wrap long lines in diffs" (Preferences, App; off by default) wraps them instead, indented past the +/- mark. It applies to every diff.

### Finding the selected item

Selecting an item from outside the tree (a Home issue, Quick open) opens the collapsed sections holding it and, if it is out of view, scrolls it to the middle. Focus does not move. A row already in view does not scroll, and background refreshes never reopen or scroll anything.

### Polish

- Separate surfaces with background and spacing before borders.
- Elevation only for things that float (popovers, dialogs) or are pressable.
- Empty states get an icon and a heading, plus at most one action (builder's call):
  - Overview all clear: no action, `QuickChange` already follows.
  - Empty Timeline: link to Home. The filtered "no changes to this file" case links to the full Timeline.
  - Empty Ask: no action, the composer is the action. Nothing here calls Claude.
  - "Checks didn't run" is an error, not an empty state.

### Landing preview and screenshot

- The `.preview` mock in `src/pages/Landing.svelte` is rebuilt to match the new Home view. It stays markup and CSS, with no image in the build.
- It is captured in a browser from `vite dev` to `docs/screenshot.png` and linked under the README intro.

## Verification

- `npm run check`, `npx vitest run`, `npx vite build` all clean.
- The drift test fails when one token is changed, then passes when reverted.
- Router test: route changes still apply without `startViewTransition`.
- Browser: tab through the landing page, confirm it stays light under OS dark mode, and check reduced motion. The installed-app pages cannot run in a plain browser; the owner checks them through the preview artifact.

## Left to the builder

Exact shadow and easing values, chevron artwork, per-component spacing tweaks, and which borders to drop.
