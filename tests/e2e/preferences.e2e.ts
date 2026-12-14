import type { Page } from "@playwright/test";
import { paths } from "../../src/lib/platform/paths";
import { APP, EMPTY, H } from "../fixtures/home";
import { expect, test } from "./fixtures";

const PREFS = `${paths(H).appData}/prefs.json`;
const GLOBAL = `${H}/.claude/settings.json`;
const LOCAL = `${APP}/.claude/settings.local.json`;
const AGENT = `${H}/.claude/agents/reviewer.md`;

type Read = (p: string) => Promise<string | null>;
const json = async (file: Read, path: string) => JSON.parse((await file(path))!);
const prefs = (file: Read) => () => json(file, PREFS);

const tab = (page: Page, name: string) => page.getByRole("tab", { name: new RegExp(`^${name}`) });
const projectRow = (page: Page, path: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("textbox", { name: `Name for ${path}` }) });
const names = (page: Page) => page.getByRole("textbox", { name: /^Name for / });
const treeTitle = (page: Page, name: string) => page.getByRole("group").getByText(name, { exact: true }).first();
const mapProjects = (page: Page) => page.getByRole("combobox", { name: "Project" }).getByRole("option");
const nav = (page: Page, name: string) => page.getByRole("navigation").getByRole("link", { name: new RegExp(`^${name}`) }).click();

test("tabs follow clicks and the arrow, Home and End keys", async ({ page, open }) => {
  await open({}, "#/preferences");
  const TABS = { claude: "Claude Code", projects: "Projects", app: "App" };
  const selected = async (id: keyof typeof TABS) => {
    await expect(tab(page, TABS[id])).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel", { name: TABS[id] })).toBeVisible();
    await expect(page.getByRole("tabpanel")).toHaveCount(1);
  };
  await selected("claude");
  for (const id of ["projects", "app", "claude"] as const) {
    await tab(page, TABS[id]).click();
    await selected(id);
    await expect(page).toHaveURL(new RegExp(`#/preferences/${id}$`));
  }

  const steps = [
    ["ArrowRight", "projects"],
    ["ArrowRight", "app"],
    ["ArrowRight", "claude"],
    ["ArrowLeft", "app"],
    ["Home", "claude"],
    ["End", "app"],
    ["ArrowLeft", "projects"],
  ] as const;
  for (const [key, id] of steps) {
    await page.keyboard.press(key);
    await selected(id);
    await expect(tab(page, TABS[id])).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`#/preferences/${id}$`));
  }
});

test.describe("projects", () => {
  test.beforeEach(async ({ open }) => {
    await open({}, "#/preferences/projects");
  });

  test("a project is removed and added back by folder path", async ({ page, file }) => {
    await nav(page, "Home");
    await expect(treeTitle(page, "empty")).toBeVisible();
    await nav(page, "Preferences");
    await tab(page, "Projects").click();

    await projectRow(page, EMPTY).getByRole("button", { name: "Remove" }).click();
    await expect(names(page)).toHaveCount(1);
    await expect.poll(async () => (await prefs(file)()).projects).toEqual([APP]);
    await nav(page, "Home");
    await expect(treeTitle(page, "app")).toBeVisible();
    await expect(treeTitle(page, "empty")).toHaveCount(0);

    await nav(page, "Preferences");
    await tab(page, "Projects").click();
    const path = page.getByRole("textbox", { name: "Add a project folder" });
    await path.fill("~/work/empty");
    await page.getByRole("button", { name: "Add folder" }).click();
    await expect(projectRow(page, EMPTY)).toBeVisible();
    await expect(path).toHaveValue("");
    await expect.poll(async () => (await prefs(file)()).projects).toEqual([APP, EMPTY]);
    await nav(page, "Home");
    await expect(treeTitle(page, "empty")).toBeVisible();
  });

  test("a removed project is suggested again and Add tracks it", async ({ page, file }) => {
    await expect(page.getByRole("button", { name: "Add", exact: true })).toHaveCount(0);
    await projectRow(page, APP).getByRole("button", { name: "Remove" }).click();
    await expect.poll(async () => (await prefs(file)()).projects).toEqual([EMPTY]);

    const suggestion = page.getByRole("listitem").filter({ has: page.getByText(APP, { exact: true }) });
    await suggestion.getByRole("button", { name: "Add", exact: true }).click();
    await expect(projectRow(page, APP)).toBeVisible();
    await expect(page.getByRole("button", { name: "Add", exact: true })).toHaveCount(0);
    await expect.poll(async () => (await prefs(file)()).projects).toEqual([EMPTY, APP]);
  });

  test("a new name shows in the tree and the Map", async ({ page, file }) => {
    const name = page.getByRole("textbox", { name: `Name for ${APP}` });
    await name.fill("Main");
    await name.press("Enter");
    await expect.poll(async () => (await prefs(file)()).projectMeta).toEqual({ [APP]: { name: "Main" } });
    await nav(page, "Home");
    await expect(treeTitle(page, "Main")).toBeVisible();
    await expect(treeTitle(page, "app")).toHaveCount(0);
    await nav(page, "Map");
    await expect(mapProjects(page).filter({ hasText: /^Main$/ })).toHaveCount(1);
  });

  test("clearing Show hides the project from the Map", async ({ page, file }) => {
    await nav(page, "Map");
    await expect(mapProjects(page).filter({ hasText: /^app$/ })).toHaveCount(1);
    await nav(page, "Preferences");
    await tab(page, "Projects").click();

    await projectRow(page, APP).getByRole("checkbox", { name: "Show" }).uncheck();
    await expect.poll(async () => (await prefs(file)()).projectMeta).toEqual({ [APP]: { hidden: true } });
    await nav(page, "Map");
    await expect(mapProjects(page).filter({ hasText: /^empty$/ })).toHaveCount(1);
    await expect(mapProjects(page).filter({ hasText: /^app$/ })).toHaveCount(0);
  });

  test("Move down swaps the order", async ({ page, file }) => {
    expect((await prefs(file)()).projects).toEqual([APP, EMPTY]);
    await page.getByRole("button", { name: `Move ${APP} down` }).click();
    await expect.poll(async () => (await prefs(file)()).projects).toEqual([EMPTY, APP]);
    await expect(names(page).first()).toHaveAccessibleName(`Name for ${EMPTY}`);
    await expect(names(page).last()).toHaveAccessibleName(`Name for ${APP}`);
    await expect(page.getByRole("button", { name: `Move ${APP} down` })).toBeDisabled();
    await nav(page, "Map");
    await expect(mapProjects(page).filter({ hasText: /^(app|empty)$/ })).toHaveText(["empty", "app"]);
  });

  test("Include Claude Desktop flips the pref and the tree", async ({ page, file }) => {
    const box = page.getByRole("checkbox", { name: "Include Claude Desktop" });
    await expect(box).toBeChecked();
    await nav(page, "Home");
    await expect(treeTitle(page, "Desktop")).toBeVisible();
    await nav(page, "Preferences");
    await tab(page, "Projects").click();

    await box.uncheck();
    await expect.poll(async () => (await prefs(file)()).includeDesktop).toBe(false);
    await nav(page, "Home");
    await expect(treeTitle(page, "Global")).toBeVisible();
    await expect(treeTitle(page, "Desktop")).toHaveCount(0);

    await nav(page, "Preferences");
    await tab(page, "Projects").click();
    await box.check();
    await expect.poll(async () => (await prefs(file)()).includeDesktop).toBe(true);
  });
});

