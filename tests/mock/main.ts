// The real app over an in-memory home folder, for looking at the UI: `npx vite`, then open /tests/mock/.
import { paths } from "../../src/lib/platform/paths";
import { app } from "../../src/lib/state.svelte";
import { APP, homeFiles } from "../fixtures/home";
import { fakeDesktop } from "../support/fake-desktop";
import { createMemoryHost } from "../support/memory-host";

const H = "/Users/exo";
const PLUGIN = `${H}/.claude/plugins/cache/acme/fmt/1.0.0`;
const j = (v: unknown) => JSON.stringify(v, null, 2) + "\n";

const host = createMemoryHost({
  ...homeFiles(),
  [`${PLUGIN}/.claude-plugin/plugin.json`]: j({
    name: "fmt",
    version: "1.0.0",
    description: "Formats and lints every file Claude edits, using the formatter the project already has.",
    author: { name: "Acme Tools" },
  }),
  [`${H}/.claude/plugins/installed_plugins.json`]: j({
    version: 2,
    plugins: { "fmt@acme": [{ scope: "user", installPath: PLUGIN, version: "1.0.0" }], "old@acme": [{ scope: "user", installPath: `${PLUGIN}/../../old`, version: "1.0.0" }] },
  }),
  [`${H}/.claude/plugins/synced/acct/notes/.claude-plugin/plugin.json`]: j({ name: "notes", description: "Synced from claude.ai." }),
  [`${APP}/.mcp.json`]: j({
    mcpServers: {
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
  [`${paths(H).appData}/prefs.json`]: j({ projects: [APP] }),
});

const { desktop } = fakeDesktop(host);
Object.assign(window, { claude: { use: async (name: string) => (name === "desktop" ? desktop : null) }, mockApp: app });
await import("../../src/main");
