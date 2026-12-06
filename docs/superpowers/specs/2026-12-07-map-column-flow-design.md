# Map page: column-flow rework

## Intent and why
The Map page is unusable with real data. About 60 MCP servers share one row of a fixed 4×120px SVG, so labels truncate to three characters. Every plugin draws a line to Global, and "duplicates" draws an edge between every pair of owners, so straight unordered lines form a hairball. The only interaction is a click that opens Home.

The Map must answer four questions at a glance: the big picture, what applies to one project, where a given server or plugin comes from, and where conflicts are.

## Goals
- Readable at 60+ servers: full labels, no overlap, vertical scroll.
- Trace: focusing a node lights its whole path (ancestors and descendants) and dims the rest.
- Conflicts are visible without hunting: badges on nodes, plus a "Conflicts only" filter.
- Find: search by name.
- Keep click-through to Home.

## Non-goals
- Zoom, pan, drag, editing from the Map (it stays read-only).
- New dependencies. The layout is hand-rolled SVG, as the original design allowed.

## Anti-goals
- A prettier hairball. If many nodes at once are unreadable, the design failed.

## Constraints
- Single-file build, no remote assets, no `{@html}`.
- Svelte 5 runes. Theme variables only (`--accent`, `--warn`, `--text-*`, `--s*`, `--t-*`).
- Code and tests carry no spec or plan references.

## Approaches
1. **Column flow (chosen).** Sources, Plugins and MCP servers as three left-to-right columns, with full-width labeled rows, bezier edges and barycenter ordering to cut crossings. It scales and still reads as a map.
2. Keep the 4 rows and collapse servers into "+N" nodes. This is the smallest diff, but rows still crowd once expanded.
3. Matrix of servers against sources. It scales, but it isn't a map, it overlaps the Effective page, and tracing is weak.

## Design
**Columns.** Column 0 is Sources: Desktop, Global, then projects. Column 1 is Plugins. Column 2 is MCP servers. Rows are 28px high. The SVG height is the longest column times the row height, and the page scrolls vertically. Labels truncate to the column width.

**Order.** Column 0 is fixed (layers, then projects alphabetically by label). Columns 1 and 2 are sorted by the barycenter of their parents' row indexes, with ties broken by id. This is deterministic, and one pass is enough.

**Edges.** "provides" edges are cubic beziers from the parent's right edge to the child's left edge. A plugin is provided by Global, so the edge is `Global → plugin`. Plugin-provided MCP servers hang off the plugin. The "overrides" edge (project → Global) is a dashed arc on the left of column 0. The pairwise "duplicates" edge kind is removed.

**Warnings.** `Node.warn` carries the conflict text. An MCP node defined by more than one owner gets "Defined in N places: A, B". A project whose settings override Global gets "Overrides Global: key, key".

**Focus.** Hovering previews and clicking pins. The node, its ancestors and its descendants (transitive over provides edges) stay bright, and everything else dims. Clicking the pinned node again, or pressing Esc, clears the pin.

**Detail bar.** Above the graph. With a focused node it shows the full label, the warn text and an "Open on Home" link (existing `representative()` and `href("home", id)`).

**Toolbar.** A search box (substring match on label: matches plus their related set stay bright), a "Conflicts only" checkbox (warn nodes plus their related set) and the Project select. The default stays "All projects" because columns now scale (builder's call).

**A11y.** Nodes are `role="button"` with `tabindex="0"` and `aria-pressed`. Enter and Space pin. The SVG keeps its `aria-label`.

**Legend.** provides, overrides, warning.

## Left to the builder
Exact row and column widths, curve control points, and badge glyphs.
