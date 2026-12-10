# UI behaviour

How the main views order, link and act. `DESIGN.md` owns how things look; this file owns what they do. When a rule here has a visual side (a colour, a font, a size), `DESIGN.md` states it.

## Tree

### Rows

- A row shows its name, then its source or state as muted detail text: `global`, `plugin <name>`, `claude.ai`, `off`, `disabled`, `overridden`.
- In a section whose rows come from more than one source, every row carries a layer mark, and the mark says the source. A section with a single source shows no marks.
- Without a mark, a project-local row says `local` in its detail text. With a mark, the word leaves, since the mark carries it.
- A built-in or default plugin (not synced) shows the Global mark, with detail text `built-in` or `default`.
- A row that is off, disabled or overridden shows its name struck through.

### Sort order

In a project, rows that are on come before rows that are off, disabled or overridden. Each half sorts by:

1. Source: managed, global, claude.ai, plugin, then the project's own.
2. Source word.
3. Name.

### Link targets

A row with something to open is a link to that item. A row with nothing to open is plain text.

- An inherited file or hook row opens the original.
- An MCP server, plugin or skill row in a project opens the project's on/off state. Its inspector links to the server definition, the deciding `enabledPlugins` entry, or the skill's file.
- A Global plugin row, `claude.ai` and `built-in` ones included, opens that plugin's user-level on/off state.
- A plugin's skill, or a skill that lost a name clash, opens its file.

### Highlighting

Selecting an item highlights every copy of it in the tree. The tree opens and scrolls to the first copy only when no copy is already in view.

## Inspector

### Order

Top to bottom:

1. Name, badges and a one-line description.
2. Callouts.
3. Layers, for a project setting (below).
4. One definition list: where the item lives, then what the kind adds. "Overridden by" links are part of it.
5. Actions. Destructive actions come last; History and Ask Claude are pushed to the end.
6. The document text, as Markdown.
7. The raw value.
8. Extension settings.

### Layers

Which layer sets a project setting, and which one applies. `layerRows()` in `src/lib/views/layers.ts` builds the rows.

- **Which items get it.** Only a Claude Code `setting` item of a project (Project or Project local). A global or Desktop setting, and every other kind (hooks, MCP servers, skills, commands, agents, plugins, state items), keeps its detail list and "Overridden by" links.
- **Rows and order.** Precedence order: Managed, Project local, Project, Global, then Claude Desktop. Managed, Project local, Project and Global always have a row; a layer that does not set the key says "not set". Desktop has a row only when it sets the key. Plugin-layer settings get no row.
- **Managed** counts any managed source, including `remote-settings.json`. When a managed value exists, Managed applies.
- **Override mode** (a single value): only the winning layer applies; every Claude Code layer it beat is beaten. A managed value beats them all.
- **Merge mode** (arrays and objects such as `permissions` and `env`) **and all mode** (hooks, memory): every contributing layer applies, none is beaten. Managed applies alongside them.
- **Desktop** is a separate app. Its row applies only when it is the winner: no Claude Code layer sets the key, and for a single value no managed policy does either. Otherwise it is neutral: it neither wins nor loses.
- **"applies"** follows the name of every row that applies. A beaten row is announced as overridden.
- **"not set"** stands in for the value of a layer that does not set the key.

### Contents

- The raw value is a closed `<details>` labelled "Raw value" when the definition list gained detail rows or there is document text. Otherwise it is an open "Value" block.
- A detail row's linked items wrap in one row.
- Env and header rows list names only, never values.

### State toggle

For a project's plugin, MCP server or skill, the inspector offers the opposite of its current state, for you only.

- A skill that is `name only` or `user only` says so in a badge and offers both states. Its inspector shows the skill's text.
- A checkbox above the buttons, "Apply to the whole project", is off by default and clears when another item opens. When checked, it offers both Enable and Disable and writes the committed `.claude/settings.json`.
- A callout says why a button is missing.
- A plugin's state under Global toggles at user scope and has no checkbox. Neither does a state that no project file can change.

## Effective

One row per key for the chosen project, with Desktop, Global, Project shared and Project local columns, then the Effective column. `cellState()` in `src/lib/views/effective.ts` gives each layer cell its state, by the same rules as the Inspector Layers section:

- **applies:** the layer wins the key, or contributes to a merged or all-mode value.
- **beaten:** a Claude Code layer that sets the key but lost to another layer or a managed policy.
- **neutral:** Desktop sets the key but is not the winner (a Claude Code layer or a managed policy also sets it).
- **empty:** the layer does not set the key; the cell shows a dash.

A cell's value links to its item. The Effective column is unchanged: the value that applies, or how many layers apply, plus flags and a managed-policy badge. There is no Managed column; the Inspector shows managed values.

## Tables

### Expandable row

Click the row, or its key button, to open a full-width panel under it. Links in the row keep their own action. On the Effective page the panel shows the full key, then one block of the value with each line marked by the layer that owns it. A managed policy's note stays below.

- **Merged values** (objects and lists): a key one layer sets belongs to that layer. Lists join, and an entry two layers share is one line owned by the higher layer. Where layers set one key to different values, the highest one wins and the beaten values sit struck directly above it, lowest layer first.
- **Single values:** the winner's lines, with the beaten values struck above them, lowest layer first.
- In both, a lower layer's value that equals the winning value is not repeated; every other beaten layer's value is shown struck, even when two beaten layers agree.
- **Hooks and memory** (every layer applies): each layer's lines in turn, lowest precedence first. Nothing is struck.
- **Desktop** is a separate app: its value is shown only when no Claude Code layer sets the key, and then Desktop owns it.
- **Managed policy** on a single value: every Claude Code layer's value is struck, and the managed value itself is not shown. Desktop is a separate app, so a Desktop value still shows, owned by Desktop. A key only a managed policy sets shows only the note.
- Each run of consecutive lines with one layer and state carries one layer mark, centred against the run, read as "Global, applies" or "Global, overridden".

## Lists

### Rows with nothing to open

A finding row that opens an item responds to the pointer. A row with nothing to open does not.
