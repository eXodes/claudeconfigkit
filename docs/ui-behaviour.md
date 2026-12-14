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

Selecting an item highlights every copy of it in the tree. The tree opens and scrolls to the first copy only when no copy is already in view. Each highlighted copy carries `aria-current="true"`, so assistive tech hears which rows are the selection.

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

### Actions

What a button does while its action runs (enable, disable, add, remove, install):

- The acted-on button keeps its place, reads a progressive verb (Disabling…, Removing…) and shows a spinner before it. Every action button is disabled until the action ends.
- The previous result notice clears when the action starts. The result notice (done, or the error) shows when it ends, whether it worked, failed or threw.
- A screen reader hears "Applying change…" while it runs. There is no progress bar or callout, since the work has no measurable progress.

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

## Map

A graph of which source supplies each entry. The rules behind it are in `docs/config-relationships.md`; `src/lib/views/relations.ts` applies them and `src/lib/views/graph.ts` turns the result into nodes and edges. Looks are in `DESIGN.md`.

### Columns

- **Sources:** one node per layer that defines something: Managed, Project local, Project, Global, Plugin, claude.ai and Claude Desktop. Sorted by rank (the MCP order, shown as 1, 2, 3 on the node), then by name. Claude Desktop has no rank and sorts last.
- **One column per kind**, in this order: Plugins, Hooks, MCP servers, Skills and commands, Agents. Commands sit in Skills. A kind with no entries has no column.
- **Hooks are drawn, settings keys and memory files are not.** There is no Settings or Memory column; Effective shows both.
- **Order inside a column:** by the mean row of the entry's sources, so entries line up with their sources; ties by name. An entry with no source, such as a member of an open plugin, follows the row of the node it hangs off, so it sits near its plugin.

### Plugin contents

- What a plugin provides (hooks, servers, skills, commands, agents) is folded into one row per column, labelled like `<plugin> · 3 skills`, joined to the plugin node by `provides` edges.
- Opening or closing a plugin is animated on the `slow` step: what it provides grows out of the plugin's folded row in its own column and folds back into that row, and the other rows glide to their new places. The node you clicked stays where it was in the view; the map scrolls with the move instead of shifting under the pointer. Filtering and resizing glide the same way, and the first draw fans the nodes out from their sources. The nodes are staggered, each starting a little later the further right and down it sits, over two `slow` steps. Within a column, what is off sinks below what is on. What a plugin provides sorts by its plugin, so an opened plugin's members take the place of its folded row and no other row changes order. Reduced motion makes all of it instant.
- Selecting the plugin, a folded row or one of its members opens that plugin into its members. Selecting another node, the same node again, or pressing Escape closes it. Only one plugin is open at a time.
- Map has no Plugin source: plugins come from every layer, so a plugin node takes its source from the settings layer that enables it, and what a plugin provides links to the plugin, never to a source. An agent that a project agent beats is beaten by its plugin.
- Plugins synced from claude.ai (`@synced`) come from claude.ai: their plugin node and folded rows carry the claude.ai mark and load from the claude.ai source.
- A plugin installed only for other projects (project or local scope) is not drawn when one project is selected, nor is anything it provides. It shows under All projects and under the projects it is installed for.
- Two plugins can share a name when they come from different marketplaces (one installed, one synced from claude.ai). Each stays its own plugin: its skills, commands and servers fold into its own rows, and when the names clash the label carries the marketplace, like `superpowers (synced) · 14 skills`. An agent that names a skill both plugins provide gets a `uses` edge from each row. A hook or agent that both ship is named the same in both, so it stays one shared row with a `provides` edge from each plugin.
- An entry that also has another source (a plugin agent with the same name as a project agent) is not folded.
- A hook that two or more plugins provide (hooks are named only by event and matcher) has no single owner. It is not folded: it stays its own row, linked only to the plugins that provide it (a `provides` edge from each) and to any other source that defines it, and each plugin's Provides count includes it. It is on while any of those plugins is on.
- Agents show the skills and MCP servers named in their frontmatter (`skills`, and string entries of `mcpServers`) as dotted `uses` edges. Plugin agents ignore `mcpServers`.

### Edges and winners

