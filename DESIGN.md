---
version: alpha
name: ClaudeConfigKit
description: Cool, quiet desktop UI for reading and editing Claude config files.
colors:
  grey:
    "50": "#f0f2ee"
    "100": "#e7eae4"
    "200": "#d8dcd5"
    "300": "#bcc2c9"
    "400": "#98a2b3"
    "500": "#858e9e"
    "550": "#5f6878"
    "600": "#566070"
    "700": "#2b323d"
    "800": "#1c212a"
    "900": "#14181f"
  light:
    bg: "{colors.grey.50}"
    panel: "#fff"
    side: "{colors.grey.100}"
    line: "{colors.grey.200}"
    hover: rgb(0 0 0 / 0.05)
    sel: "color-mix(in srgb, {colors.light.text} 14%, transparent)"
    sel-text: "{colors.light.text}"
    link: "{colors.light.text}"
    focus: "{colors.light.text}"
    text: "{colors.grey.900}"
    text-2: "{colors.grey.600}"
    text-3: "{colors.grey.550}"
    primary: "{colors.light.text}"
    on-primary: "{colors.light.bg}"
    err: "#b3261e"
    warn: "#93600a"
    ok: "#2a6e37"
    add: "#e3f2e6"
    del: "#fbe6e3"
    layer-managed: "#5b3fd0"
    layer-desktop: "#7a4a8c"
    layer-global: "#0e7c86"
    layer-project: "#2d6ae3"
    layer-local: "#733223"
    layer-plugin: "#5e7a1e"
    layer-claude-ai: "#3a6e8f"
    on-layer: "#fff"
  dark:
    bg: "{colors.grey.900}"
    panel: "{colors.grey.800}"
    side: "{colors.grey.800}"
    line: "{colors.grey.700}"
    hover: rgb(255 255 255 / 0.06)
    text: "#eceef1"
    text-2: "{colors.grey.400}"
    text-3: "{colors.grey.500}"
    err: "#f28b82"
    warn: "#e2b55c"
    ok: "#7cc68a"
    add: "#1f3a26"
    del: "#46231f"
    layer-managed: "#a594ff"
    layer-desktop: "#d3a0e6"
    layer-global: "#4fc3cf"
    layer-project: "#7ea8ff"
    layer-local: "#f0a55a"
    layer-plugin: "#b4d467"
    layer-claude-ai: "#8cc4e8"
    on-layer: "{colors.grey.900}"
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
  serif:
    fontFamily: ui-serif, "New York", Georgia, serif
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

> Warm productivity, quiet by default. Cool paper surfaces, ink for every action, system type, and mono as the second voice for anything you could paste into a file. Every value carries the mark of the layer it lives in, so you can see where config comes from and what wins. Chrome recedes; the config is the content.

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
| `colors.grey.N` | `--grey-N` |
| `colors.light.X` / `colors.dark.X` | `--X` in `:root` / in the dark block |
| `typography.xs` to `typography.xl`, `fontSize` | `--t-xs` to `--t-xl` |
| `typography.mono.fontFamily` | `--mono` |
| `rounded.X`, `spacing.sN` | `--r-X`, `--sN` |
| `spacing.layout.X` | `--X` |
| `motion.X.duration` | `--dur-X` |
| `motion.base.timingFunction`, `motion.slow.timingFunction` | `--ease-out`, `--ease-emph` (`fast` repeats `base`) |

## Colors

Cool greys carry the surfaces. There is no accent colour: ink marks selection, focus, links and the primary action. Layer hues mark where config comes from, and nothing else.

- **Use the semantic names** (`--bg`, `--panel`, `--text`, ...) in components, not the ramps. The ramps are for places that must not follow the colour scheme, such as the light-only landing page.
- **Dark mode** follows `prefers-color-scheme` and never applies to the landing page.
- **Contrast** is WCAG AA for text in both schemes. `text-3` is the faintest text allowed on `bg`, `panel` and `side`.
- **Ink is the action colour.** Filled buttons use `primary` (ink) with `on-primary` (paper); links are ink and underlined; the focus ring is a 1px `focus` edge with a 20% glow.
- **A disabled primary button** drops to a solid `panel` surface with `text-3`, a dashed `line` border and no shadow, never faded ink; the dashed border keeps it apart from an enabled plain button.
- **Idle sidebar links** use `text-2` with `text-3` icons; the active link keeps its `sel` tint.
- **A `sel` surface carries only `sel-text`.** `text-2` and `text-3` fall below 4.5:1 on the tint, so every selected surface sets `--text-2` and `--text-3` to `var(--sel-text)` for everything inside it; `tests/design.test.ts` checks each one.
- **Status** uses `err`, `warn` and `ok`, with tints mixed from them in CSS (`--err-bg`, `--warn-bg`, `--ok-bg`).
- **Layer hues** (`--layer-managed`, `--layer-desktop`, `--layer-global`, `--layer-project`, `--layer-local`, `--layer-plugin`, `--layer-claude-ai`) stay visually apart from `err`, `warn` and `ok`. Each hue on its own 14% tint clears 3:1 on `bg` and `panel` in both schemes, and `on-layer` text on a solid hue clears 4.5:1; `tests/design.test.ts` checks both. Use them only in a layer mark or a Map layer node, never for status or emphasis.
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

