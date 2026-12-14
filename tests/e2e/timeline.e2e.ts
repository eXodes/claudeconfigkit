import type { Page } from "@playwright/test";
import { APP, GONE, H } from "../fixtures/home";
import { expect, test } from "./fixtures";

const SHARED = `${APP}/.claude/settings.json`;
const LOCAL = `${APP}/.claude/settings.local.json`;
const MINE = `${APP}/CLAUDE.local.md`;

const entry = (page: Page, name: RegExp) => page.getByRole("article").filter({ has: page.getByRole("button", { name }) });
const dialog = (page: Page) => page.getByRole("dialog");
const json = async (file: (p: string) => Promise<string | null>, path: string) => JSON.parse((await file(path))!);

const EDIT = /^Edited in app yesterday/;
const GONE_EDIT = /^Edited in app .*work\/gone/;

test.beforeEach(async ({ page, open }) => {
  await open({ delay: "0" });
  await page.getByRole("link", { name: "Timeline" }).click();
});

test("entries show newest first with where they came from", async ({ page }) => {
  await expect(page.getByRole("article")).toHaveText([
    /^\s*Edited in app.*~\/work\/gone\/\.claude\/settings\.json/,
    /^\s*Changed outside the app.*settings\.local\.json/,
    /^\s*Changed outside the app.*3 files/,
    /^\s*Edited in app.*~\/work\/app\/\.claude\/settings\.json/,
    /^\s*Claude.*~\/\.claude\/settings\.json.*Make answers shorter/,
    /^\s*First snapshot.*\d+ files/,
  ]);
});

test("an entry expands to its diff", async ({ page }) => {
  const edit = entry(page, EDIT);
  await edit.getByRole("button", { name: EDIT }).click();
  await expect(edit.getByText('- "cleanupPeriodDays": 7,', { exact: true })).toBeVisible();
  await expect(edit.getByText('+ "cleanupPeriodDays": 14,', { exact: true })).toBeVisible();
});

test("undoing a change writes the old value and adds a Restore entry", async ({ page, file, history }) => {
  const edit = entry(page, EDIT);
  await edit.getByRole("button", { name: EDIT }).click();
  await edit.getByRole("button", { name: "Undo this change" }).click();
  await expect(dialog(page).getByText("~/work/app/.claude/settings.json", { exact: true })).toBeVisible();
  expect((await json(file, SHARED)).cleanupPeriodDays).toBe(14);

  await dialog(page).getByRole("button", { name: "Restore", exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole("article").first()).toContainText("Restore");
  await expect(page.getByRole("article")).toHaveCount(7);
  expect((await json(file, SHARED)).cleanupPeriodDays).toBe(7);
  expect((await history())[0]).toEqual({ source: "restore", files: [SHARED] });
});

test("restoring to before an outside edit brings every file back", async ({ page, file, history }) => {
  const edit = entry(page, EDIT);
  await edit.getByRole("button", { name: EDIT }).click();
  await edit.getByRole("button", { name: "Restore to here" }).click();
  for (const label of ["~/.claude/CLAUDE.md", "~/work/app/CLAUDE.md", "~/work/app/CLAUDE.local.md", "~/work/app/.claude/settings.local.json"])
    await expect(dialog(page).getByText(label, { exact: true })).toBeVisible();
  await expect(dialog(page).getByText("Will be created")).toBeVisible();
  expect(await file(MINE)).toBeNull();

  await dialog(page).getByRole("button", { name: "Restore", exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole("article").first()).toContainText("Restore");
  await expect(page.getByRole("article").first()).toContainText("4 files");
  expect(await file(MINE)).toBe("# Mine\n");
  expect(await file(`${APP}/CLAUDE.md`)).toBe("# App\n");
  expect(await file(`${H}/.claude/CLAUDE.md`)).toBe("# Global rules\n");
  expect(await json(file, LOCAL)).not.toHaveProperty("theme");
  expect((await history())[0].source).toBe("restore");
});

test("one file can be restored from its history", async ({ page, file, history }) => {
  await page.getByRole("link", { name: "Home" }).click();
  await page.getByRole("link", { name: /^Edited in app yesterday .*settings\.json/ }).click();
  await expect(page.getByRole("article")).toHaveCount(2);
  const first = entry(page, /^First snapshot/);
  await first.getByRole("button", { name: /^First snapshot/ }).click();
  await first.getByRole("button", { name: "Restore file" }).click();
  await expect(dialog(page).getByText("~/work/app/.claude/settings.json", { exact: true })).toBeVisible();
  await expect(dialog(page).getByText('+ "cleanupPeriodDays": 7,', { exact: true })).toBeVisible();

  await dialog(page).getByRole("button", { name: "Restore", exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByRole("article").first()).toContainText("Restore");
  expect((await json(file, SHARED)).cleanupPeriodDays).toBe(7);
  expect((await history())[0]).toEqual({ source: "restore", files: [SHARED] });
});

test("a plan with nothing to change names the untracked file and only closes", async ({ page, history }) => {
  const gone = entry(page, GONE_EDIT);
  await gone.getByRole("button", { name: GONE_EDIT }).click();
  await gone.getByRole("button", { name: "Restore to here" }).click();
  await expect(dialog(page).getByText("Already at this state")).toBeVisible();
  await expect(dialog(page).getByText("No longer tracked (left as is)")).toBeVisible();
  await expect(dialog(page).getByText("~/work/gone/.claude/settings.json · model")).toBeVisible();
  await expect(dialog(page).getByRole("button", { name: "Restore", exact: true })).toHaveCount(0);

  await dialog(page).getByRole("button", { name: "Close" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await history()).toHaveLength(6);
  expect((await history())[0]).toEqual({ source: "editor", files: [`${GONE}/.claude/settings.json`] });
});

test("Show more reveals older entries", async ({ page, history }) => {
  await expect(page.getByRole("article")).toHaveCount(6);
  await page.evaluate(async (path) => {
    for (let i = 0; i < 60; i++) await window.mockApp.store.append({ source: "editor", note: `bulk ${i}`, files: [{ path, before: null, after: null }] });
  }, SHARED);
  expect(await history()).toHaveLength(66);
  await page.getByRole("link", { name: "Home" }).click();
  await page.getByRole("link", { name: "Timeline" }).click();

  await expect(page.getByRole("article")).toHaveCount(50);
  await expect(page.getByText("bulk 59", { exact: true })).toBeVisible();
  await expect(entry(page, /^First snapshot/)).toHaveCount(0);
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(page.getByRole("article")).toHaveCount(66);
  await expect(entry(page, /^First snapshot/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Show more" })).toHaveCount(0);
});
