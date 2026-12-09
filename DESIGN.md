---
version: alpha
name: ClaudeConfigKit
description: Warm, quiet desktop UI for reading and editing Claude config files.
colors:
  grey:
    "50": "#faf9f5"
    "100": "#f2f0e9"
    "200": "#e3dfd3"
    "300": "#cfc9b8"
    "400": "#a39e93"
    "500": "#969084"
    "550": "#716c61"
    "600": "#57534a"
    "700": "#3b3934"
    "800": "#2a2926"
    "900": "#1f1e1c"
  accent:
    "100": "#f4e3db"
    "200": "#ebc5b4"
    "400": "#d9774f"
    "500": "#c96442"
    "600": "#a84f32"
    "700": "#4a3328"
  light:
    bg: "{colors.grey.50}"
    panel: "#fff"
    side: "{colors.grey.100}"
    line: "{colors.grey.200}"
    hover: rgb(0 0 0 / 0.05)
    sel: "{colors.accent.100}"
    sel-text: "{colors.accent.700}"
    link: "{colors.accent.600}"
    text: "{colors.grey.900}"
    text-2: "{colors.grey.600}"
    text-3: "{colors.grey.550}"
    accent: "{colors.accent.500}"
    primary: "{colors.accent.600}"
    on-primary: "#fff"
    err: "#b3261e"
    warn: "#93600a"
    ok: "#2a6e37"
    add: "#e3f2e6"
    del: "#fbe6e3"
    layer-managed: "#8a3b6e"
    layer-desktop: "#2a625d"
    layer-global: "#5a4fa0"
    layer-project: "#285a86"
    layer-local: "#96472a"
    layer-plugin: "#5c5e25"
    layer-claude-ai: "#7d4a56"
  dark:
    bg: "{colors.grey.900}"
    panel: "{colors.grey.800}"
    side: "{colors.grey.800}"
    line: "{colors.grey.700}"
    hover: rgb(255 255 255 / 0.06)
    sel: "{colors.accent.700}"
    sel-text: "{colors.dark.text}"
    link: "{colors.accent.400}"
    text: "{colors.grey.100}"
    text-2: "{colors.grey.300}"
    text-3: "{colors.grey.500}"
    accent: "{colors.accent.400}"
    primary: "{colors.accent.400}"
    on-primary: "{colors.grey.900}"
    err: "#f28b82"
    warn: "#e2b55c"
    ok: "#7cc68a"
    add: "#1f3a26"
    del: "#46231f"
    layer-managed: "#e2a0ca"
    layer-desktop: "#86c6be"
    layer-global: "#b0a7ea"
    layer-project: "#96c3e6"
    layer-local: "#e6a888"
    layer-plugin: "#c4c783"
    layer-claude-ai: "#d6aab4"
typography:
  xs:
    fontFamily: system-ui
    fontSize: 11px
  sm:
    fontFamily: system-ui
    fontSize: 12px
  md:
    fontFamily: system-ui
    fontSize: 13px
    lineHeight: 1.45
  lg:
    fontFamily: system-ui
    fontSize: 15px
  xl:
    fontFamily: system-ui
    fontSize: 20px
    fontWeight: 600
  mono:
    fontFamily: ui-monospace, SFMono-Regular, Menlo, monospace
rounded:
  sm: 6px
  md: 8px
  lg: 12px
  full: 999px
spacing:
  s1: 4px
  s2: 8px
  s3: 12px
  s4: 16px
  s5: 24px
  s6: 32px
  s7: 48px
  s8: 64px
  layout:
    side-w: 200px
    bar-h: 36px
    row-h: 28px
    inspector-min: 260px
motion:
  fast:
    duration: 120ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  base:
    duration: 180ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  slow:
    duration: 260ms
    timingFunction: cubic-bezier(0.3, 0, 0.1, 1)
