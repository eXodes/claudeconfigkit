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
    layer-managed: "#5b3fd0"
    layer-desktop: "#7a4a8c"
    layer-global: "#0e7c86"
    layer-project: "#2d6ae3"
    layer-local: "#b0287a"
    layer-plugin: "#5e7a1e"
    layer-claude-ai: "#3a6e8f"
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
    layer-managed: "#a594ff"
    layer-desktop: "#d3a0e6"
    layer-global: "#4fc3cf"
    layer-project: "#7ea8ff"
    layer-local: "#f27ac8"
    layer-plugin: "#b4d467"
    layer-claude-ai: "#8cc4e8"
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

> Stratified and quiet. Warm cream surfaces and dark brown-black text; terracotta marks selection, focus, links and the primary action, and the other strong colours are the colours of the layers. Titles in a serif, body in the system sans, and mono as the second voice for anything you could paste into a file. Every value carries the mark of the layer it lives in, and the layer that wins is a soft tint while the layers it beat are hollow. Chrome recedes; the config is the content.

**Audience.** People who maintain Claude Code and Claude Desktop config daily. They know the files; they come to see what applies, where it comes from, and to fix it.

**Density.** Scan-friendly rows (`--row-h`, 28px), dense enough to see a small project's whole tree without scrolling. Never pad a row to make it feel lighter; remove what it does not need instead.

### Principles

When a case is not listed here, decide it with these, in this order.

1. **Layers are the story.** Wherever a value or file shows, its layer mark shows too.
2. **Work over chrome.** Navigation and tree recede; the selected item and its problems lead.
3. **Structure felt, not seen.** Spacing and background before lines; elevation only for what floats or presses.
4. **Text is the interface.** Paths, keys and commands are mono and copyable; labels are plain words.
5. **The winner is tinted.** Where several layers set the same value, the one that applies is filled with a soft tint of its layer colour; layers it beat are hollow with struck values. Only winning rows and cells get a layer-hue fill. The terracotta primary button and the accent selection tint are not layer colours.

This file owns how things look. How views order, link and act lives in `@docs/ui-behaviour.md`.

### Tokens

The front matter above is the source of truth for tokens. `src/app.css` mirrors it as custom properties, and `tests/design.test.ts` fails when the two disagree. Change both together.

| Token path | CSS custom property |
|---|---|
| `colors.grey.N`, `colors.accent.N` | `--grey-N`, `--accent-N` |
| `colors.light.X` / `colors.dark.X` | `--X` in `:root` / in the dark block (for example `--accent`, `--layer-global`) |
| `typography.xs` to `typography.xl`, `fontSize` | `--t-xs` to `--t-xl` |
| `typography.serif.fontFamily`, `typography.mono.fontFamily` | `--serif`, `--mono` |
| `rounded.X`, `spacing.sN` | `--r-X`, `--sN` |
| `spacing.layout.X` | `--X` |
| `motion.X.duration` | `--dur-X` |
| `motion.base.timingFunction`, `motion.slow.timingFunction` | `--ease-out`, `--ease-emph` (`fast` repeats `base`) |

A token the dark block does not redefine keeps its light value. A few properties are derived in CSS and carry no token: `--primary-hover`, the status tints, the shadows, `--inset`, `--ring` and `--ring-inset`.

## Colors

Warm greys carry the surfaces and the text; one terracotta accent (`--accent`) marks selection, focus, links and the primary action. Layer hues mark where config comes from, and nothing else.

