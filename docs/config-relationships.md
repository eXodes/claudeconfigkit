# Config relationships

How the same thing set in several sources combines in Claude Code, one section per kind. This is the source for the rules table in `src/lib/relationships.ts`; Map and Effective read the table, and `tests/relationships.test.ts` fails when the two disagree.

Researched 2026-12-10 against `https://code.claude.com/docs/en`. Settings keys are modelled by `schema/claude-code-settings.schema.json`; this file covers how sources relate. File paths and write routes stay in `claude-config-reference.md`.

## Vocabulary

- **Source**: where an entry is defined. Rows below name them as the app's layers: `managed`, `project-local`, `project-shared`, `global`, `plugin`, `desktop`, plus `claude.ai` and `cli` (session flags, never on disk, never shown).
- **Mode**: how same-named or same-keyed entries from several sources combine.
  - `override`: one source applies, whole entry, no field merge.
  - `merge`: lists concatenate and dedupe; objects merge per key; scalars take the highest source.
  - `all`: every entry applies. Nothing is beaten.
  - `namespaced`: a plugin entry is prefixed with its plugin name, so it never collides.
- **Order lines** below read highest first and name only layers that sit on disk (`managed`, `project-local`, `project-shared`, `global`, `plugin`, `claude.ai`). They are parsed by the test: keep the format `Order: a > b > c`. A kind whose mode is `all` has a `Load:` line (load order, lowest rank last) instead, because nothing is beaten.
- **Cli, Namespaced and Also fire lines** are notes, not parsed. `cli` (session flags) is never on disk and never drawn on Map.
- **Kinds** here are relationship kinds, one per section. The scanner's `Kind` maps onto them: `setting` to Settings, `memory` to Memory, `mcp` to MCP servers, `plugin` to Plugins, `skill` to Skills, `agent` to Subagents, `command` to Commands, `hook` to Hooks. Output styles have no scanner kind and are documented only.

## Settings

Order: managed > project-local > project-shared > global
Mode: merge
Cli: `--settings` sits between managed and project-local.

- Scalars: the highest source that sets the key wins.
- Lists (`permissions.allow` and the like): concatenated and deduplicated across files.
- Taken whole from the highest source, no merge: `fallbackModel`, `modelPicker` (counts only managed, `--settings`, user; project and local ignored), `availableModels` when managed sets it (applied as-is), restriction allowlists under managed.
- Strictest wins even from a lower source: `disableClaudeAiConnectors`, `permissions.blockReadsOutsideWorkingDirectories`, `permissions.blockWritesOutsideWorkingDirectories`, `permissions.denyInsteadOfPrompting`, `crossSessionInbound`, `maxEffortLevel` (lowest cap).
- Never applies from a repository file: keys scoped `User`, `User or managed`, `Managed`, `Global config`; `permissions.defaultMode` values `auto` and `bypassPermissions`.
- Trust-gated until the folder is trusted: `permissions.allow`, `permissions.additionalDirectories`, `extraKnownMarketplaces`, most `env` values, `enabledMcpjsonServers`, `enableAllProjectMcpServers`. `deny` and `ask` apply at once.
- Not a source: environment variables. Decided per key pair (see `claude-config-reference.md` section 2).
- Desktop: `claude_desktop_config.json` is a separate app's file; its keys do not combine with Claude Code settings.

Sources: `/settings` (precedence, lists merge), `/managed-settings` (how Claude Code combines managed sources), `/model-config` (merge behavior).

## Memory (CLAUDE.md, CLAUDE.local.md, rules)

Load: managed > global > project-shared > project-local
Mode: all
Load order, not rank: managed policy, then user, then project (walking from the highest directory down to the working directory), then `CLAUDE.local.md` last within each directory. Nothing is beaten, so there is no `Order:` line.

