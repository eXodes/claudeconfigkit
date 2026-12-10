# Effective page: soft winner fill, full values, motion

- **Intent:** the Effective table reads heavy. Every winning cell is a solid layer-hue block, so a column of winners becomes a wall of colour. Values cut off at 48 characters with the full text only in a `title` tooltip, the expanded row shows only the merged result and never what each layer set, and the panel appears with no motion.
- **Goals:**
  - The winner is a soft tint of its layer hue, like the focus ring's glow, with normal `--text` and no hue edge. Effective cells, Inspector "Layers" rows and the Landing sample use the same style.
  - An expanded Effective row shows the full key and one full-width block of the effective value, one line per line of JSON, each line tinted in the colour of the layer that owns it with that layer's mark in a gutter. Lines a higher layer overrode stay in the block, hollow and struck, directly above the line that beat them (a diff). An earlier version of this goal used one block per layer aligned under the table columns; it wasted space because most layers do not set most keys, and the user chose the diff view from a mockup instead.
  - The expanded panel slides open and closed.
- **Non-goals:** changing which cells win (`cellState`, `resolve`); a popover or wrapped cells; a chevron on the key button; changing the Map or Tree.
- **Anti-goals:** a winner told apart by colour alone (the value keeps weight 600 and its underline, the Inspector keeps the bold "applies"); a hue border on the winner; motion that ignores reduced motion.
- **Constraints:** no new component or token. Motion uses `dur()` from `src/lib/motion.ts`, which is 0 under `prefers-reduced-motion`. `DESIGN.md` changes in the same branch. Light and dark both clear their contrast checks.

## Approaches

Full value:
- **Richer expanded row** (picked): one place to read everything, no new pattern, and the click on a cell keeps linking to its item. Its shape changed after review: per-layer blocks under the columns (rejected, wasted space), then one merged block with per-line owners, winning lines only (rejected by the user), then the same block with overridden lines struck (picked, option B in the mockup).
- **Line ownership by provenance walk** (picked): a function beside `resolve` in `src/lib/views/effective.ts` walks the same merge rules and tags each emitted line with its layer. **Text-diffing each layer's JSON against the merged JSON** was rejected: it mis-attributes lines that repeat across layers (the same allow entry in two files) and breaks on any formatting difference.
- **Popover on a cell:** quick peek at one value, but a new pattern, and the click now clashes with the cell's link.
- **Wrap cells to ~3 lines:** shows more without a click, but rows grow and long JSON still cuts off.

Soft fill (picked, per the user: "fill with softer color, not bordering it"):
- **Tint of the hue mixed into `bg`** (picked): same recipe as the layer band's 14% tint and `--err-bg`; no new token because the mix is derived in CSS, as `--ring` is.
- **Hue edge plus tint:** rejected by the user.

Scope: Effective and Inspector together, so one winner style. Landing mirrors the Inspector rows, so it follows.

## Design

### Winner fill
- `applies`: `background: color-mix(in srgb, var(--hue) 18%, var(--bg))`, `color: var(--text)`, no outline. The percentage is the builder's call within the contrast checks.
- Effective: `td.applies a` goes back to `--text`, weight 600, underlined. The `td.applies a:focus-visible` override goes; the accent ring is visible on a light tint.
- Inspector and Landing: `li.applies` / `.layer.applies` use the tint and `--text`. The band on an applying row gets a stronger tint of the hue (about 32%) so it stands apart from the row, with the icon in the hue.
- The forced-colours 2px `CanvasText` outline stays.
- `--on-layer` has no user left, so it leaves `src/app.css` and the `DESIGN.md` front matter, and the "text on a solid layer fill" test goes.

### Expanded row