- Sentence case everywhere, including finding titles. Section labels (tree section headings, Overview group labels, Inspector section labels) are `sm`, weight 600, `text-2`, no tracking. The page title and the Inspector item name use `--serif` at weight 600 with `letter-spacing: -0.01em`; nothing else does.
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
| `--ring` | `0 0 0 3px color-mix(in srgb, var(--focus) 20%, transparent)` | Focus glow, with a 1px solid `--focus` edge, on every focusable element |
| `--ring-inset` | `inset 0 0 0 3px color-mix(in srgb, var(--focus) 20%, transparent)` | The same glow drawn inside flush rows |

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
- Sentence case for headings, buttons, labels and finding titles (see Typography).
- No filler and no marketing words ("simply", "powerful", "seamless", "easily").
- Buttons say what they do: "Install", "Discard", "Close".
- Errors say what failed and why.
- Labels are plain words; the thing itself (a path, a key, a command) is shown as it is, in mono.
- An empty state has an icon, a heading and at most one action.

## Components

Style native elements globally. Do not wrap one in a component to style it.

- **Button:** panel surface with a line border. `primary` for the one main action, `danger` (error text) for destructive ones.
- **Progress:** native `<progress>`, pill track, ink fill that glides between values and shimmers while waiting.
- **Input, textarea, select:** panel surface, inset cue, `focus` border on focus, error border when `aria-invalid`.
- **Combobox:** `Combobox.svelte`, for free text with suggestions. It is the one custom form control, since `<datalist>` filters by the current text and cannot be styled. Looks like a select (same chevron); the list floats under the field on `panel` with a line border, `sm` radius and `--shadow-md`, and the highlighted option uses `sel` with `sel-text`. Use a native `<select>` when only listed values are valid.
- **Checkbox and radio:** 16px, filled with `primary` when checked.
- **Badge:** small pill, tinted for `err` and `warn`.
- **Callout:** left rule in the status colour on its tint.
- **Tab:** text only, ink underline when selected.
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
| Managed settings | shield icon | Managed | `--layer-managed` |
| Claude Desktop | monitor icon | Claude Desktop | `--layer-desktop` |
| Global (home folder) | globe icon | Global | `--layer-global` |
| Project, shared | folder icon | Project | `--layer-project` |
| Project, local | dashed folder icon | Project local | `--layer-local` |
| Plugin | plug icon | Plugin | `--layer-plugin` |
| claude.ai | cloud icon | claude.ai | `--layer-claude-ai` |

- **Anatomy:** `.layer-chip` in `src/app.css`. A 16px-tall pill (`--r-full`) at least 24px wide with its mark centred, so chips line up; `s1` side padding. Icon in the layer hue; background is the hue mixed 14% into `panel`. Icons draw at 13px.
- **Never colour alone.** Every mark is an icon, plus `title` and `aria-label` with the full layer name.
- **Where it shows:** the inspector meta line, before the badges, and the inspector's override links; Effective column headers; Timeline file lines whose path matches a tracked item; Map layer nodes (hue stroke plus the icon); Tree rows in mixed sections.
- **In the tree,** a section shows marks only when its rows come from more than one layer; then every row in it has one. A single-source section shows none, and state words (`off`, `disabled`, `overridden`, a plugin name) stay as detail text.
- **Winner cells on Effective.** The value that applies fills its cell solid with the column's layer hue and `--on-layer` text (link underlined, inset `--on-layer` focus ring). A beaten value is hollow with a `--line` outline and a struck value; Desktop beside a Claude Code layer is hollow, not struck. An empty cell is a faint `–`, `aria-hidden`. A beaten link's label ends ", overridden", an applying one ", applies".
- **A new view that shows a value or file shows its mark.** Leave it out only when every item on screen comes from the same layer and the page already says which.

### Icons

- One set, in `src/components/Icon.svelte`. Use icons only through it; never inline an icon's SVG in a component or load an icon font. A brand logo (GitHub on the landing page) is the one exception: inline and filled, in its own shape.
- Drawn on a 16px grid (`viewBox="0 0 16 16"`), 1.5 stroke, round caps and joins, no fill, `currentColor`. They inherit the text colour; set colour on the parent.
- Default size is 16px. Smaller only for dense spots: 13px in layer marks, 12px in small buttons (the Tree expand/collapse toggle), 14px for the file diff chevron, 20px for the Overview "All clear" check, 10px for the landing preview chevrons. Empty states use 32px.
- One name per concept, one concept per name: `plug` is always a plugin, `cloud` is always claude.ai, and the layer icons (`shield`, `monitor`, `globe`, `folder`, `folder-dashed`) mean only their layer. A new concept gets a new name and path, not a reused one.
- Decorative by default (`aria-hidden`). An icon that carries meaning alone needs a text label on its parent.

## Do's and Don'ts

- Do use tokens for colour, spacing, radius, shadow, duration and layout sizes.
- Do keep focus rings visible and uncropped.
- Do check light and dark for text contrast, and the 900px minimum width.
- Do show a layer mark wherever a value or file shows.
- Don't mark a layer by colour alone; the mark always is an icon with a label.
- Don't use layout size literals (200px, 36px, 28px, 260px) in components; use `--side-w`, `--bar-h`, `--row-h` and `--inspector-min`.
- Don't use layer hues for status, or status colours for layers.
- Don't load remote fonts, images, scripts or styles.
- Don't add elevation to page backgrounds or layout regions.
- Don't render config values or model output as raw HTML.