- Nothing overrides. All discovered files are concatenated into context, broadest scope first, so the most specific is read last.
- When instructions conflict, Claude may follow either one. There is no hard precedence rule. The doc therefore shows memory as a stack in load order, with no beaten entries.
- Managed policy `CLAUDE.md` cannot be excluded. `claudeMdExcludes` skips user, project and local files (arrays merge across scopes).
- Subdirectory `CLAUDE.md` files load on demand, not at launch.
- Auto memory (`~/.claude/projects/<project>/memory/MEMORY.md`) is a separate stack: first 200 lines or 25KB load at start.

Sources: `/memory` (how CLAUDE.md files load), `/features-overview` (precedence among features), `/settings-reference#claudemdexcludes`.

## MCP servers

Order: managed > project-local > project-shared > global > plugin > claude.ai
Mode: override

- Same name: one server applies, the whole entry from the highest source; fields are not merged.
- Duplicates across local, project and user match by name. Plugins and connectors match by endpoint (same URL or command as an enabled server above counts as a duplicate).
- Map does not detect endpoint duplicates, so plugin servers (named `plugin:<plugin>:<server>`) and claude.ai connectors never beat or lose to a same-name server; each is its own entry.
- URL spellings equal when they differ only in scheme or host case, default port, or a trailing slash.
- `managedMcpServers` ranks above all of these (v2.1.259+).
- claude.ai connectors outrank plugin servers in `claude -p`, Agent SDK and VS Code sessions.
- Local scope lives in `~/.claude.json` under `projects[<path>]`, project in `.mcp.json`, user at top level of `~/.claude.json`. Local maps to the app's `project-local` layer and carries the project; user maps to `global`.
- Opt-out is per project and per server, not per source: `disabledMcpServers` / `enabledMcpServers` in `~/.claude.json`; `.mcp.json` servers use `enabledMcpjsonServers`, `disabledMcpjsonServers`, `enableAllProjectMcpServers` in settings.
- Desktop: `claude_desktop_config.json` `mcpServers` belong to Claude Desktop and do not combine with Claude Code's. A Desktop server and a Code server of the same name are two servers, one per app.
- Desktop has its own order, highest first: `managedMcpServers` (admin), organization plugins, then user extensions and local servers. A user's local server whose name matches or resembles a managed one (`Acme-Tools` and `acme_tools`, `acme` and `acme (prod)`) stays off and shows as "Replaced by organization's server" (Desktop v6.28899.2).
- Desktop extensions (`.mcpb`) load only when `isDesktopExtensionEnabled` is true; the default is `false`. An admin allowlist can turn an installed extension off ("Not allowed in your current organization").
- A Code session started from Desktop also loads Claude Code's own config (`~/.claude.json`, `.mcp.json`) and applies Desktop's managed policy.

Sources: `/mcp` (scope hierarchy and precedence, installation scopes), `/features-overview`.

## Plugins

Order: managed > project-local > project-shared > global
Mode: override
Cli: `--settings` sits between managed and project-local.

- `enabledPlugins` merges key by key per plugin id: the value from the highest source that mentions the id applies. Local `false` beats project `true`; managed `true` force-enables and `false` blocks.
- Six sources, lowest to highest: `--add-dir` files, user, project, local, `--settings`, managed.
- Install scope is where the entry is written: user in `~/.claude/settings.json`, project in `.claude/settings.json`, local in `.claude/settings.local.json`.
- Project scope enables for the team but each person still installs on their machine; declared is not fetched.
- A plugin whose author set `defaultEnabled: false` is installed but off until turned on.
- Two enabled plugins sharing a name register only one set of `hooks/hooks.json` hooks.

Sources: `/plugins/install` (choose an install scope), `/plugins/overview`, `/plugins/loading`, `/plugins/cli-reference`.

## Skills

Order: managed > global > project-shared
Mode: override
Namespaced: plugin skills load beside these as `/plugin:skill` and never clash with them.

