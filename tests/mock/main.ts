// The real app over an in-memory home folder, for looking at the UI: `npx vite`, then open /tests/mock/.
// URL parameters pick another starting state: install, access, home=fresh, fail=boot|window, sample=none, delay (ms).
import { paths } from "../../src/lib/platform/paths";
import { app } from "../../src/lib/state.svelte";
import { APP, EMPTY, H, homeFiles, KIT, PLUGIN, SYNCED } from "../fixtures/home";
import type { Sample, SampleMessage, SampleOptions } from "../../src/lib/platform/claude";
import { CLAUDE_PROBE } from "../../src/lib/platform/claude-bin";
import { fakeCli } from "../support/fake-cli";
import { fakeDesktop, type FakeOpts } from "../support/fake-desktop";
import { createMemoryHost } from "../support/memory-host";

const params = new URLSearchParams(location.search);
// Any other parameter starts from a clean home: no seeded history and no exec override.
const isDefault = [...params.keys()].every((k) => k === "delay" || k === "sample");
const delay = Number(params.get("delay") ?? 2000);
const install = params.get("install") as FakeOpts["install"] | null;

const KIT_SKILLS = ["review", "test", "bench", "docs", "changelog", "migrate", "audit", "profile", "i18n", "a11y", "seo", "triage"];
const j = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
const MANAGED = "/Library/Application Support/ClaudeCode/managed-settings.json";
const DESKTOP = `${H}/Library/Application Support/Claude/claude_desktop_config.json`;
const GITHUB = { type: "http", url: "https://api.github.example/mcp" };
const home = homeFiles();
const read = (path: string) => JSON.parse(home[path]);
const claudeJson = read(`${H}/.claude.json`);
const desktopConfig = read(DESKTOP);

