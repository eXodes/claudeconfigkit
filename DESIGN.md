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

> Warm productivity, quiet by default. Cream surfaces, one terracotta accent, system type, and mono as the second voice for anything you could paste into a file. Every value carries the mark of the layer it lives in, so you can see where config comes from and what wins. Chrome recedes; the config is the content.

**Audience.** People who maintain Claude Code and Claude Desktop config daily. They know the files; they come to see what applies, where it comes from, and to fix it.

**Density.** Scan-friendly rows (`--row-h`, 28px), dense enough to see a small project's whole tree without scrolling. Never pad a row to make it feel lighter; remove what it does not need instead.

### Principles

When a case is not listed here, decide it with these, in this order.

1. **Layers are the story.** Wherever a value or file shows, its layer mark shows too.
2. **Work over chrome.** Navigation and tree recede; the selected item and its problems lead.
3. **Structure felt, not seen.** Spacing and background before lines; elevation only for what floats or presses.
4. **Text is the interface.** Paths, keys and commands are mono and copyable; labels are plain words.

This file owns how things look. How views order, link and act lives in `@docs/ui-behaviour.md`.

### Tokens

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

Warm greys carry the surfaces. One terracotta accent marks selection, focus and the primary action. Layer hues mark where config comes from, and nothing else.

- **Use the semantic names** (`--bg`, `--panel`, `--text`, ...) in components, not the ramps. The ramps are for places that must not follow the colour scheme, such as the light-only landing page.
- **Dark mode** follows `prefers-color-scheme` and never applies to the landing page.
- **Contrast** is WCAG AA for text in both schemes. `text-3` is the faintest text allowed on `bg`, `panel` and `side`.
- **`accent` is not a text background.** White on it is below 4.5:1, so filled buttons use `primary` with `on-primary`.
- **A disabled primary button** drops to a solid `panel` surface with `text-3`, a dashed `line` border and no shadow, never faded terracotta; the dashed border keeps it apart from an enabled plain button.
- **Idle sidebar links** use `text-2` with `text-3` icons; the active link keeps its `sel` tint.
- **Status** uses `err`, `warn` and `ok`, with tints mixed from them in CSS (`--err-bg`, `--warn-bg`, `--ok-bg`).
- **Layer hues** (`--layer-managed`, `--layer-desktop`, `--layer-global`, `--layer-project`, `--layer-local`, `--layer-plugin`, `--layer-claude-ai`) are muted and warm-leaning, and stay visually apart from `err`, `warn` and `ok`. Each hue on its own 14% tint clears 4.5:1 on `bg` and `panel` in both schemes; `tests/design.test.ts` checks it. Use them only in a layer mark or a Map layer node, never for status or emphasis.
- **Diffs** use `add` and `del` as line backgrounds.

## Typography

The system font, so the app reads as native. Mono is the second voice: anything you could paste into a file (paths, keys, values, commands, URLs) is `--mono`. Weight 600 is the only bold (`.badge` and tree group labels use 500).

| Role | Token | Size |
|---|---|---|
| Page title, inspector item name | `xl` (`--t-xl`) | 20px, weight 600 |
| Heading (empty state, dialog title) | `lg` (`--t-lg`) | 15px |
| Body | `md` (`--t-md`) | 13px, line height 1.45 |
| Label and meta (field labels, detail lines, editor) | `sm` (`--t-sm`) | 12px |
| Eyebrow, badge, layer mark, tree detail text | `xs` (`--t-xs`) | 11px |
| Code: paths, keys, values, commands, URLs | `mono` (`--mono`) | inherits the role's size |

- Sentence case everywhere, including finding titles. Eyebrows are the one exception: tree section headings, Overview group labels and Inspector section labels are `xs`, weight 600, uppercase and slightly tracked, in `text-2`. Do not add a new kind of capitalised label.
- Set a size with a `--t-*` token, never a pixel literal.

## Layout

Three regions, left to right. Each region's size is a token in `spacing.layout`.

| Region | Size | Token |
|---|---|---|
| Sidebar (navigation) | 200px wide | `--side-w` |
| Top bar (window drag area and page actions) | 36px tall | `--bar-h` |
| Tree (Home) | 280px by default, resizable from 200px to 600px, never more than half the main area | user preference |
| Tree row | at least 28px tall | `--row-h` |
| Inspector (Home, right of the tree) | takes the rest; 260px is its floor | `--inspector-min` |

- **Minimum window width is 900px.** Every page must work there: nothing clips, nothing scrolls sideways except code and diffs.
- **Spacing** steps run from `s1` (4px) to `s8` (64px). Use a step, not a literal.
- **No size literals for regions or rows.** Use the layout tokens, so one change moves the whole app.
- **Separate surfaces** with background and spacing before reaching for a border.
- **Rows** are flush: no dividing lines, spacing separates them.

## Elevation & Depth

Elevation is for cards, buttons and things that float or press. Page backgrounds and layout regions stay flat.

