# Effective page: soft winner fill, full values, motion

- **Intent:** the Effective table reads heavy. Every winning cell is a solid layer-hue block, so a column of winners becomes a wall of colour. Values cut off at 48 characters with the full text only in a `title` tooltip, the expanded row shows only the merged result and never what each layer set, and the panel appears with no motion.
- **Goals:**
  - The winner is a soft tint of its layer hue, like the focus ring's glow, with normal `--text` and no hue edge. Effective cells, Inspector "Layers" rows and the Landing sample use the same style.
  - An expanded Effective row shows the full key, each layer's full value in a block aligned under its column, then the merged result.
  - The expanded panel slides open and closed.
- **Non-goals:** changing which cells win (`cellState`, `resolve`); a popover or wrapped cells; a chevron on the key button; changing the Map or Tree.
- **Anti-goals:** a winner told apart by colour alone (the value keeps weight 600 and its underline, the Inspector keeps the bold "applies"); a hue border on the winner; motion that ignores reduced motion.
- **Constraints:** no new component or token. Motion uses `dur()` from `src/lib/motion.ts`, which is 0 under `prefers-reduced-motion`. `DESIGN.md` changes in the same branch. Light and dark both clear their contrast checks.

## Approaches

Full value:
- **Richer expanded row** (picked): one place to read everything, no new pattern, and the click on a cell keeps linking to its item.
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
- The detail cell holds a grid whose columns match the table: full key (mono, wraps) under Key, one block per layer column, then an Effective block. Empty layers show a faint dash.
- Each block is a `<pre>` with `fullText(cell.value)`, wrapping (`overflow-wrap: anywhere`), `max-height: 20rem`, scrolling, `tabindex="0"`. Blocks carry the cell state: applies gets the tint, beaten is struck through in `text-2`, neutral is plain.
- The Effective block shows `fullText(r.result)` when `r.result !== undefined`. Otherwise (hooks and memory, all mode) the applying layer blocks are the answer and the Effective block says "all N apply", as the table does. The managed note stays.
- Reuses `fullText`, `cellState`, `LABELS`, `COLS`. Nothing new in `src/lib/views/effective.ts`.

### Motion
- The detail content sits in a `<div transition:slide={{ duration: dur("base") }}>`; padding lives on that div so a closed row has no height. The `<tr>` is not animated (rows cannot animate height).

## Failure handling
- Reduced motion: `dur("base")` returns 0, so the change is instant.
- A key with no layer values (managed only): no blocks, only the managed note, as now.

## Left to the builder
The exact tint percentages (row and band), and the grid's narrow-width behaviour at the 900px minimum, as long as the contrast tests pass and nothing clips.

## Docs
`DESIGN.md`: principle 5 and the overview line (winner is filled, not solid), the Winner treatment table, the Focus ring exception, the Layer contrast bullet, the `on-layer` token and token list, the Motion table (disclosure row). `docs/ui-behaviour.md`: the Effective expanded-row content.
