# UI behaviour

How the main views order, link and act. `DESIGN.md` owns how things look; this file owns what they do. When a rule here has a visual side (a colour, a font, a size), `DESIGN.md` states it.

## Tree

### Rows

- A row shows its name, then its source or state as muted detail text: `global`, `plugin <name>`, `claude.ai`, `off`, `disabled`, `overridden`.
- In a section whose rows come from more than one source, every row carries a layer mark, and the mark says the source. A section with a single source shows no marks.
- Without a mark, a project-local row says `local` in its detail text. With a mark, the word leaves, since the mark carries it.
- A built-in or default plugin (not synced) shows the `G` mark, with detail text `built-in` or `default`.
- A row that is off, disabled or overridden shows its name struck through.

### Sort order

In a project, rows that are on come before rows that are off, disabled or overridden. Each half sorts by:

1. Source: managed, global, claude.ai, plugin, then the project's own.
2. Source word.
3. Name.

### Link targets

A row with something to open is a link to that item. A row with nothing to open is plain text.

- An inherited file or hook row opens the original.
- An MCP server, plugin or skill row opens the project's on/off state. Its inspector links to the server definition, the deciding `enabledPlugins` entry, or the skill's file.
- A plugin's skill, or a skill that lost a name clash, opens its file.

### Highlighting

Selecting an item highlights every copy of it in the tree. The tree opens and scrolls to the first copy only when no copy is already in view.

## Inspector

### Order

Top to bottom:

1. Name, badges and a one-line description.
2. Callouts.
3. One definition list: where the item lives, then what the kind adds.
4. Actions. Destructive actions come last; History and Ask Claude are pushed to the end.
5. The document text, as Markdown.
6. The raw value.
7. Extension settings.

### Contents

- The raw value is a closed `<details>` labelled "Raw value" when the definition list gained detail rows or there is document text. Otherwise it is an open "Value" block.
- A detail row's linked items wrap in one row.
- Env and header rows list names only, never values.

### State toggle

For a project's plugin, MCP server or skill, the inspector offers the opposite of its current state, for you only.

- A skill that is `name only` or `user only` says so in a badge and offers both states. Its inspector shows the skill's text.
- A checkbox above the buttons, "Apply to the whole project", is off by default and clears when another item opens. When checked, it offers both Enable and Disable and writes the committed `.claude/settings.json`.
- A callout says why a button is missing.
- A state that no project file can change has no checkbox.

## Tables

### Expandable row

Click the row, or its key button, to open a full-width panel under it. Links in the row keep their own action.

## Lists

### Rows with nothing to open

A finding row that opens an item responds to the pointer. A row with nothing to open does not.