const host = createMemoryHost({
  ...home,
  // Findings: an unknown setting with a very long name in global, an unknown one in project local, and a `~/.claude.json` key in the project settings file.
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
    someVeryLongUnknownSettingNameInTheGlobalLayerThatKeepsGoingPastTheRow: true,
    permissions: { allow: ["Agent", "Bash", "Edit", "Glob", "Grep", "LSP", "Read", "Skill", "WebFetch", "WebSearch", "Write", "Bash(npm run *)", "Read(~/notes/**)"], deny: ["Bash(rm -rf *)"], defaultMode: "default" },
    env: { FOO: "0", NODE_OPTIONS: "--max-old-space-size=8192 --enable-source-maps --trace-warnings --unhandled-rejections=strict" },
    enabledPlugins: { ...read(`${H}/.claude/settings.json`).enabledPlugins, "kit@acme": true },
  }),
  [`${APP}/.claude/settings.json`]: j({
    ...read(`${APP}/.claude/settings.json`),
    cleanupPeriodDays: 7,
    autoConnectIde: true,
    permissions: { allow: ["Bash(git diff *)"], deny: ["Read(.env)"] },
    enabledPlugins: { "fmt@acme": true, "extra@acme": true },
  }),
  // `env` merges all three layers: `FOO` is beaten in global and project and wins in project local, and one value is a 200-character unbroken string;
  // `PreToolUse` hooks in global and project local run together (all mode, no single result).
  [`${APP}/.claude/settings.local.json`]: j({
    ...read(`${APP}/.claude/settings.local.json`),
    model: "haiku",
    outputStyle: "Learning",
    projectLocalExperiment: 1,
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

// Ask: a fake `sample` that runs the real tools, so the tool lines and proposal cards are the app's own.
// The first turn reads an item, fails on a missing one, lists findings and proposes three changes; later turns answer in text.
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let asked = 0;
const sample: Sample = async (_input: string | SampleMessage[], o: SampleOptions = {}) => {
  let text = "";
  const live = () => {
    if (o.signal?.aborted) throw new DOMException("Stopped", "AbortError");
  };
  const say = async (more: string) => {
    for (const w of more.match(/\S+\s*/g) ?? []) {
      live();
      text += w;
      o.onText?.({ text, delta: w });
      await wait(25);
    }
  };
  const call = async (name: string, i: unknown) => {
    live();
    try {
      await o.tools?.find((t) => t.name === name)?.execute(i);
    } catch {}
    await wait(300);
  };
  const find = (name: string, layer: string) => app.items.find((i) => i.name === name && i.layer === layer)?.id;
  if (asked++ === 0) {
    await say("Looking at your **model** setting first.\n\n");
    await call("read_item", { item_id: find("model", "global") });
    await call("read_item", { item_id: "gone-item-id" });
    await call("list_findings", {});
    await say("The global `model` is beaten by the managed one, and two settings can be tidied. Three changes:\n");
    await call("propose_change", { item_id: find("model", "global"), new_value: "opus", reason: "Match the managed model" });
    await call("propose_change", { item_id: find("outputStyle", "global"), new_value: "Learning", reason: "Same style as the project" });
    await call("propose_change", { item_id: find("cleanupPeriodDays", "project-shared"), new_value: 30, reason: "Keep history longer" });
    // A key that does not exist yet (a card with no item), and a file that is not tracked (refused, shown as a callout).
    await call("propose_change", { file: `${APP}/.claude/settings.local.json`, key_path: ["spinnerTipsEnabled"], new_value: false, reason: "Turn the tips off here" });
    await call("propose_change", { file: `${H}/work/gone/.claude/settings.json`, key_path: ["model"], new_value: "opus", reason: "Set it for the old project" });
  } else {
    await call("list_items", { query: "model" });
    await say("Nothing else needs changing. The **managed** layer wins for `model`.");
  }
  return { text, truncated: false, modelApplied: "claude-sonnet-5-5" };
};

if (params.get("home") === "fresh") host.files.delete(`${paths(H).appData}/prefs.json`);
if (params.get("fail") === "boot") {
  window.mockFault = "Disk on fire";
  const list = host.list.bind(host);
  host.list = async (dir) => {
    if (window.mockFault) throw new Error(window.mockFault);
    return list(dir);
  };
}

const { desktop, calls } = fakeDesktop(host, {
  access: (params.get("access") as FakeOpts["access"] | null) ?? undefined,
  install: install ?? undefined,
  canOpen: install === "installed",
  failSetOptions: params.get("fail") === "window" ? 1 : undefined,
});
const sampler = params.get("sample") === "none" ? null : sample;
Object.assign(window, {
  claude: { use: async (name: string) => (name === "desktop" ? desktop : name === "sample" ? sampler : null) },
  mockApp: app,
  mockHost: host,
  mockDesktop: calls,
  mockReady: false,
});
// A variant is ready once its first screen shows: the Landing page, or any phase past loading.
async function firstScreen() {
  await import("../../src/main");
  while (install ? !document.querySelector("h1") : app.phase === "loading") await wait(50);
}

async function seeded() {
  // Timeline: entries take their time from Date.now, so it is held in the past while the history is seeded.
  const realNow = Date.now.bind(Date);
  const DAY = 86_400_000;
  let clock: number | null = realNow() - 3 * DAY;
  Date.now = () => clock ?? realNow();
  await import("../../src/main");

  // Once the app is ready: a tool change, an editor change, an outside edit of several files (one removed),
  // a second outside edit, and an entry for a file that is no longer tracked.
  while (app.phase !== "ready") {
    if (app.phase === "error") {
      console.error("mock boot failed:", app.error);
      break;
    }
    await wait(50);
  }
  clock = realNow() - 2 * DAY;
  await app.writeKey(`${H}/.claude/settings.json`, ["outputStyle"], "Concise", "Explanatory", "claude", "Make answers shorter");
  clock = realNow() - DAY;
  await app.writeKey(`${APP}/.claude/settings.json`, ["cleanupPeriodDays"], 14, 7, "editor");
  clock = realNow() - 3 * 3_600_000;
  await host.write(`${APP}/CLAUDE.md`, "# App\n\nUse pnpm.\n");
  await host.write(`${H}/.claude/CLAUDE.md`, "# Global rules\n\nBe brief.\n");
  await host.remove(`${APP}/CLAUDE.local.md`);
  await app.tick();
  clock = realNow() - 600_000;
  const local = `${APP}/.claude/settings.local.json`;
  await host.write(local, j({ ...JSON.parse(host.files.get(local)!), theme: "light" }));
  await app.tick();
  clock = realNow() - 60_000;
  await app.store.append({ source: "editor", files: [{ path: `${H}/work/gone/.claude/settings.json`, keyPath: ["model"], before: null, after: await app.store.put('"opus"') }] });
  clock = null;

  // The real CLI takes seconds, so the Inspector's running state can be looked at.
  const exec = host.exec.bind(host);
  host.exec = async (cmd, cwd, opts) => {
    if (cmd === CLAUDE_PROBE) return { stdout: "/usr/local/bin/claude\n", stderr: "", code: 0 };
    if (/ (plugin|mcp) /.test(cmd)) await wait(delay);
    return (await fakeCli(host, cmd, cwd)) ?? exec(cmd, cwd, opts);
  };
}

await (isDefault ? seeded() : firstScreen());
window.mockReady = true;