**Data.** `ownedLines(r: Row): OwnedLine[]` in `src/lib/views/effective.ts`, with `OwnedLine = { text: string; layer?: Column; lost?: boolean }`. A line with no `layer` is structure (braces, array openers and closers of a merged container) and renders plain. Lines come from the same pretty-printing as `fullText` (two-space JSON; a string value is its raw lines).
- **Merge mode** (object or array values across Claude Code layers): walk the layers together, in the order `layer()` uses. A key set by one layer: its whole subtree is owned by that layer. A key set by several layers: both objects recurse (the braces stay structural); both arrays union their elements, each element owned by the highest layer that has an equal element (equality is the existing `stable()` key); anything else is a conflict: the highest layer's value is owned by it, and each lower layer's value comes first as `lost` lines in that lower layer's colour, lowest precedence first.
- **Override mode:** the winner's value, every line owned by it, preceded by each beaten Claude Code layer's value as `lost` lines, lowest first. A beaten value that equals the winner is not repeated. Desktop is a separate app, so its value never appears as lost beside a Claude Code winner; a Desktop-only key is owned by Desktop.
- **All mode** (hooks, memory, no single result): each applying layer's lines in turn, lowest precedence first, each owned by its layer. Nothing is lost.
- **Managed override** (`r.managed` with override mode, `r.result` undefined): every layer's value appears as `lost` lines, and the managed note explains why. Managed values stay unshown.
- The non-lost lines, joined and parsed, equal `r.result` for every merge-mode row. A test pins this so the walk cannot drift from `resolve`.

**View.** The detail cell holds the key (mono, wraps, the full text the table truncates) and one block: a scrollable `tabindex="0"` container (`max-height: 20rem`) of line rows. Each row is a gutter plus text:
- A line owned by a layer: background `color-mix(in srgb, var(--hue) 18%, var(--bg))`, text `--text`, with `--hue` the owner's layer token.
- A `lost` line: hollow with a 1px `--line` outline, `--text-2`, struck through, in its own layer's gutter.
- The gutter holds the layer mark (`LayerMark`, not decorative) once per run of consecutive lines with the same layer and state, vertically centred against the whole run (a run is one block whose gutter cell spans all its lines; a one-line run centres on that line), with a visually hidden ", overridden" after the name for a lost run and ", applies" for a winning one. The gutter mark has no chip fill (the line's tint or outline carries the layer) and is vertically centred in its line.
- Long lines wrap (`white-space: pre-wrap`, `overflow-wrap: anywhere`). Copying a selection yields the text only.
- Forced colours: the tint and outline vanish, so a winning line gets a 3px `CanvasText` left border and a lost line keeps its strike-through; the gutter mark carries identity.
- The managed note stays below the block. A row with nothing to show (managed policy only, no layer values) shows only the note.
- Reuses `fullText`, `cellState`, `LayerMark`, `layerMark(col).token`, `LABELS`.

### Motion
- The detail content sits in a `<div transition:slide={{ duration: dur("base") }}>`; padding lives on that div so a closed row has no height. The `<tr>` is not animated (rows cannot animate height).

## Failure handling
- Reduced motion: `dur("base")` returns 0, so the change is instant.
- A key with no layer values (managed only): no block, only the managed note, as now.
- A value that is `false`, `0`, `null` or an empty string is still a line (`false`, `0`, `null`, and an empty string shows as `""`), never an empty row. `r.result !== undefined` stays the test, not truthiness.
- A very long unbroken line wraps inside the block and never widens the table.
- Two layers both set an array to equal elements: one line, owned by the highest layer, no lost duplicate.

## Left to the builder
The exact tint percentages (row and band), the gutter width, and how a run's gutter label is truncated at the 900px minimum, as long as the contrast tests pass and nothing clips.

## Docs
`DESIGN.md`: principle 5 and the overview line (winner is filled, not solid), the Winner treatment table, the Focus ring exception, the Layer contrast bullet, the `on-layer` token and token list, the Motion table (disclosure row). `docs/ui-behaviour.md`: the Effective expanded-row content (the owned-lines block, what is lost, all-mode stacking). `DESIGN.md` Expandable row bullet and Winner treatment table: add the detail-line states (owned: tint; lost: hollow, struck, `--text-2`).