| Name | Light | Dark | Tokens |
|---|---|---|---|
| Cream | `#faf9f5` (`grey-50`) | `#1f1e1c` (`grey-900`) | `bg`; `panel` (`#fff` light, `grey-800` dark) and `side` (`grey-100` light, `grey-800` dark) are steps of it |
| Text | `#1f1e1c` (`grey-900`) | `#f2f0e9` (`grey-100`) | `text`; dark `sel-text` |
| Secondary | `#57534a` (`grey-600`) | `#cfc9b8` (`grey-300`) | `text-2` |
| Faint | `#716c61` (`grey-550`) | `#969084` (`grey-500`) | `text-3` |
| Line | `#e3dfd3` (`grey-200`) | `#3b3934` (`grey-700`) | `line`: hairlines and hollow outlines |
| Terracotta | `#c96442` (`accent-500`) | `#d9774f` (`accent-400`) | `accent`: focus ring, selected tab, progress fill |
| Terracotta, deep | `#a84f32` (`accent-600`) | `#d9774f` (`accent-400`) | `primary`, `link` |
| Selection | `#f4e3db` (`accent-100`) with `#4a3328` (`accent-700`) text | `#4a3328` (`accent-700`) with `text` | `sel`, `sel-text` |

- **Use the semantic names** (`--bg`, `--panel`, `--text`, ...) in components, not the ramps. The `grey-*` and `accent-*` ramps are for places that must not follow the colour scheme, such as the light-only landing page.
- **Dark mode** follows `prefers-color-scheme` and never applies to the landing page.
- **Contrast** is WCAG AA for text in both schemes. `text-3` is the faintest text allowed on `bg`, `panel` and `side`; `tests/design.test.ts` checks every text token on all three.
- **`accent` is not a text background.** White on `accent-500` is only 3.9:1, so a filled button uses `primary` with `on-primary` (white on `accent-600` in light, `grey-900` on `accent-400` in dark), which clears 4.5:1.
- **Links** are `link`, the deep terracotta, and underlined; a `.link-btn` (an action styled as a link) underlines only on hover. The one exception among links: an Effective cell that does not win underlines only on hover (a beaten one is struck through), so the winning cell's underline stands out.
- **Focus** is a 1px `--accent` edge with a 35% terracotta glow (see Focus ring).
- **Selection** is `sel`, the pale accent tint in light and the deep one in dark, with `sel-text`. Laid over `bg`, it sits at least 12 apart in RGB from the neutral `hover` (5% black in light, 6% white in dark), so a selected row stands apart from a hovered one.
- **A `sel` surface carries only `sel-text`.** `text-2` and `text-3` are not measured on the tint, so every selected surface sets `--text-2` and `--text-3` to `var(--sel-text)` for everything inside it; `tests/design.test.ts` checks each one.
- **A disabled primary button** drops to a solid `panel` surface with `text-3`, a dashed `line` border and no shadow, never faded terracotta. The dashed border keeps it apart from an enabled plain button.
- **Idle sidebar links** use `text-2` with `text-3` icons; the active link keeps its `sel` tint. Find config sits at the bottom of the sidebar, styled as an idle link with the shortcut hint right-aligned.
- **Kind badges** are the one Title Case exception to sentence case.
- **Status** uses `err`, `warn` and `ok`, with 8% tints mixed from them into `bg` in CSS (`--err-bg`, `--warn-bg`, `--ok-bg`).
- **Layer hues** (`--layer-managed`, `--layer-desktop`, `--layer-global`, `--layer-project`, `--layer-local`, `--layer-plugin`, `--layer-claude-ai`) stay visually apart from each other, from the terracotta accent and from `err`, `warn` and `ok`. `local` is a berry plum, at least 60 apart in RGB from the accent (`accent-600` in light, `accent` in dark), `warn` and `err`. Use the hues only in a layer mark, a Map layer node or a winner fill, never for status or emphasis.
- **Layer contrast.** Each hue drawn on its own 14% tint clears 3:1 on `bg` and `panel` (non-text: the layer name always sits beside it). `--text` on a winner tint (the hue mixed 18% into `bg`, measured on `bg` and `panel`) clears 4.5:1, in both schemes; `tests/design.test.ts` checks both.
- **Diffs** use `add` and `del` as line backgrounds.

## Typography

