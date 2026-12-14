import { beforeEach, describe, expect, it } from "vitest";
import { shellQuote } from "../../src/lib/actions";
import { APP, H, homeFiles } from "../fixtures/home";
import { fakeCli } from "./fake-cli";
import { createMemoryHost, type MemoryHost } from "./memory-host";

const BIN = shellQuote("/usr/local/bin/claude");
const INSTALLED = `${H}/.claude/plugins/installed_plugins.json`;
const USER = `${H}/.claude/settings.json`;
const PROJECT = `${APP}/.claude/settings.json`;
const LOCAL = `${APP}/.claude/settings.local.json`;
const MCP = `${APP}/.mcp.json`;
const CLAUDE_JSON = `${H}/.claude.json`;

let host: MemoryHost;
beforeEach(() => {
  host = createMemoryHost(homeFiles());
});

const run = (args: string, cwd: string | undefined = APP) => fakeCli(host, `${BIN} ${args}`, cwd);
const json = (path: string) => JSON.parse(host.files.get(path)!);
const OK = { stdout: "", stderr: "", code: 0 };

describe("plugin", () => {
  it("disables and enables in the local settings file, keeping other keys", async () => {
    const before = json(LOCAL);
    expect(await run("plugin disable --scope local -- 'fmt@acme'")).toEqual(OK);
    expect(json(LOCAL)).toEqual({ ...before, enabledPlugins: { "fmt@acme": false } });
    await run("plugin enable --scope local -- 'fmt@acme'");
    expect(json(LOCAL)).toEqual({ ...before, enabledPlugins: { "fmt@acme": true } });
  });

  it("installs for a project", async () => {
    await run("plugin install --scope project -- 'new@acme'");
    expect(json(INSTALLED).plugins["new@acme"]).toMatchObject([{ scope: "project", projectPath: APP }]);
    expect(json(PROJECT).enabledPlugins["new@acme"]).toBe(true);
    expect(json(INSTALLED).plugins["fmt@acme"]).toHaveLength(1);
  });

  it("uninstalls from the registry and the scope's settings", async () => {
    await run("plugin uninstall --scope user -y -- 'fmt@acme'", undefined);
    expect(json(INSTALLED).plugins).not.toHaveProperty(["fmt@acme"]);
    expect(json(USER).enabledPlugins).toEqual({ "old@acme": false });
  });
});

describe("mcp", () => {
  const add = (scope: string, name: string, value: unknown) => run(`mcp add-json --scope ${scope} -- ${shellQuote(name)} ${shellQuote(JSON.stringify(value))}`);

  it("adds to the file of each scope", async () => {
    await add("project", "x", { command: "npx" });
    await add("user", "y", { command: "npx" });
    await add("local", "z", { command: "npx" });
    expect(json(MCP).mcpServers.x).toEqual({ command: "npx" });
    expect(json(CLAUDE_JSON).mcpServers.y).toEqual({ command: "npx" });
    expect(json(CLAUDE_JSON).projects[APP].mcpServers.z).toEqual({ command: "npx" });
    expect(json(CLAUDE_JSON).projects[APP].lastSessionId).toBe("abc");
  });

  it("creates a missing file", async () => {
    await host.remove(MCP);
    await add("project", "x", { command: "npx" });
    expect(json(MCP)).toEqual({ mcpServers: { x: { command: "npx" } } });
  });

  it("removes a server", async () => {
    expect(await run("mcp remove --scope project -- 'shared'")).toEqual(OK);
    expect(json(MCP).mcpServers).toEqual({});
  });

  it("fails on a server that is not there", async () => {
    const before = host.files.get(MCP);
    const res = await run("mcp remove --scope project -- 'nope'");
    expect(res).toMatchObject({ code: 1 });
    expect(res!.stderr).toContain("nope");
    expect(host.files.get(MCP)).toBe(before);
  });

  it("undoes shell quoting", async () => {
    const value = { args: ["--a b", "it's", "--"] };
    await add("project", "it's", value);
    expect(json(MCP).mcpServers["it's"]).toEqual(value);
  });
});

it("writes 2-space JSON with a trailing newline", async () => {
  await run("plugin disable --scope local -- 'fmt@acme'");
  expect(host.files.get(LOCAL)).toBe(JSON.stringify(json(LOCAL), null, 2) + "\n");
});

it("leaves other commands to the caller", async () => {
  expect(await fakeCli(host, "ls", APP)).toBeNull();
  expect(await run("plugin list --json")).toBeNull();
  expect(await run("mcp list")).toBeNull();
});

it("records the commands it handles", async () => {
  await run("mcp remove --scope project -- 'shared'");
  await run("plugin list --json");
  expect(host.execs).toEqual([`${BIN} mcp remove --scope project -- 'shared'`]);
});