components:
  button-primary:
    backgroundColor: "{colors.light.primary}"
    textColor: "{colors.light.on-primary}"
    rounded: "{rounded.sm}"
    padding: 4px 12px
  button:
    backgroundColor: "{colors.light.panel}"
    textColor: "{colors.light.text}"
    rounded: "{rounded.sm}"
    padding: 4px 12px
  input:
    backgroundColor: "{colors.light.panel}"
    textColor: "{colors.light.text}"
    typography: "{typography.md}"
    rounded: "{rounded.sm}"
  checkbox:
    backgroundColor: "{colors.light.primary}"
    textColor: "{colors.light.on-primary}"
    size: 16px
  badge:
    backgroundColor: "{colors.light.hover}"
    textColor: "{colors.light.text-2}"
    typography: "{typography.xs}"
    rounded: "{rounded.full}"
  callout:
    backgroundColor: "{colors.light.panel}"
    rounded: "{rounded.sm}"
    padding: 8px 12px
  tab:
    textColor: "{colors.light.text-2}"
    padding: 8px 4px
  dialog:
    backgroundColor: "{colors.light.panel}"
    textColor: "{colors.light.text}"
    rounded: "{rounded.lg}"
---

# ClaudeConfigKit design system

## Overview

A desktop tool for reading and editing config files. It should feel calm, warm and native: dense enough to scan, quiet enough that errors stand out.

The front matter above is the source of truth for tokens. `src/app.css` mirrors it as custom properties, and `tests/design.test.ts` fails when the two disagree. Change both together.

| Token path | CSS custom property |
|---|---|
| `colors.grey.N`, `colors.accent.N` | `--grey-N`, `--accent-N` |
| `colors.light.X` / `colors.dark.X` | `--X` in `:root` / in the dark block |
| `typography.xs` to `typography.xl`, `fontSize` | `--t-xs` to `--t-xl` |
| `typography.mono.fontFamily` | `--mono` |
| `rounded.X`, `spacing.sN` | `--r-X`, `--sN` |
| `spacing.layout.X` | `--X` |
| `motion.X.duration` | `--dur-X` |
| `motion.base.timingFunction`, `motion.slow.timingFunction` | `--ease-out`, `--ease-emph` (`fast` repeats `base`) |

## Colors

Warm greys carry the surfaces. One terracotta accent marks selection, focus and the primary action.

- **Use the semantic names** (`--bg`, `--panel`, `--text`, ...) in components, not the ramps. The ramps are for places that must not follow the colour scheme, such as the light-only landing page.
- **Dark mode** follows `prefers-color-scheme` and never applies to the landing page.
- **Contrast** is WCAG AA for text in both schemes. `text-3` is the faintest text allowed on `bg`, `panel` and `side`.
- **`accent` is not a text background.** White on it is below 4.5:1, so filled buttons use `primary` with `on-primary`.
- **A disabled primary button** drops to a neutral surface (`hover`) with `text-3`, never faded terracotta.
- **Idle sidebar links** use `text-2` with `text-3` icons; the active link keeps its `sel` tint.
- **Status** uses `err`, `warn` and `ok`, with tints mixed from them in CSS (`--err-bg`, `--warn-bg`, `--ok-bg`).
- **Diffs** use `add` and `del` as line backgrounds.

## Typography

The system font, so the app reads as native. `md` is body text, `xl` is the page title, `xs` is for badges and eyebrow labels. Paths, keys and code use `--mono`. Weight 600 is the only bold (`.badge` uses 500).

## Layout

Spacing steps run from `s1` (4px) to `s8` (64px). Use a step, not a literal. Separate surfaces with background and spacing before reaching for a border.

## Elevation & Depth

Elevation is for cards, buttons and things that float.

| Property | Value | Use |
|---|---|---|
| `--shadow-sm` | `0 1px 2px rgb(0 0 0 / 0.06), 0 1px 1px rgb(0 0 0 / 0.04)` | Buttons, cards |
| `--shadow-md` | `0 1px 3px rgb(0 0 0 / 0.08), 0 6px 16px rgb(0 0 0 / 0.1)` | Popovers, floating panels |
| `--shadow-lg` | `0 4px 8px rgb(0 0 0 / 0.1), 0 20px 40px rgb(0 0 0 / 0.18)` | Dialogs |
| `--inset` | `inset 0 1px 2px rgb(0 0 0 / 0.05)` | Text fields |
| `--ring` | `0 0 0 3px color-mix(in srgb, var(--accent) 35%, transparent)` | Focus glow, with a 1px solid accent edge, on every focusable element |
| `--ring-inset` | `inset 0 0 0 3px color-mix(in srgb, var(--accent) 35%, transparent)` | The same glow drawn inside flush rows |

## Shapes

`sm` for controls, `md` for cards, `lg` for dialogs, `full` for badges and pills.

## Motion

Motion explains a change; it never decorates. No springs, staggers or hover lifts.

