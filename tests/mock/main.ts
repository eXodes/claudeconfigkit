// The real app over an in-memory home folder, for looking at the UI: `npx vite`, then open /tests/mock/.
import { paths } from "../../src/lib/platform/paths";
import { app } from "../../src/lib/state.svelte";
import { APP, homeFiles } from "../fixtures/home";
import { fakeDesktop } from "../support/fake-desktop";
import { createMemoryHost } from "../support/memory-host";

const H = "/Users/exo";
const PLUGIN = `${H}/.claude/plugins/cache/acme/fmt/1.0.0`;
const KIT = `${H}/.claude/plugins/cache/acme/kit/2.0.0`;
const KIT_SKILLS = ["review", "test", "bench", "docs", "changelog", "migrate", "audit", "profile", "i18n", "a11y", "seo", "triage"];
const SYNCED = `${H}/.claude/plugins/synced/acct/stripe-uuid`;
const j = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
const MANAGED = "/Library/Application Support/ClaudeCode/managed-settings.json";
const DESKTOP = `${H}/Library/Application Support/Claude/claude_desktop_config.json`;
const EMPTY = `${H}/work/empty`;
const GITHUB = { type: "http", url: "https://api.github.example/mcp" };
const home = homeFiles();
const read = (path: string) => JSON.parse(home[path]);
const claudeJson = read(`${H}/.claude.json`);
const desktopConfig = read(DESKTOP);