System stacks only, so the app reads as native: `--serif` (`ui-serif`, New York on macOS) for titles, the system sans for everything else, and `--mono` as the second voice for anything you could paste into a file (paths, keys, values, commands, URLs). Bold is 600; 500 is a medium weight for badges, tree group names, finding names and Effective keys.

| Role | Token | Size |
|---|---|---|
| Page title, Inspector item name | `xl` (`--t-xl`) in `--serif` | 20px, weight 600, `letter-spacing: -0.01em` |
| Heading (empty state, dialog title) | `lg` (`--t-lg`) | 15px |
| Body | `md` (`--t-md`) | 13px, line height 1.45 |
| Label and meta (section labels, field labels, detail lines, editor) | `sm` (`--t-sm`) | 12px |
| Badge, tree detail text, tree section group heading, Map node text | `xs` (`--t-xs`) | 11px |
| Code: paths, keys, values, commands, URLs | `mono` (`--mono`) | inherits the role's size |

- **The serif** is for the page title (`.page-head h1`, and the landing page hero) and the Inspector item name only. Nothing else uses it.
- **Sentence case** everywhere, including finding titles. No uppercase or tracked labels, except tree group labels (Plugins, Projects, a user's label groups, Other): uppercase at `xs`, weight 600, `text-2`, with no letter-spacing. Section labels (tree section headings, Overview group labels, Inspector section labels) are `sm`, weight 600, `text-2`.
- **Set a size** with a `--t-*` token, never a pixel literal.

## Layout

Three regions, left to right. Each region's size is a token in `spacing.layout`.

| Region | Size | Token |
|---|---|---|
| Sidebar (navigation) | 200px wide | `--side-w` |
| Top bar (window drag area and page actions) | 36px tall | `--bar-h` |
| Tree (Home) | 280px by default, resizable from 200px to 600px, never more than half the main area | user preference |
| Tree row, Inspector layer row | at least 28px tall | `--row-h` |
| Inspector (Home, right of the tree) | takes the rest; 260px is its floor | `--inspector-min` |

- **Minimum window width is 900px.** Every page must work there: nothing clips, nothing scrolls sideways except code and diffs.
- **Spacing** steps run from `s1` (4px) to `s8` (64px). Use a step, not a literal.
- **No size literals for regions or rows.** Use the layout tokens, so one change moves the whole app.
- **Separate surfaces** with background and spacing before reaching for a border.
- **Rows** are flush: no dividing lines, spacing separates them. Tables are the exception: their cells keep a `line` bottom border.

## Elevation & Depth

Elevation is for cards, buttons and things that float or press. Page backgrounds and layout regions stay flat.

| Property | Value | Use |
|---|---|---|
| `--shadow-sm` | `0 1px 2px rgb(0 0 0 / 0.06), 0 1px 1px rgb(0 0 0 / 0.04)` | Buttons, cards |
| `--shadow-md` | `0 1px 3px rgb(0 0 0 / 0.08), 0 6px 16px rgb(0 0 0 / 0.1)` | Popovers, floating panels |
| `--shadow-lg` | `0 4px 8px rgb(0 0 0 / 0.1), 0 20px 40px rgb(0 0 0 / 0.18)` | Dialogs |
| `--inset` | `inset 0 1px 2px rgb(0 0 0 / 0.05)` | Text fields, a pressed button |
| `--ring` | `0 0 0 3px color-mix(in srgb, var(--accent) 35%, transparent)` | Focus glow, with a 1px solid `--accent` edge, on every focusable element |
| `--ring-inset` | `inset 0 0 0 3px color-mix(in srgb, var(--accent) 35%, transparent)` | The same glow drawn inside flush rows |

## Shapes

`sm` (6px) for controls, rows and callouts, `md` (8px) for cards, `lg` (12px) for dialogs, `full` for badges, layer marks, progress bars and pills. Checkboxes use 4px; radios are round.

## Motion

Motion explains a change; it never decorates. No springs or hover lifts. The one stagger is the Map re-laying out: nodes start in order, left to right and top down, so the eye follows what grew from what.

Every interaction that changes what is on screen moves: something that appears grows out of what caused it, something that goes away folds back into it, and what stays glides to its new place. A change that jumps is a defect. The thing the user acted on keeps its place in the view, so the view moves around it rather than away from it (the Map's disclosure holds the clicked node still and scrolls with the move).

| Step | Duration | Easing | Use |
|---|---|---|---|
| `fast` | 120ms | `--ease-out` | Hover, press, selection, page changes |
| `base` | 180ms | `--ease-out` | Content entering, disclosure (a table row's panel slides open and shut) |
| `slow` | 260ms | `--ease-emph` | Dialogs, the Map re-laying out (nodes fan out from what they hang from) |

Disclosure: a panel that opens slides on `base` and folds back into its trigger; a list that filters moves rows with `flip` on `base`.

The progress fill is the one mix: it glides on the `slow` duration with `--ease-out`.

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

- **Button:** `panel` surface, `line` border, `sm` radius, `--shadow-sm`; it sinks 1px with `--inset` when pressed. `primary` fills with deep terracotta and `on-primary` text, for the one main action. A disabled primary is neutral (see Colors); other disabled buttons fade to 50%. `danger` (`err` text) for destructive actions.
- **Focus ring:** one rule for every focusable element: a 1px `--accent` outline at offset 0 plus the `--ring` glow. Fields draw the edge on their own border; flush rows, summaries and tabs draw it inside with `--ring-inset`; a primary button or checkbox moves the edge 1px out so it does not vanish into the terracotta fill. No component draws its own ring.
- **Progress:** native `<progress>`, pill track in `line`, `accent` fill that glides between values and shimmers while waiting.
- **Running action:** a small spinner before the button's label: a 2px `currentColor` ring with a transparent right edge, one turn per `slow` times 3, and still under reduced motion. The running button lays its spinner and label out as a centered row with an `s2` gap. What the button does while it runs is in `@docs/ui-behaviour.md`.
- **Input, textarea, select:** `panel` surface, `--inset` cue, `accent` border on focus, `err` border and ring when `aria-invalid`.
- **Combobox:** `Combobox.svelte`, for free text with suggestions. It is the one custom form control, since `<datalist>` filters by the current text and cannot be styled. Looks like a select (same chevron); the list floats under the field on `panel` with a `line` border, `sm` radius and `--shadow-md`, and the highlighted option uses `sel` with `sel-text`. Use a native `<select>` when only listed values are valid.
- **Checkbox and radio:** 16px, `text-3` border, filled with `primary` and an `on-primary` mark when checked. Forced colours get the platform control.
- **Badge:** `.badge`, a pill at `xs`, weight 500, `text-2` on `hover`. `err` and `warn` badges take the status colour on its tint.
- **Callout:** `.callout`, a 3px left rule in the text colour on `panel`, `sm` radius. `err`, `warn` and `ok` callouts take the status colour for text and rule, on its tint.
- **Tab:** text only in `text-2`; the selected tab is `text` with a 2px `accent` underline.
- **Dialog:** `panel` surface, `line` border, `lg` radius, `--shadow-lg`; a floating dialog fades and scales in on `slow`. An inline panel (the restore panel) is not a dialog: it slides open on `base`.
- **Empty state:** `.empty-state`, a centred column with `s7` padding, a 32px icon in `text-3`, an `h2` at `lg`, then an optional sentence or one link. Loading and error messages are not empty states.
- **Diff:** no border; `side` mixed with 4% `text`, so it stands out on `bg` and `panel` in both schemes. Added and removed lines carry a 3px left bar in `ok` and `err`.
- **Tree:** rows are `--row-h` tall with `sm` radius. Hover uses `hover`; the selected row uses `sel` with `sel-text` and carries `aria-current="true"`, the one marker of selection. Its detail text takes `sel-text` too. Detail text is `xs` in `text-2`. A row that is off, disabled or overridden shows its name in `text-2`, struck through. When a row has a layer mark, the mark leads and never shrinks; the name truncates first.
- **Inspector:** the name is the serif title; the meta line under it shows the layer mark, then the badges. Commands and URLs are mono. The definition list's label column is as wide as its longest label, up to 7rem.
- **Layer pill:** `.layer-pill`, a `line`-outlined pill at `sm` in `text-2`, no fill, with a layer mark leading (2px left padding, `s2` right). It names a layer beside a value or file.
- **Tool line:** `.tool-line`, an inline row at `sm` in `text-2`: the tool name, then its target (an item name or a query) in mono. `.bad` (a failed call) takes `warn` text on `warn-bg`, `sm` radius, and ends with the word "failed", so the failure is not colour alone. `ToolLine.svelte` renders it in Ask: the layer mark first when a `read_item` call read a tracked item, then the label, split at " · " into the tool name and the mono target; an item that no longer exists shows the label only.
- **Prompt card:** `.prompt-card`, the user's prompt in a transcript: `panel` surface, `line` border, `md` radius, aligned to the end and at most 80% wide.
- **Expandable row:** a table row opens a full-width panel under it that slides on `base`. The `<tr>` is not animated and the padding sits on the inner panel, so a closed row has no height. On Effective the panel holds the full key (mono, wraps), then one scrollable block (`tabindex="0"`, max height 20rem) of the value, one row per line of JSON: a gutter, then the mono text, wrapping anywhere. Each line takes its owner's detail-line state (see Winner treatment); braces and openers of a merged container stay plain. Consecutive lines with the same layer and state form one run: the run carries the tint (or the hollow outline), and its gutter shows the owner's layer mark once, vertically centred against the whole run. The gutter is not selectable, so a copy yields the text only. The mark has no chip fill, since the run's tint or outline already carries the layer. The block is a `region` named after the key.
- **List rows:** no dividing lines; spacing separates them. A finding row tints with `side` under the pointer (`hover` would drop faint text below AA); rows with nothing to open do not tint.

### Layer mark

A small chip that says which layer a value or file comes from. `LayerMark.svelte` renders it from `layerMark()` in `src/lib/views/layer.ts`; it wraps no native element. The mark is an icon, never a letter.

| Layer | Icon | Label | Hue token |
|---|---|---|---|
| Managed settings | `shield` | Managed | `--layer-managed` |
| Claude Desktop | `monitor` | Claude Desktop | `--layer-desktop` |
| Global (home folder) | `globe` | Global | `--layer-global` |
| Project, shared | `folder` | Project | `--layer-project` |
| Project, local | `folder-dashed` | Project local | `--layer-local` |
| Plugin | `plug` | Plugin | `--layer-plugin` |
| claude.ai | `cloud` | claude.ai | `--layer-claude-ai` |

- **Anatomy:** `.layer-chip` in `src/app.css`. A 16px-tall pill (`--r-full`) at least 24px wide with its icon centred, so names after a chip line up; `s1` side padding. The icon is 13px in the layer hue; the background is the hue mixed 14% into `panel`. In the Effective detail gutter the chip has no fill: it sits on the line's 18% tint, where the icon still meets 3:1.
- **Never colour alone.** Every mark is an icon, plus `title` and `aria-label` with the full layer name. Beside a text label that already names the layer (Effective headers, override links) it is decorative and `aria-hidden`.
- **Where it shows:** the Inspector meta line (stored in), before the badges, its "Defined in" row and its override links; Effective column headers; Timeline file lines whose path matches a tracked item, entry summaries and the restore panel rows; Overview finding rows and recent-change cards; Ask tool lines (`read_item` only) and proposal cards; Preferences "Write to", override pills, agent rows and tracked project rows; Map layer nodes (hue stroke plus the icon); Tree rows in mixed sections (applies from).
- **In the tree,** a section shows marks only when its rows come from more than one layer; then every row in it has one. claude.ai rows (synced skills, connectors) carry the claude.ai mark even in the Global section, so that section shows marks too.
- **Meaning.** The tree mark says where the item applies from; its `title` and `aria-label` read "Applies from: <layer>". The Inspector meta mark says where a change is stored: the item's own file layer, or Project when the whole-project tick is on for a state item. Its label reads "Stored in: <layer>". The words show in the tooltip and to screen readers only. Claude.ai content that is overridden in a global or project file is stored in that file's layer.
- **A new view that shows a value or file shows its mark.** Leave it out only when every item on screen comes from the same layer and the page already says which.

### Winner treatment

Where several layers set one value, the Inspector "Layers" section and the Effective table show which one applies. Which rows and cells get which state is in `@docs/ui-behaviour.md`; this is how each state looks.

| State | Inspector layer row | Effective cell | Effective detail line |
|---|---|---|---|
| Applies | Soft tint: the layer hue (`--hue`) mixed 18% into `bg`; name and value in `--text`; the band holds the icon in the hue on a stronger 32% mix; the name is followed by a bold "applies" | Same 18% tint; the value link is `--text`, weight 600, underlined | Same 18% tint, text in `--text` |
| Beaten | Hollow: 1px `line` outline, no fill; name in `text-2`; mono value in `text-2`, struck through | Hollow `line` outline; value in `text-2`, struck through | Hollow `line` outline; text in `text-2`, struck through; sits just above the line that beat it |
| Neutral (Desktop beside a Claude Code layer) | Hollow, value in `text`, not struck | Hollow, value in `text`, not struck | Not shown |
| Not set / empty | Hollow; "not set" in italic sans, `text-2` | A faint `–` in `text-3`, `aria-hidden` | No line |

- **Anatomy of a layer row:** `[band] [name] [value]`, at least `--row-h` tall with `sm` radius, at `sm` size. The band holds the layer icon at 16px in the hue, on the hue mixed 14% into `bg`. The value is mono, right-aligned and truncates.
- **Not colour alone.** A fill always sits with the layer icon and name, and the Inspector row says "applies". Screen readers hear ", applies" or ", overridden" after the layer.
- **Forced colours** drop the tint, so an applying row or cell gets a 2px `CanvasText` outline inset by 2px, and an owned detail line a 3px `CanvasText` left border; a lost line keeps its strike-through.
- **Hollow outlines** are decoration only, so their low contrast is fine: layer identity comes from the icon and the name.

### Map

The Map page (`src/pages/Map.svelte`) is one SVG graph: a Sources column, then one column per kind in this order: Plugins, Hooks, MCP servers, Skills and commands, Agents. There is no Settings or Memory column. Nodes are 24px tall rows at `xs`; edges are curves from a source to the entries it feeds, from a plugin to what it provides, and from an agent to what it uses. Which entry gets which state is in `@docs/ui-behaviour.md`; this is how each looks.

| Part | Look |
|---|---|
| Source node | `panel` fill, 1.5px stroke in the layer hue, a layer chip at the left (see Layer mark), the name, and the rank number at the right where the layer ranks (Claude Desktop has none) |
| Winning entry | The winner's chip at the left, a fill of the layer hue mixed 18% into `bg`, no stroke. The chip takes no fill of its own, since the tint carries the hue |
| No winner, or off | Hollow: `panel` fill and 1px `line` stroke. An off entry has the tag `off` at the right and its name in `text-2`, struck through |
| Beaten count | `+N` at the right of the entry, `text-2`, for the sources the winner beat |
| Applies edge | 1.8px, in the winner's hue |
| Beaten edge | 1.2px, dashed `5 3`, in `text-3` |
| Loads edge | 1px solid `text-3` |
| Provides edge | 1px solid, in `--layer-plugin`, from a plugin node to its folded row or its members, and to a hook it shares with other plugins |
| Uses edge | 1px dotted `1 3` with round caps, in `text-3`, from a skill or MCP server to the agent that names it |
| Folded node | An ordinary entry row labelled `<plugin> · 3 skills` (counts per noun, singular at 1), in the plugin's own column. It takes the same hollow or off look as any entry |
| Expanded members | The folded row is replaced by one ordinary entry row per member, so the column grows taller, never wider. Members sit near the plugin's row. A plugin node that provides something shows `aria-expanded`; a folded row shows `aria-expanded="false"` |

- Labels truncate first, since the chip and the tag never shrink. The full name is in the node's `title` and the detail line.
- Hover, focus and a pinned node take `sel` with `sel-text`. Nodes and edges outside the highlighted set fade to 15%.
- Keyboard focus on a node is a 2px `accent` stroke with a 3px `accent` drop-shadow glow, because SVG takes no box-shadow. It replaces the global focus ring.
- Never colour alone: every hue sits beside a chip icon, and forced colours give a winning entry a 2px `CanvasText` outline.
- Zoom controls sit at the right of the toolbar as one group of native buttons: `−`, the current percentage (a button that resets to 100%), `+` and `Fit`. `−` and `+` disable at the 50% and 200% limits. The focused graph box takes `-`, `+` (or `=`) and `0` (reset to 100%); `Fit` is only the button.
- A legend under the map names the five edges (applies, beaten, loads, plugin provides, agent uses), the winner tint and the hollow node, each with a swatch.

### Icons

- One set, in `src/components/Icon.svelte`. Use icons only through it; never inline an icon's SVG in a component or load an icon font. A brand logo (GitHub on the landing page) is the one exception: inline and filled, in its own shape.
- Drawn on a 16px grid (`viewBox="0 0 16 16"`), 1.5 stroke, round caps and joins, no fill, `currentColor`. They inherit the text colour; set colour on the parent.
- Default size is 16px, which is also the size in Inspector layer bands. Smaller only for dense spots: 13px in layer chips and Map nodes, 12px in small buttons (the Tree expand/collapse toggle), 14px for the file diff chevron, 10px for the landing preview chevrons. Larger for emphasis: 20px for the Overview "All clear" check, 32px in empty states.
- One name per concept, one concept per name: the layer icons `shield`, `monitor`, `globe`, `folder`, `folder-dashed`, `plug` and `cloud` mean only their layer. A new concept gets a new name and path, not a reused one.
- Decorative by default (`aria-hidden`). An icon that carries meaning alone needs a text label on its parent.

## Do's and Don'ts

- Do use tokens for colour, spacing, radius, shadow, duration and layout sizes.
- Do keep focus rings visible and uncropped.
- Do check light and dark for text contrast, and the 900px minimum width.
- Do show a pointer on every clickable element, including summaries, options, selects and checkboxes; text inputs keep the text cursor and disabled controls show the default cursor.
- Do show a layer mark wherever a value or file shows.
- Do keep the layer-hue fill for the value that applies.
- Don't mark a layer by colour alone; the mark always is an icon with a label.
- Don't add a second accent colour; terracotta is the only one, and it never marks a layer.
- Don't use uppercase or tracked labels (the one exception is tree group labels: Plugins, Projects, a user's label groups, Other, uppercase at `xs`, weight 600, `text-2`, no letter-spacing), or the serif outside page titles and the Inspector item name.
- Don't use layout size literals (200px, 36px, 28px, 260px) in components; use `--side-w`, `--bar-h`, `--row-h` and `--inspector-min`.
- Don't use layer hues for status, or status colours for layers.
- Don't load remote fonts, images, scripts or styles.
- Don't add elevation to page backgrounds or layout regions.
- Don't render config values or model output as raw HTML.
