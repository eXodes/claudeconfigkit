# ClaudeConfigKit

[![CI](https://github.com/eXodes/claudeconfigkit/actions/workflows/ci.yml/badge.svg)](https://github.com/eXodes/claudeconfigkit/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/eXodes/claudeconfigkit)](https://github.com/eXodes/claudeconfigkit/releases/latest)
![Bundle size](https://img.shields.io/badge/bundle-400%20kB%20(129%20kB%20gzip)-blue)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

See, edit, check and version every Claude Code and Claude Desktop config on your Mac, in one desktop app.

![ClaudeConfigKit home view](docs/screenshot.png)

## Features

- **Home**: every config item in a layered tree (Desktop, Global, Managed, Plugins, each project) with an inspector that shows the source file, key, description and what overrides it.
- **Map**: a zoomable graph of which source applies for each hook, MCP server, plugin, skill and agent, with the beaten sources and the rule behind each.
- **Effective**: what each layer sets for a project and what Claude Code applies.
- **Timeline / time machine**: every change, including edits made outside the app, with diff, undo and restore to any point.
- **Ask Claude**: ask for reviews or edits in plain language; secrets are redacted before anything reaches Claude and every proposal is applied as a diff you approve.
- **Preferences**: forms for Claude Code settings (driven by the official settings schema), agent models, tracked projects and app options.
- **Local checks**: invalid JSON, missing hook scripts, duplicate MCP servers, shadowed, unknown and deprecated settings, unused plugins.
- **Actions**: enable, disable, add and remove plugins and MCP servers; enable, disable and remove skills; remove agents and commands; turn skills, plugins, MCP servers and claude.ai connectors on or off per project.

## Install

ClaudeConfigKit ships as one file that you publish as a Claude artifact in your own account.

You need macOS (Windows is planned), the Claude desktop app and Claude Code. Building (a fork without releases, preview, development) also needs Node 22.

The installed app also runs the `claude` command. It asks your login shell (`command -v claude`), then tries `~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin` and `~/.claude/local`. Without it:

- You cannot add or remove MCP servers, or install and uninstall plugins.
- You cannot enable or disable a plugin, except with "Apply to the whole project".
- The plugin list is read from files, so built-in plugins are missing.

1. Clone or fork this repo. To build, also run `npm ci`.
2. In Claude Code, from the repo, run:

   ```text
   /publish-artifact
   ```

3. Open the link it prints, choose **Install as app**, and allow full access. ClaudeConfigKit needs it to read and write your config files.

Live publishes the latest release of your `origin` repo, or builds its latest release commit on `main` if it has none (a fork, for example). It never publishes your local changes. To try your own changes, use `/publish-artifact preview`, which publishes a separate "Preview ClaudeConfigKit" artifact.

To target a specific artifact, pass the id or link of an artifact you own: `/publish-artifact https://claude.ai/artifact/<id>`.

No clone or fork? Paste this into Claude Code:

```text
Download https://github.com/eXodes/claudeconfigkit/releases/latest/download/index.html and publish it as an artifact titled "ClaudeConfigKit" in my account, updating my existing one if there is one. Then declare its `desktop` and `sample` capabilities.
```

### Keep it updated

Run `/publish-artifact` again, or paste the prompt again. The skill does nothing if your artifact is already newer. A fork gets new versions once you sync its `main` with upstream.

To automate it, create a Claude Code scheduled task that runs `/publish-artifact` daily. This ships new releases of a full-access app into your account without you reviewing them first.

## What it reads and writes

| Path | Read | Write |
| --- | --- | --- |
| `~/.claude/` (settings, `CLAUDE.md`, agents, commands, skills, installed plugins) | yes | yes, except `settings.local.json`, `remote-settings.json` and `skills/synced/` (claude.ai skills) |
| `~/.claude.json` | listed key paths only: `mcpServers`, global config keys, and per tracked project `mcpServers`, `enabledMcpServers`, `disabledMcpServers`, `hasTrustDialogAccepted` | `mcpServers` through the `claude mcp` CLI; `projects[path].enabledMcpServers` / `disabledMcpServers` through the MCP toggle only |
| `<project>/.claude/` (settings, agents, commands, skills), `CLAUDE.md`, `CLAUDE.local.md` | yes | yes |
| `<project>/.mcp.json` | yes | through the `claude mcp` CLI |
| `~/Library/Application Support/Claude/` (`claude_desktop_config.json`, extensions) | `mcpServers` and extensions | `mcpServers` only; extensions are read-only |
| `/Library/Application Support/ClaudeCode/` (managed policy) | yes | never |

App data (history, preferences, disabled Desktop servers) lives in `~/Library/Application Support/ClaudeConfigKit`.

## Safety model

- **One write path.** Every write to your files goes through `src/lib/write.ts`: re-read, check the value has not changed on disk, patch only the target key, write to a temp file and rename.
- **Trash only.** Removing a file moves it to the Trash. Nothing is deleted outright.
- **History and undo.** Every change, by you, Claude or another tool, is recorded with before and after content, so any change can be undone or restored.
- **Redaction before Claude.** Keys, tokens, env values and headers are replaced with a placeholder before anything is sent to Claude, and a proposal cannot set or reveal a secret.
- **No remote code.** The app is a single self-contained HTML file with no external scripts, styles or images.

## Known limitations

- Claude Code MCP servers are toggled per project through the `~/.claude.json` enabled and disabled arrays, only for projects that already have an entry there (open the project in Claude Code once first). `.mcp.json` servers are toggled in the project's `.claude/settings.local.json` instead.
- Ticking "Apply to the whole project" writes the project's committed `.claude/settings.json` instead: `enabledPlugins` for plugins, `enabledMcpjsonServers` / `disabledMcpjsonServers` for `.mcp.json` servers, `deniedMcpServers` for other servers, `skillOverrides` for skills. Your own settings are left alone, and the app says when one still overrides. The home folder and managed states have no checkbox.
- Skills are turned on or off through `skillOverrides` in the project's `.claude/settings.local.json`. Plugin skills cannot be toggled. A claude.ai skill opened from Global is toggled in `~/.claude/settings.json`.
- A server named in `deniedMcpServers` shows as off. Only `serverName` entries are read; `serverCommand` and `serverUrl` entries are ignored.
- Turning a plugin on or off for one project runs `claude plugin enable` or `disable --scope local`, so it needs the `claude` binary. The home folder has no per-project toggle. A plugin required on claude.ai still shows the button; the command's refusal is shown instead.
- A claude.ai connector that `~/.claude.json` does not record as ever connected appears only in projects where it has been toggled in `/mcp`.
- A running Claude Code session can overwrite changes ClaudeConfigKit makes to `~/.claude.json`.
- A crash during a write may lose one history entry.
- The probe for the `claude` binary relies on a timeout backstop.
- A killed `claude` command is reported as a timeout.

## Development

Changes follow the [superpowers](https://github.com/obra/superpowers) workflow described in [CLAUDE.md](CLAUDE.md). The repo enables the plugin for Claude Code, but each contributor installs it once:

```sh
claude plugin install superpowers@claude-plugins-official --scope project
```

The repo also enables the official [Svelte plugin](https://svelte.dev/docs/ai/claude-plugin) (Svelte MCP server, Svelte 5 skills and a `.svelte` editing agent). Claude Code offers to install it when you trust the repo. If you skipped the prompt, run:

```sh
claude plugin marketplace add sveltejs/ai-tools
claude plugin install svelte@svelte --scope project
```

Its language server needs `svelteserver` on your PATH (`npm i -g svelte-language-server`); the rest works without it.

```sh
npm ci
npm run check       # svelte-check, 0 errors and warnings
npx vitest run      # unit tests
npx vite build      # writes dist/index.html
npx playwright test # end-to-end tests in Chromium against the mock page
npm run gen:schema  # regenerate src/lib/schema/settings-meta.json from schema/
```

Layout of `src/lib`:

| Folder | What it holds |
| --- | --- |
| `scan/` | finding tracked files and building the item model |
| `checks/` | local checks |
| `history/` | history store, drift detection, diff, undo and restore |
| `claude/` | Ask Claude tools and redaction |
| `schema/` | settings metadata generated from the official schema |
| `views/` | pure view models for tree, graph, effective, timeline and preferences |
| `json/` | key-path get, set and format-preserving stringify |
| `platform/` | host abstraction over the desktop runtime, paths and the `claude` binary |

Top-level files in `src/lib` hold app state (`state.svelte.ts`), the safe write path (`write.ts`), actions (`actions.ts`) and preferences (`prefs.ts`). Pages are in `src/pages`, shared components in `src/components`.

## Docs

- [Design specs](docs/superpowers/specs/): one file per feature, named `YYYY-MM-DD-<topic>-design.md`
- [Implementation plans](docs/superpowers/plans/): step-by-step build plans, named `YYYY-MM-DD-<topic>.md`
- [Claude config reference](docs/claude-config-reference.md)

## License

[MIT](LICENSE)