const host = createMemoryHost({
  ...home,
  // Layer cases for the Inspector Layers section and Effective cells:
  // `model` in global, project and project local, all struck under a managed `model`;
  // `outputStyle` in global and project local is a plain single-value override (local applies, global is struck);
  // `permissions` merges global, project and project local (local's `defaultMode` beats global's);
  // `cleanupPeriodDays` is managed, so it beats the project; a long `env` value truncates;
  // `database` is in Desktop and the project (Desktop neutral), `filesystem` only in Desktop.
  [MANAGED]: j({ ...read(MANAGED), cleanupPeriodDays: 30, model: "opus" }),
  [`${H}/.claude/settings.json`]: j({
    ...read(`${H}/.claude/settings.json`),
    outputStyle: "Explanatory",
    permissions: { allow: ["Agent", "Bash", "Edit", "Glob", "Grep", "LSP", "Read", "Skill", "WebFetch", "WebSearch", "Write", "Bash(npm run *)", "Read(~/notes/**)"], deny: ["Bash(rm -rf *)"], defaultMode: "default" },
    env: { FOO: "0", NODE_OPTIONS: "--max-old-space-size=8192 --enable-source-maps --trace-warnings --unhandled-rejections=strict" },
    enabledPlugins: { ...read(`${H}/.claude/settings.json`).enabledPlugins, "kit@acme": true },
  }),
  [`${APP}/.claude/settings.json`]: j({
    ...read(`${APP}/.claude/settings.json`),
    cleanupPeriodDays: 7,
    permissions: { allow: ["Bash(git diff *)"], deny: ["Read(.env)"] },
    enabledPlugins: { "fmt@acme": true },
  }),
  // `env` merges all three layers: `FOO` is beaten in global and project and wins in project local, and one value is a 200-character unbroken string;
  // `PreToolUse` hooks in global and project local run together (all mode, no single result).
  [`${APP}/.claude/settings.local.json`]: j({
    ...read(`${APP}/.claude/settings.local.json`),
    model: "haiku",
    outputStyle: "Learning",
    permissions: { allow: ["Bash(./scripts/audit.sh)"], defaultMode: "acceptEdits" },
    env: { FOO: "2", LONG_TOKEN: "x".repeat(200) },
    hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "./scripts/audit.sh" }] }] },
    enabledPlugins: { "fmt@acme": false },
  }),
  [DESKTOP]: j({
    ...desktopConfig,
    mcpServers: { ...desktopConfig.mcpServers, database: { command: "npx", args: ["-y", "@modelcontextprotocol/server-postgres"] } },
  }),
  // claude.ai connectors, a synced plugin and a synced skill, so every layer mark shows somewhere.
  // Map cases: MCP `github` in global, project and project local (local applies, two beaten);
  // `fmt@acme` on in the project and off in project local; `CLAUDE.md` in global and the project (all apply on Effective; Map does not draw memory);
  // the plugin's `deploy` skill beside the global one (namespaced, no clash); agent `reviewer` in global and the project;
  // a second project with nothing set.
  [`${H}/.claude.json`]: j({
    ...claudeJson,
    mcpServers: { ...claudeJson.mcpServers, github: GITHUB },
    projects: { ...claudeJson.projects, [APP]: { ...claudeJson.projects[APP], mcpServers: { ...claudeJson.projects[APP].mcpServers, github: GITHUB } } },
    claudeAiMcpEverConnected: ["claude.ai Gmail", "claude.ai Exa"],
    mcpNeedsAuthNoticed: ["claude.ai Exa"],
  }),
  [`${SYNCED}/.claude-plugin/plugin.json`]: j({ name: "stripe", description: "Payments from claude.ai." }),
  [`${SYNCED}/.mcp.json`]: j({ mcpServers: { stripe: { type: "http", url: "https://mcp.stripe.example" } } }),
  [`${SYNCED}/skills/pay/SKILL.md`]: "---\nname: pay\ndescription: Take a payment\n---\nbody\n",
  [`${H}/.claude/skills/synced/acct/pdf/SKILL.md`]: "---\nname: pdf\ndescription: Read and fill PDF files\n---\nbody\n",
  [`${APP}/.claude/skills/release/SKILL.md`]: "---\nname: release\ndescription: Cut a release of this app\n---\nbody\n",
  [`${PLUGIN}/.claude-plugin/plugin.json`]: j({
    name: "fmt",
    version: "1.0.0",
    description: "Formats and lints every file Claude edits, using the formatter the project already has.",
    author: { name: "Acme Tools" },
  }),
  [`${H}/.claude/plugins/installed_plugins.json`]: j({
    version: 2,
    plugins: {
      "fmt@acme": [{ scope: "user", installPath: PLUGIN, version: "1.0.0" }],
      "old@acme": [{ scope: "user", installPath: `${PLUGIN}/../../old`, version: "1.0.0" }],
      "kit@acme": [{ scope: "user", installPath: KIT, version: "2.0.0" }],
    },
  }),
  // Map case: `kit@acme` provides 12 skills, 3 hooks, 2 servers and an agent, so each column folds it into one row;
  // the project `reviewer` agent uses one of its skills and the `github` server.
  [`${KIT}/.claude-plugin/plugin.json`]: j({ name: "kit", version: "2.0.0", description: "A large toolkit of skills." }),
  ...Object.fromEntries(KIT_SKILLS.map((s) => [`${KIT}/skills/${s}/SKILL.md`, `---\nname: ${s}\ndescription: Kit ${s}\n---\nbody\n`])),
  [`${KIT}/hooks/hooks.json`]: j({
    hooks: {
      PostToolUse: [{ matcher: "Write", hooks: [{ type: "command", command: "kit check" }] }],
      UserPromptSubmit: [{ hooks: [{ type: "command", command: "kit context" }] }],
      SessionStart: [{ hooks: [{ type: "command", command: "kit warm" }] }],
    },
  }),
  // Map case: `fmt@acme` also runs a `SessionStart` hook, so that hook is shared by two plugins and stays on where only kit is on.
  [`${PLUGIN}/hooks/hooks.json`]: j({ hooks: { SessionStart: [{ hooks: [{ type: "command", command: "fmt warm" }] }] } }),
  [`${KIT}/.mcp.json`]: j({ mcpServers: { "kit-index": { command: "kit-index" }, "kit-search": { type: "http", url: "https://kit.example/mcp" } } }),
  [`${KIT}/agents/helper.md`]: "---\nname: helper\ndescription: Kit helper\n---\nbody\n",
  [`${H}/.claude/plugins/synced/acct/notes/.claude-plugin/plugin.json`]: j({ name: "notes", description: "Synced from claude.ai." }),
  [`${APP}/.mcp.json`]: j({
    mcpServers: {
      github: GITHUB,
      shared: { type: "http", url: "https://example.com/shared/a/very/long/path/that/has/to/wrap/inside/the/pane?api_key=mock123456", headers: { Authorization: "Bearer mock" } },
      database: { command: "npx", args: ["-y", "@modelcontextprotocol/server-postgres", "--api-key=mock123456"], env: { DATABASE_URL: "postgres://u:p@db/app", LOG_LEVEL: "debug" } },
    },
  }),
  [`${H}/.claude/skills/deploy/SKILL.md`]: [
    "---",
    "name: deploy",
    "description: Deploy the app to staging or production, with a pre-flight check and a rollback plan.",
    "allowed-tools:",
    "  - Bash",
    "  - Read",
    "model: sonnet",
    "apiKey: mock123456",
    "---",
    "# Deploy",
    "",
    "Run these steps **in order**. See [the runbook](https://example.com/runbook).",
    "",
    "1. Check the branch is `main`.",
    "2. Run the build:",
    "",
    "```sh",
    "npm run build && npm run deploy -- --env=staging --region=ap-southeast-1 --verbose",
    "```",
    "",
    "| Env | URL |",
    "| --- | --- |",
    "| staging | https://staging.example.com |",
  ].join("\n"),
  [`${PLUGIN}/skills/deploy/SKILL.md`]: "---\nname: deploy\ndescription: Deploy through the plugin's pipeline\n---\nbody\n",
  [`${APP}/.claude/agents/reviewer.md`]: "---\nname: reviewer\ndescription: Reviews this app\nskills:\n  - kit:review\nmcpServers:\n  - github\n---\nbody\n",
  [`${EMPTY}/README.md`]: "# Empty\n",
  [`${paths(H).appData}/prefs.json`]: j({ projects: [APP, EMPTY] }),
});

const { desktop } = fakeDesktop(host);
Object.assign(window, { claude: { use: async (name: string) => (name === "desktop" ? desktop : null) }, mockApp: app });
await import("../../src/main");