| Step | Duration | Easing | Use |
|---|---|---|---|
| `fast` | 120ms | `--ease-out` | Hover, press, selection, page changes |
| `base` | 180ms | `--ease-out` | Content entering, disclosure |
| `slow` | 260ms | `--ease-emph` | Dialogs |

Respect `prefers-reduced-motion`: changes become instant. It sets every step to 0ms and skips view transitions, so time all motion with a step, never a literal. A browser without a CSS feature gets the instant change too, never a broken control.

## Voice & Content Strategy

- Plain, short and specific. Name the file, key or server in question.
- Sentence case for headings and buttons.
- Buttons say what they do: "Install", "Discard", "Close".
- Errors say what failed and why.
- An empty state has an icon, a heading and at most one action.

## Components

Style native elements globally. Do not wrap one in a component to style it.

- **Button:** panel surface with a line border. `primary` for the one main action, `danger` (error text) for destructive ones.
- **Progress:** native `<progress>`, pill track, accent fill that glides between values and shimmers while waiting.
- **Input, textarea, select:** panel surface, inset cue, accent border on focus, error border when `aria-invalid`.
- **Combobox:** `Combobox.svelte`, for free text with suggestions. It is the one custom form control, since `<datalist>` filters by the current text and cannot be styled. Looks like a select (same chevron); the list floats under the field on `panel` with a line border, `sm` radius and `--shadow-md`, and the highlighted option uses `sel` with `sel-text`. Use a native `<select>` when only listed values are valid.
- **Checkbox and radio:** 16px, filled with `primary` when checked.
- **Badge:** small pill, tinted for `err` and `warn`.
- **Callout:** left rule in the status colour on its tint.
- **Tab:** text only, accent underline when selected.
- **Dialog:** panel surface, `lg` radius, `--shadow-lg`.
- **Empty state:** `.empty-state`, a centred column with `s7` padding, a 32px icon in `text-3`, an `h2` at `lg`, then an optional sentence or one link. Loading and error messages are not empty states.
- **Diff:** no border; `side` mixed with 4% `text`, so it stands out on `bg` and `panel` in both schemes. Added and removed lines carry a 3px left bar in `ok` and `err`.
- **Expandable table row:** click the row or its key button to open a full-width panel under it. Links in the row keep their own action.
- **Tree row:** in a section whose rows come from more than one source, a layer chip leads the row (it never shrinks; the name truncates). Then the name, then its source or state as muted detail text (`global`, `plugin <name>`, `claude.ai`, `off`, `disabled`, `overridden`). The name is struck through when the row is off, disabled or overridden. In a project, rows that are on come before rows that are off, disabled or overridden; each half sorts by source (managed, global, claude.ai, plugin, then the project's own), then source word, then name. A row with something to open is a link to that item (an inherited file or hook row opens the original; an MCP server, plugin or skill row opens the project's on/off state, whose inspector links to the server definition, the deciding `enabledPlugins` entry or the skill's file; a plugin's skill, or a skill that lost a name clash, opens its file); a row with nothing to open is plain text. Selecting an item highlights every copy of it; the tree opens and scrolls to the first copy only when none is already in view.
- **Inspector:** top to bottom: name, badges and one-line description; callouts; one definition list (where the item lives, then what the kind adds; the label column is as wide as its longest label); actions (destructive last, History and Ask Claude pushed to the end); the document text as Markdown; the raw value; extension settings. The raw value is a closed `<details>` labelled "Raw value" when the list gained detail rows or there is document text, else an open "Value" block. Commands and URLs are mono; a detail row's linked items wrap in one row. Env and header rows list names only, never values.
- **State toggle:** the inspector of a project's plugin, server or skill offers the opposite of its state, for you only. A skill that is `name only` or `user only` says so in a badge and offers both; its inspector shows the skill's text. A checkbox above the buttons, "Apply to the whole project", off by default and cleared when another item opens, offers both Enable and Disable and writes the committed `.claude/settings.json`. A callout says why a button is missing; a state no project file can change has no checkbox.
- **List rows:** no dividing lines; spacing separates them. A finding row tints with `side` under the pointer (`hover` would drop faint text below AA); rows with nothing to open do not.

## Do's and Don'ts

- Do use tokens for colour, spacing, radius, shadow and duration.
- Do keep focus rings visible and uncropped.
- Do check light and dark for text contrast.
- Don't load remote fonts, images, scripts or styles.
- Don't add elevation to page backgrounds or layout regions.
- Don't render config values or model output as raw HTML.
