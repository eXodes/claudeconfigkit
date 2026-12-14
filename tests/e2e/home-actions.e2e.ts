import type { Page } from "@playwright/test";
import { APP, H } from "../fixtures/home";
import { expect, inspector, openRow, test } from "./fixtures";

const NOW = { delay: "0" };
const LOCAL = `${APP}/.claude/settings.local.json`;
const SHARED = `${APP}/.claude/settings.json`;
const CLAUDE_JSON = `${H}/.claude.json`;
const INSTALLED = `${H}/.claude/plugins/installed_plugins.json`;

const row = (name: string) => new RegExp(`(^| )${name}($| )`);
const json = async (file: (p: string) => Promise<string | null>, path: string) => JSON.parse((await file(path))!);
const button = (page: Page, name: string) => page.getByRole("article").getByRole("button", { name, exact: true });
const ran = (command: string) => expect.arrayContaining([expect.stringContaining(command)]);

test("a plugin is disabled and enabled for the project", async ({ page, open, file, execs }) => {
  await open(NOW);
  await openRow(page, "app", "Plugins", row("kit"));
  await button(page, "Disable").click();
  await expect(button(page, "Enable")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Disable done." })).toBeVisible();
  expect(await execs()).toEqual(ran("plugin disable --scope local -- 'kit@acme'"));
  expect((await json(file, LOCAL)).enabledPlugins["kit@acme"]).toBe(false);

  await button(page, "Enable").click();
  await expect(button(page, "Disable")).toBeVisible();
  expect(await execs()).toEqual(ran("plugin enable --scope local -- 'kit@acme'"));
  expect((await json(file, LOCAL)).enabledPlugins["kit@acme"]).toBe(true);
});

test("a running command blocks every action until its result shows", async ({ page, open, file, execs }) => {
  await open({ delay: "1500" });
  await openRow(page, "Global", "Plugins", row("kit"));
  await page.getByRole("article").getByRole("link", { name: `${H}/.claude/settings.json` }).click();
  await button(page, "Disable").click();
  await expect(button(page, "Disabling…")).toBeDisabled();
  await expect(button(page, "Remove")).toBeDisabled();
  await expect(button(page, "Add")).toBeDisabled();
  await expect(page.getByRole("status").filter({ hasText: "Disable done." })).toBeVisible();
  await expect(button(page, "Enable")).toBeEnabled();
  await expect(button(page, "Remove")).toBeEnabled();
  expect(await execs()).toEqual(ran("plugin disable --scope user -- 'kit@acme'"));
  expect((await json(file, `${H}/.claude/settings.json`)).enabledPlugins["kit@acme"]).toBe(false);
});

test("a project MCP server is disabled and enabled", async ({ page, open, file }) => {
  await open(NOW);
  await openRow(page, "app", "MCP servers", row("shared"));
  await button(page, "Disable").click();
  await expect(button(page, "Enable")).toBeVisible();
  expect((await json(file, LOCAL)).disabledMcpjsonServers).toContain("shared");

  await button(page, "Enable").click();
  await expect(button(page, "Disable")).toBeVisible();
  const local = await json(file, LOCAL);
  expect(local.disabledMcpjsonServers).not.toContain("shared");
  expect(local.enabledMcpjsonServers).toContain("shared");
});

test("a skill can be turned off for the whole project", async ({ page, open, file }) => {
  await open(NOW);
  await openRow(page, "app", "Skills", row("release"));
  await page.getByRole("checkbox", { name: "Apply to the whole project" }).check();
  await button(page, "Disable").click();
  await expect(inspector(page, "release").getByText("disabled", { exact: true })).toBeVisible();
  expect((await json(file, SHARED)).skillOverrides.release).toBe("off");
});

test("an MCP server can be added to the project", async ({ page, open, file, execs }) => {
  await open(NOW);
  await openRow(page, "app", "MCP servers", row("shared"));
  await page.getByRole("article").getByRole("link", { name: `${APP}/.mcp.json` }).click();
  await button(page, "Add").click();
  await page.getByRole("textbox", { name: "Server name" }).fill("e2e");
  await page.getByRole("textbox", { name: /command/ }).fill('{"command":"npx"}');
  await button(page, "Add").last().click();
  await expect(page.getByRole("status").filter({ hasText: "Add done." })).toBeVisible();
  await expect(page.getByRole("link", { name: row("e2e") })).toBeVisible();
  expect(await execs()).toEqual(ran(`mcp add-json --scope project -- 'e2e' '{"command":"npx"}'`));
  expect((await json(file, `${APP}/.mcp.json`)).mcpServers.e2e).toEqual({ command: "npx" });
});

test("removing a global MCP server takes it out of the config and the tree", async ({ page, open, file, execs }) => {
  await open(NOW);
  const link = await openRow(page, "Global", "MCP servers", row("github"));
  await button(page, "Remove").click();
  await button(page, "Confirm remove github").click();
  await expect(link).toHaveCount(0);
  expect(await execs()).toEqual(ran("mcp remove --scope user -- 'github'"));
  expect((await json(file, CLAUDE_JSON)).mcpServers).not.toHaveProperty("github");
});

test("removing a skill moves its folder to the Trash", async ({ page, open, file, trashed }) => {
  await open(NOW);
  const link = await openRow(page, "Global", "Skills", row("deploy"));
  await button(page, "Remove").click();
  expect(await trashed()).toEqual([]);
  await button(page, "Confirm remove deploy").click();
  await expect(link).toHaveCount(0);
  expect(await trashed()).toEqual([`${H}/.claude/skills/deploy`]);
  expect(await file(`${H}/.claude/skills/deploy/SKILL.md`)).toBeNull();
});

test("a plugin the project names but lacks can be installed", async ({ page, open, file, execs }) => {
  await open(NOW);
  await openRow(page, "app", "Plugins", row("extra@acme"));
  expect((await json(file, INSTALLED)).plugins).not.toHaveProperty("extra@acme");
  await button(page, "Install").click();
  await expect(page.getByRole("status").filter({ hasText: "Install done." })).toBeVisible();
  await expect(button(page, "Install")).toHaveCount(0);
  expect(await execs()).toEqual(ran("plugin install --scope project -- 'extra@acme'"));
  expect((await json(file, INSTALLED)).plugins).toHaveProperty("extra@acme");
});

test("a quick change proposes edits and applies the chosen one", async ({ page, open, file, history }) => {
  await open(NOW, "/home");
  const global = `${H}/.claude/settings.json`;
  await page.getByRole("textbox", { name: "Describe a change" }).fill("tidy my settings");
  await page.getByRole("button", { name: "Send" }).click();
  const include = page.getByRole("checkbox", { name: "Include outputStyle" });
  await expect(include).toBeVisible();
  // proposals stream in, each ticked, so choose only once the turn has ended
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0);
  await page.getByRole("button", { name: "Select none" }).click();
  await include.check();
  await page.getByRole("button", { name: "Apply selected (1)" }).click();
  await expect(page.getByText("Applied. It is in the Timeline as a Claude change.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply selected (0)" })).toBeDisabled();
  const after = await json(file, global);
  expect(after.outputStyle).toBe("Learning");
  expect(after.model).toBe("sonnet");
  expect((await history())[0]).toEqual({ source: "claude", files: [global] });
});

test("a quick change holds the batch actions while the turn runs", async ({ page, open }) => {
  await open(NOW, "/home");
  await page.getByRole("textbox", { name: "Describe a change" }).fill("tidy my settings");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/changes proposed$/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Apply selected/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Discard rest" })).toBeDisabled();
});