test("an app pref marks the tab until it is saved or reverted", async ({ page, open, file }) => {
  await open({}, "#/preferences/app");
  const drift = page.getByRole("textbox", { name: "Check for changes every (seconds)" });
  const dirty = tab(page, "App").getByText("unsaved changes");
  const save = page.getByRole("button", { name: "Save", exact: true });
  const revert = page.getByRole("button", { name: "Revert" });
  await expect(drift).not.toHaveValue("7");
  await expect(dirty).toHaveCount(0);
  await expect(save).toBeDisabled();

  await drift.fill("7");
  await expect(dirty).toBeAttached();
  expect((await prefs(file)()).driftMs).not.toBe(7000);
  await save.click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  await expect(dirty).toHaveCount(0);
  expect((await prefs(file)()).driftMs).toBe(7000);

  await drift.fill("9");
  await expect(dirty).toBeAttached();
  await revert.click();
  await expect(drift).toHaveValue("7");
  await expect(dirty).toHaveCount(0);
  await expect(revert).toBeDisabled();
  expect((await prefs(file)()).driftMs).toBe(7000);
});

test("a setting is saved to the Write to target", async ({ page, open, file, history }) => {
  await open({}, "#/preferences");
  const global = await file(GLOBAL);
  const before = await json(file, LOCAL);
  await page.getByRole("combobox", { name: "Write to" }).selectOption({ label: "app (local)" });
  await expect(page.getByText("/work/app/.claude/settings.local.json")).toBeVisible();
  const days = page.getByRole("textbox", { name: "cleanupPeriodDays", exact: true });
  await days.fill("21");
  const save = page.getByRole("button", { name: "Save", exact: true, disabled: false });
  await expect(save).toHaveCount(1);
  await save.click();

  await expect(page.getByRole("status")).toHaveText("Saved cleanupPeriodDays in app (local).");
  await expect(days).toHaveValue("21");
  await expect(save).toHaveCount(0);
  expect(await json(file, LOCAL)).toEqual({ ...before, cleanupPeriodDays: 21 });
  expect(await file(GLOBAL)).toBe(global);
  expect((await history())[0]).toEqual({ source: "preferences", files: [LOCAL] });
});

test("an agent's model is saved to its frontmatter", async ({ page, open, file, history }) => {
  await open({}, "#/preferences");
  const before = (await file(AGENT))!;
  expect(before).toContain("\nmodel: sonnet\n");
  const model = page.getByRole("combobox", { name: /^reviewer.*Global$/ });
  await expect(model).toHaveValue("sonnet");
  await model.fill("opus");
  const save = page.getByRole("button", { name: "Save", exact: true, disabled: false });
  await expect(save).toHaveCount(1);
  await save.click();

  await expect(page.getByRole("status")).toHaveText("Saved the model for reviewer.");
  await expect(model).toHaveValue("opus");
  expect(await file(AGENT)).toBe(before.replace("model: sonnet", "model: opus"));
  expect((await history())[0]).toEqual({ source: "preferences", files: [AGENT] });
});