- Same name in enterprise, personal, project: enterprise over personal over project. This is the reverse of subagents.
- A skill beats a same-named file in `.claude/commands/`.
- A project skill replaces a bundled skill or built-in command of the same name (aliases keep running the built-in).
- Plugin skills never collide: they are `/plugin-name:skill-name`. `skillOverrides` does not apply to them.
- Project-root and nested skills both load.
- `--add-dir` skills lose to enterprise, personal and project; the first added directory wins among added directories; the loser runs under a prefixed name.
- `--add-dir` loads skills, commands and subagents (`permissions.additionalDirectories` in settings does not). Skills: an enterprise, personal or project skill beats an added-directory skill, which runs under a prefix (`/cli:verify`); the first added directory wins among added ones. Commands: your project's wins over an added directory's. CLAUDE.md and rules load from added directories only with `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1`.
- Reserved: a folder named `synced` (case-insensitive) and names starting `anthropic-skills` are skipped.
- Off switches: `skillOverrides` (`on`, `name-only`, `user-invocable-only`, `off`), frontmatter `disable-model-invocation` / `user-invocable`, deny rule `Skill(name)`.

Sources: `/skills` (where skills live, resolve skills that share a name), `/features-overview`.

## Subagents

Order: managed > project-shared > global > plugin
Mode: override
Cli: `--agents` sits between managed and project-shared.

- Same name: the higher priority wins. Priority table: managed settings (1), `--agents` flag (2), `.claude/agents/` (3), `~/.claude/agents/` (4), plugin `agents/` (5).
- Among nested project directories, the one closest to the working directory wins.
- Project over personal, the reverse of skills.
- A plugin subagent keeps its scoped id (`my-plugin:review:security`) but still ranks lowest for a plain name clash. Plugin subagents ignore `hooks`, `mcpServers`, `permissionMode` frontmatter.
- No documented off switch; identity comes only from the `name` field.

Sources: `/sub-agents` (choose the subagent scope), `/features-overview`.

## Commands

Order: managed > global > project-shared
Mode: override
Namespaced: plugin commands, as for skills.

- Same rules as skills: a command file at `.claude/commands/deploy.md` creates `/deploy` and a same-named skill wins over it.
- Plugin commands are namespaced the same way as plugin skills.

Sources: `/skills` (command files).

## Hooks

Load: managed > project-local > project-shared > global
Mode: all
Also fire: plugin `hooks/hooks.json` while enabled, skill and subagent frontmatter while that component runs.

- Entries merge across settings levels; they never replace each other. User, project and local add hooks without removing managed ones.
- Dedupe is per source kind. The same handler in more than one settings file runs once. A plugin's or skill's copy of the same handler stays separate, so an identical command in settings and in a plugin runs twice. Intended: plugins share `${CLAUDE_PLUGIN_ROOT}` templates that resolve to different files, so collapsing across plugins would drop hooks. Command hooks key on command and args, HTTP hooks on URL.
- `disableAllHooks` is read after settings precedence, so a project file can override the user's value. It cannot disable managed hooks from outside managed settings.
- `allowManagedHooksOnly` (managed) blocks user, project, local and plugin hooks; hooks from plugins force-enabled in managed `enabledPlugins` are exempt.
- Hooks from settings, managed and plugins also run inside subagents.
- Because hooks never beat one another, they are a stack with no winner, like memory.

Sources: `/hooks` (hook locations, hooks in skills and agents), `/hooks-guide`, `/managed-settings`.

## Output styles

Order: project-shared > global
Mode: override

- Same name: the project's style wins over the user's.
- `outputStyle` in settings selects one; it follows settings precedence.

Sources: `/claude-directory` (output-styles entries).

## Not verified

Resolved by a second pass on 2026-12-10 (hooks, `--add-dir`, Desktop): see the Hooks, Skills and MCP sections. What stays open, so Map draws no winner for these:

- Subagent resolution when a managed copy sits beside a `--add-dir` copy. Skills are documented (enterprise, personal and project beat an added directory); subagents say only that added-directory agents load "alongside your project subagents".
- A Desktop local server and a Desktop extension with the same name, when neither is managed. Only the managed-over-user rule is documented.
- Where Desktop stores an extension's enabled state on disk (`isEnabled` in `Claude Extensions Settings/<id>.json` is third-party only).
- Claude.ai connector against plugin server order inside the Desktop Code tab. The MCP order (connectors below plugins, above them in `claude -p`, Agent SDK and VS Code) is documented for Claude Code only.