- **Applies:** from the winning source, in its hue. One per entry.
- **Beaten:** dashed grey, from a source that sets the entry but lost. The entry shows `+N` for N beaten sources. A source that is off draws nothing.
- **Loads:** thin solid lines from every source, for a kind where nothing is beaten: hooks. The entry has no winner and is hollow.
- **Provides and uses:** a plugin node has a solid `provides` edge, in the plugin hue, to what it provides; an agent has a dotted `uses` edge from each skill and server it names.
- **Override kinds** (MCP servers, plugins, skills, agents, commands): the highest source that is not off wins, by the order in `docs/config-relationships.md`.
- **Entries without a winner:** any entry a project defines when All projects is chosen. Settings keys with no single winner are not drawn; Effective shows them with every layer applying.
- **Namespaced plugin entries** (`plugin:name`) never meet another source, so they have no beaten edges.
- **Plugin servers and claude.ai connectors** are their own entries (`plugin:<plugin>:<server>` and the connector's name). Claude Code matches them by endpoint, which Map does not compare, so they never beat or lose to a same-name server.
- **Claude Desktop** loads its own MCP servers into their own entries, apart from a Claude Code server of the same name. Its node draws loads edges only and takes no part in who wins.
- **Off entries** (a disabled plugin, a server disabled in the project) keep their winner chip but are hollow, struck through and tagged `off`; the detail line gives the reason.

### All projects and one project

- **All projects** shows every visible project. Each project gets its own Project and Project local node, labelled `Project · name` (only in All projects; with one project chosen the label is the layer alone). Which entry applies depends on the project, so an entry a project defines has no winner; the detail line says "Pick a project to see which applies".
- **One project** shows that project's nodes and the Global, Managed and other sources that reach it. Winners are resolved for that project. "Show disabled" (on by default) hides off entries when cleared. The checkbox appears only with a project chosen.
- A hidden project, and a plugin installed only in hidden projects, are left out, including from "Open on Home".
- Changing the project clears the selection and returns the map to 100%.

### Selection and highlight

- Hover or focus a node to highlight it with everything linked to it, up and down the edges; the rest fades. Click, Enter or Space pins the node. Click it again, click empty space or press Escape to clear.
- The detail line above the map names the node, which layers apply, which it beats, which it loads from, the off reason, what a plugin or a folded row provides ("Provides 3 skills, 1 server", counted with the plugin open), the skills and servers an agent uses ("Uses a, b", from its frontmatter; none on a folded row), the rule in one sentence, and an "Open on Home" link for a pinned entry. It reserves two lines, so the map does not shift.
- Node labels cut first; the full name is in the node's tooltip and the detail line.
- Search dims nodes whose name does not match, keeping their linked nodes lit. "Conflicts only" lights entries that have a beaten source. With neither a match nor a conflict the page says "No match" or "No conflicts". With no nodes at all it says "Nothing to show for this selection." Search and the filters clear the pinned node.

### Kind filter

The Kind select keeps one column and the sources that feed it. It lists only kinds that have entries. When the chosen kind has no column for the current project, it falls back to All kinds and comes back once the column does. Changing it clears the selection.

### Zoom and pan

- **Range:** 50% to 200%, in steps of 10%.
- **Fit:** the largest zoom between 50% and 100% at which the whole graph fits the box. A very large graph does not fully fit at 50% and scrolls. Fit scrolls to the top left.
- **Default:** the map opens at 100% and returns to 100% on a project change. It never fits on its own, not when the box is resized either. Fit runs only from its button.
- **Reset:** the percentage button and `0` set 100%.
- **Controls:** `−`, the percentage, `+` and `Fit`, in the toolbar. Only `−` and `+` disable, at 50% and 200%.
- **Wheel and pinch:** hold Ctrl or Cmd and scroll, or pinch on a trackpad, to zoom one step per 50 units of scroll. The point under the pointer stays put. A plain wheel scrolls.
- **Keys:** with the graph box focused, `+` or `=` zooms in, `-` zooms out and `0` resets to 100%. Escape clears the pinned node.
- **Pan:** scroll the box; the map has no drag.

## Proposals

While Claude is still answering, Apply selected and Discard rest stay disabled, with the line "More changes may still arrive." under them, because new proposals arrive ticked. Select all, Select none and each card's Discard stay usable. Applies to Ask Claude and Quick change.

## Lists

### Rows with nothing to open

A finding row that opens an item responds to the pointer. A row with nothing to open does not.
