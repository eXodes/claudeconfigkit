import type { Locator, Page } from "@playwright/test";
import { APP, H } from "../fixtures/home";
import { expect, test } from "./fixtures";

const GLOBAL = `${H}/.claude/settings.json`;

const hash = (page: Page) => decodeURIComponent(new URL(page.url()).hash);
const inspector = (page: Page, name: string) => page.getByRole("article").filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) });

async function openRow(page: Page, section: string, group: string, name: RegExp): Promise<Locator> {
  const top = page.getByRole("group").filter({ has: page.getByText(section, { exact: true }) }).first();
  await top.getByText(section, { exact: true }).click();
  await top.getByText(new RegExp(`^${group} \\d+$`)).click();
  const row = top.getByRole("link", { name });
  await row.click();
  return row;
}

async function editOutputStyle(page: Page) {
  await openRow(page, "Global", "Settings", / outputStyle( info)?$/);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const field = page.getByRole("textbox", { name: "outputStyle" });
  await expect(field).toHaveValue("Concise");
  return field;
}

const editorEntries = async (history: () => Promise<{ source: string }[]>) => (await history()).filter((e) => e.source === "editor").length;

const writeOutside = (page: Page, path: string, text: string) => page.evaluate(([p, t]) => window.mockHost.write(p, t), [path, text]);

test("a tree row opens the item with its layers", async ({ page, open }) => {
  await open();
  const row = await openRow(page, "app", "Settings", / model settings\.json$/);
  const view = inspector(page, "model");
  const layers = view.getByRole("listitem");
  await expect(layers.filter({ hasText: "Managed" })).toHaveText(/applies.*opus/);
  await expect(layers.filter({ hasText: "Project local" })).toHaveText(/overridden.*haiku/);
  await expect(view.getByText(`${APP}/.claude/settings.json`)).toBeVisible();
  expect(hash(page)).toBe(`#/home/project-shared:${APP}:${APP}/.claude/settings.json#model:setting:model`);
  await expect(row).toHaveClass(/\bsel\b/);
});

test("every tree copy of the open item is marked selected", async ({ page, open }) => {
  await open();
  await page.getByRole("button", { name: "Expand all" }).click();
  const copies = page.getByRole("link").filter({ has: page.getByText("ship", { exact: true }) });
  await copies.first().click();
  await expect(inspector(page, "ship")).toBeVisible();
  await expect(copies).toHaveCount(3);
  for (const copy of await copies.all()) await expect(copy).toHaveClass(/\bsel\b/);
  await expect(page.getByRole("link").filter({ has: page.getByText("deploy", { exact: true }) }).first()).not.toHaveClass(/\bsel\b/);
});

test("a finding row opens its item", async ({ page, open }) => {
  await open();
  await page.getByRole("listitem").getByRole("link", { name: "projectLocalExperiment" }).click();
  await expect(inspector(page, "projectLocalExperiment").getByText('Unknown setting "projectLocalExperiment"')).toBeVisible();
  expect(hash(page)).toBe(`#/home/project-local:${APP}:${APP}/.claude/settings.local.json#projectLocalExperiment:setting:projectLocalExperiment`);
});

test("saving a setting changes only that key and records history", async ({ page, open, file, history }) => {
  await open();
  const before = (await file(GLOBAL))!;
  const field = await editOutputStyle(page);
  await field.fill("Learning");
  await page.getByRole("button", { name: "Show changes" }).click();
  await expect(page.getByText('- "Concise"')).toBeVisible();
  await expect(page.getByText('+ "Learning"')).toBeVisible();
  await page.getByRole("button", { name: "Edit as JSON" }).click();
  await expect(page.getByRole("textbox")).toHaveValue('"Learning"');
  await page.getByRole("button", { name: "Edit as form" }).click();
  await expect(field).toHaveValue("Learning");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(inspector(page, "outputStyle")).toContainText("Learning");
  expect(await file(GLOBAL)).toBe(before.replace('"outputStyle": "Concise"', '"outputStyle": "Learning"'));
  expect((await history())[0]).toEqual({ source: "editor", files: [GLOBAL] });
});

test("saving a CLAUDE.md writes the new text", async ({ page, open, file, history }) => {
  await open();
  await openRow(page, "app", "CLAUDE\\.md", /^Applies from: Project CLAUDE\.md$/);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const box = page.getByRole("textbox");
  await expect(box).toHaveValue("# App\n\nUse pnpm.\n");
  await box.fill("# App\n\nUse bun.\n");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(inspector(page, "CLAUDE.md")).toContainText("Use bun.");
  expect(await file(`${APP}/CLAUDE.md`)).toBe("# App\n\nUse bun.\n");
  expect((await history())[0]).toEqual({ source: "editor", files: [`${APP}/CLAUDE.md`] });
});

test("a conflicting save can be reloaded to the outside value", async ({ page, open, file, history }) => {
  await open();
  const field = await editOutputStyle(page);
  const before = (await file(GLOBAL))!;
  const outside = before.replace('"outputStyle": "Concise"', '"outputStyle": "Proactive"');
  const edits = await editorEntries(history);
  await field.fill("Learning");
  await writeOutside(page, GLOBAL, outside);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("This changed on disk since you opened it.")).toBeVisible();
  expect(await file(GLOBAL)).toBe(outside);
  expect(await editorEntries(history)).toBe(edits);
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(field).toHaveValue("Proactive");
  await expect(page.getByText("This changed on disk since you opened it.")).toBeHidden();
});

test("a conflicting save can keep the draft", async ({ page, open, file, history }) => {
  await open();
  const field = await editOutputStyle(page);
  const before = (await file(GLOBAL))!;
  const outside = before.replace('"outputStyle": "Concise"', '"outputStyle": "Proactive"');
  const edits = await editorEntries(history);
  await field.fill("Learning");
  await writeOutside(page, GLOBAL, outside);
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByText("This changed on disk since you opened it.")).toBeHidden();
  await expect(field).toHaveValue("Learning");
  expect(await file(GLOBAL)).toBe(outside);
  expect(await editorEntries(history)).toBe(edits);
});

test("invalid JSON cannot be saved", async ({ page, open, file, history }) => {
  await open();
  const before = await file(GLOBAL);
  const entries = await history();
  await editOutputStyle(page);
  await page.getByRole("button", { name: "Edit as JSON" }).click();
  await page.getByRole("textbox").fill("{");
  await expect(page.getByText(/^Invalid JSON: /)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(await file(GLOBAL)).toBe(before);
  expect(await history()).toEqual(entries);
});