| Property | Value | Use |
|---|---|---|
| `--shadow-sm` | `0 1px 2px rgb(0 0 0 / 0.06), 0 1px 1px rgb(0 0 0 / 0.04)` | Buttons, cards |
| `--shadow-md` | `0 1px 3px rgb(0 0 0 / 0.08), 0 6px 16px rgb(0 0 0 / 0.1)` | Popovers, floating panels |
| `--shadow-lg` | `0 4px 8px rgb(0 0 0 / 0.1), 0 20px 40px rgb(0 0 0 / 0.18)` | Dialogs |
| `--inset` | `inset 0 1px 2px rgb(0 0 0 / 0.05)` | Text fields, a pressed button |
| `--ring` | `0 0 0 3px color-mix(in srgb, var(--accent) 35%, transparent)` | Focus glow, with a 1px solid accent edge, on every focusable element |
| `--ring-inset` | `inset 0 0 0 3px color-mix(in srgb, var(--accent) 35%, transparent)` | The same glow drawn inside flush rows |

## Shapes

`sm` for controls and rows, `md` for cards, `lg` for dialogs, `full` for badges, layer marks and pills.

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
- Sentence case for headings, buttons, labels and finding titles (eyebrows aside, see Typography).
- No filler and no marketing words ("simply", "powerful", "seamless", "easily").
- Buttons say what they do: "Install", "Discard", "Close".
- Errors say what failed and why.
- Labels are plain words; the thing itself (a path, a key, a command) is shown as it is, in mono.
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
- **Tree:** rows are `--row-h` tall with `sm` radius. Hover uses `hover`; the selected row uses `sel` with `sel-text`, and its detail text follows. Detail text is `xs` in `text-2`. A row that is off, disabled or overridden shows its name in `text-2`, struck through. When a row has a layer mark, the mark leads and never shrinks; the name truncates first.
- **Inspector:** the meta line under the name shows the layer mark, then the badges. Commands and URLs are mono. The definition list's label column is as wide as its longest label.
- **List rows:** no dividing lines; spacing separates them. A finding row tints with `side` under the pointer (`hover` would drop faint text below AA); rows with nothing to open do not tint.

### Layer mark

A small chip that says which layer a value or file comes from. `LayerMark.svelte` renders it from `layerMark()` in `src/lib/views/layer.ts`; it wraps no native element.

| Layer | Mark | Label | Hue token |
|---|---|---|---|
| Managed settings | `M` | Managed | `--layer-managed` |
| Claude Desktop | `D` | Claude Desktop | `--layer-desktop` |
| Global (home folder) | `G` | Global | `--layer-global` |
| Project, shared | `P` | Project | `--layer-project` |
| Project, local | `L` | Project local | `--layer-local` |
| Plugin | plug icon | Plugin | `--layer-plugin` |
| claude.ai | cloud icon | claude.ai | `--layer-claude-ai` |

- **Anatomy:** `.layer-chip` in `src/app.css`. A 16px-tall pill (`--r-full`) at least 24px wide with its mark centred, so letter and icon chips line up; `s1` side padding, `xs` mono at weight 600. Text or icon in the layer hue; background is the hue mixed 14% into `panel`. Icons draw at 12px.
- **Never colour alone.** Every mark carries a letter or icon, plus `title` and `aria-label` with the full layer name.
- **Where it shows:** the inspector meta line, before the badges, and the inspector's override links; Effective column headers; Timeline file lines whose path matches a tracked item; Map layer nodes (hue stroke plus the letter); Tree rows in mixed sections.
- **In the tree,** a section shows marks only when its rows come from more than one layer; then every row in it has one. A single-source section shows none, and state words (`off`, `disabled`, `overridden`, a plugin name) stay as detail text.
- **A new view that shows a value or file shows its mark.** Leave it out only when every item on screen comes from the same layer and the page already says which.

### Icons

- One set, in `src/components/Icon.svelte`. Use icons only through it; never inline an icon's SVG in a component or load an icon font. A brand logo (GitHub on the landing page) is the one exception: inline and filled, in its own shape.
- Drawn on a 16px grid (`viewBox="0 0 16 16"`), 1.5 stroke, round caps and joins, no fill, `currentColor`. They inherit the text colour; set colour on the parent.
- Default size is 16px. Smaller only for dense spots: 12px in layer marks and small buttons (the Tree expand/collapse toggle), 14px for the file diff chevron, 20px for the Overview "All clear" check, 10px for the landing preview chevrons. Empty states use 32px.
- One name per concept, one concept per name: `plug` is always a plugin, `cloud` is always claude.ai. A new concept gets a new name and path, not a reused one.
- Decorative by default (`aria-hidden`). An icon that carries meaning alone needs a text label on its parent.

## Do's and Don'ts

- Do use tokens for colour, spacing, radius, shadow, duration and layout sizes.
- Do keep focus rings visible and uncropped.
- Do check light and dark for text contrast, and the 900px minimum width.
- Do show a layer mark wherever a value or file shows.
- Don't mark a layer by colour alone; the mark always carries a letter or icon and a label.
- Don't use layout size literals (200px, 36px, 28px, 260px) in components; use `--side-w`, `--bar-h`, `--row-h` and `--inspector-min`.
- Don't use layer hues for status, or status colours for layers.
- Don't load remote fonts, images, scripts or styles.
- Don't add elevation to page backgrounds or layout regions.
- Don't render config values or model output as raw HTML.
