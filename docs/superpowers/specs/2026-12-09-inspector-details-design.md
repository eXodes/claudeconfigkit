# Inspector: details for every kind

## Intent

Selecting an item on Home should explain it. Today most kinds show only a raw value:

- A project's plugin, server or skill state shows `{enabled, origin}`; the definition is a link away.
- An `enabledPlugins` entry shows `true`; what the plugin ships is never listed.
- Servers and hooks are raw JSON; skill, agent, command and memory text is plain.

## Goals

- Every kind shows structured details when it has any.
- The raw value stays one click away.
- A plugin shows its manifest (version, author, description) and links to what it ships.
- Details never show env or header values.

## Non-goals

- Editing from the details.
- New details for settings. They keep the schema description and the open value.
- Changing what the Raw block, the editor or Ask Claude show.
- Tabs or a new disclosure component.

## Anti-goals

- A details view that disagrees with the tree or the state toggle about which definition applies.

## Constraints

- `write.ts`, `actions.ts`, `history/`, `claude/` and `platform/host.ts` do not change. `redactText` is only imported.
- No new file reads: the manifest is already parsed during the scan.
- Text from config files renders through `Markdown.svelte` or text nodes, never `{@html}`.
- Existing tokens only.

## Approaches

| Approach | Trade-off |
|---|---|
| **Details first, raw collapsed (picked)** | One scrolling page, native `<details>`, no new widget |
| Tabs: Details / Raw | Less scrolling; needs a tab component and hides raw behind state |
| Details only | Smallest page; loses the quick look at the stored value |

## Design

### Order of the inspector

1. Name, badges, one-line description.
2. Callouts (error, lock, findings).
3. One definition list: File, Key, Project, Defined in, Custom variables, Provided by, Overridden by, then the kind's detail rows.
4. Apply-to-project checkbox, actions, add form, notice.
5. The document text, when the kind has one, rendered as Markdown.
6. The raw value: a closed `<details>` labelled "Raw value" when section 3 gained detail rows or section 5 exists; otherwise the open "Value" block of today.
7. Extension settings sources, as today.

The description is the setting's schema text, else the item's own `description` (frontmatter or manifest). It is not repeated as a row.

### Detail rows

A project server or skill state is described by what it points at (`definitionOf`). A plugin state is described by its plugin id, because a plugin on or off by default has no `enabledPlugins` entry; `definitionOf` still supplies its "Defined in" link (builder's call).

| Kind | Rows |
|---|---|
| plugin, plugin-state | Version, Author; then Skills, Agents, Commands, Hooks, MCP servers, each linking the items the plugin ships |
| mcp, mcp-state | Type (`type`, else `stdio` with a command, `http` with a URL), Command (with args), URL, Env (names), Headers (names); a connector says it is a claude.ai connector and whether it needs sign-in |
| hook | Event, Matcher, one row per entry: its command, prompt or URL, with the timeout |
| skill, skill-state, agent, command | Every frontmatter field except `name`, `description`, `hooks` and `mcpServers` (the last two can hold env and header values, so they stay in Raw value: builder's call); lists joined with commas |
| memory | none (document only) |
| extension | Version, Author from the manifest |
| setting | none |

Command and URL text passes through `redactText`, so an inline token shows as `‹redacted›` (builder's call, in the same spirit as masking env values).

A server or skill state whose definition is in no tracked file shows no rows and keeps today's value block.

### Plugin manifest

`Plugin` gains optional `version`, `description`, `author` (a string, or the `name` of an object). `buildModel` fills them from the `plugin.json` it already parses. A plugin with no install path, or no manifest, has none; its shipped items are still listed.

### Code shape

- `src/lib/views/details.ts`: a pure function from items, plugins and the selected item to `{ description?, rows, body? }`. It resolves states with `definitionOf`.
- `src/components/Inspector.svelte`: renders it.
- `DESIGN.md`: an Inspector entry under Components.

## Left to the builder

- Exact row spacing and how a long link list wraps.
