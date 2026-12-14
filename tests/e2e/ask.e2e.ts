import type { Page } from "@playwright/test";
import { APP, H } from "../fixtures/home";
import { expect, test } from "./fixtures";

const GLOBAL = `${H}/.claude/settings.json`;
const SHARED = `${APP}/.claude/settings.json`;
const LOCAL = `${APP}/.claude/settings.local.json`;
const GONE = `${H}/work/gone/.claude/settings.json`;

const json = async (file: (p: string) => Promise<string | null>, path: string) => JSON.parse((await file(path))!);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const card = (page: Page, title: string) => page.getByRole("article").filter({ has: page.getByText(title, { exact: true }) });
const include = (page: Page, name: string) => page.getByRole("checkbox", { name: `Include ${name}`, exact: true });

async function send(page: Page, prompt: string) {
  await page.getByRole("textbox", { name: /Ask about your config/ }).fill(prompt);
  await button(page, "Send").click();
}

// proposals stream in already ticked, so nothing may be chosen before the turn has ended
async function ended(page: Page) {
  await expect(button(page, "Stop")).toHaveCount(0, { timeout: 15_000 });
}

async function proposals(page: Page) {
  await send(page, "tidy my settings");
  await expect(page.getByText("4 changes proposed")).toBeVisible({ timeout: 15_000 });
  await ended(page);
}

test("an answer streams text, tool lines, proposal cards and a refusal", async ({ page, open, file }) => {
  await open({}, "/ask");
  const before = await file(GLOBAL);
  await send(page, "tidy my settings");
  await expect(page.getByText("Looking at your model setting first.")).toBeVisible();
  await expect(page.getByRole("strong").filter({ hasText: /^model$/ })).toBeVisible();
  await expect(button(page, "Stop")).toBeVisible();
  await ended(page);

  const done = page.getByText("List findings", { exact: true });
  await expect(done).toBeVisible();
  // the gone item has no name to show, and a failed call names its failure as well as taking the warn colour
  const failed = page.locator(".tool-line.bad").filter({ hasText: "Read item" });
  await expect(failed).toContainText("Read item");
  await expect(failed).toContainText("failed");
  await expect(failed).not.toHaveCSS("color", await done.evaluate((e) => getComputedStyle(e).color));

  await expect(page.getByText("4 changes proposed")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(4);
  for (const title of ["Change model", "Change outputStyle", "Change cleanupPeriodDays", "Set spinnerTipsEnabled"])
    await expect(card(page, title)).toBeVisible();
  await expect(page.getByText(/A proposed change was refused:/)).toContainText(GONE);
  expect(await file(GLOBAL)).toBe(before);
});

test("one proposal is applied, one discarded, then the rest are applied", async ({ page, open, file, history }) => {
  await open({}, "/ask");
  await proposals(page);

  await button(page, "Select none").click();
  await include(page, "model").check();
  await button(page, "Apply selected (1)").click();
  await expect(card(page, "Change model").getByText("Applied. It is in the Timeline as a Claude change.")).toBeVisible();
  expect((await json(file, GLOBAL)).model).toBe("opus");
  expect((await history())[0]).toEqual({ source: "claude", files: [GLOBAL] });

  const style = card(page, "Change outputStyle");
  await style.getByRole("button", { name: "Discard" }).click();
  await expect(style.getByText("Discarded.")).toBeVisible();
  await expect(style.getByRole("button", { name: "Discard" })).toHaveCount(0);
  await expect(include(page, "outputStyle")).toBeDisabled();

  await button(page, "Select all").click();
  await button(page, "Apply selected (2)").click();
  await expect(page.getByText("3 applied, 1 discarded")).toBeVisible();
  expect((await json(file, GLOBAL)).outputStyle).toBe("Concise");
  expect((await json(file, SHARED)).cleanupPeriodDays).toBe(30);
  expect((await json(file, LOCAL)).spinnerTipsEnabled).toBe(false);
  expect((await history()).slice(0, 3)).toEqual([LOCAL, SHARED, GLOBAL].map((f) => ({ source: "claude", files: [f] })));
});

test("proposals cannot be applied while more are still arriving", async ({ page, open }) => {
  await open({}, "/ask");
  await send(page, "tidy my settings");
  await expect(page.getByText(/changes proposed$/)).toBeVisible({ timeout: 15_000 });
  await expect(button(page, "Stop")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Apply selected/ })).toBeDisabled();
  await expect(button(page, "Discard rest")).toBeDisabled();
});

test("Discard rest closes every open proposal without writing", async ({ page, open, file, history }) => {
  await open({}, "/ask");
  const paths = [GLOBAL, SHARED, LOCAL];
  const before = await Promise.all(paths.map(file));
  const entries = await history();
  await proposals(page);

  await button(page, "Discard rest").click();
  await expect(page.getByText("4 discarded")).toBeVisible();
  await expect(page.getByText("Discarded.", { exact: true })).toHaveCount(4);
  await expect(button(page, "Discard rest")).toHaveCount(0);
  expect(await Promise.all(paths.map(file))).toEqual(before);
  expect(await history()).toEqual(entries);
});

test("a later turn answers in text and New conversation clears", async ({ page, open }) => {
  await open({}, "/ask");
  await proposals(page);

  await send(page, "anything else?");
  await expect(page.getByText(/^Nothing else needs changing\./)).toBeVisible();
  await ended(page);
  await expect(page.getByText('"model"')).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(4);

  await button(page, "New conversation").click();
  await expect(page.getByRole("heading", { name: "Start a conversation" })).toBeVisible();
  await expect(page.getByText("anything else?")).toHaveCount(0);
  await expect(page.getByText(/^Nothing else needs changing\./)).toHaveCount(0);
  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(button(page, "New conversation")).toHaveCount(0);
});

test("Stop ends the running turn before it proposes anything", async ({ page, open }) => {
  await open({}, "/ask");
  await send(page, "tidy my settings");
  await expect(page.getByText(/^Looking at your/)).toBeVisible();
  await button(page, "Stop").click();
  await expect(page.getByText("Stopped.", { exact: true })).toBeVisible();
  await expect(button(page, "Stop")).toHaveCount(0);

  await send(page, "anything else?");
  await expect(page.getByText(/^Nothing else needs changing\./)).toBeVisible();
  await ended(page);
  await page.getByRole("textbox", { name: /Ask about your config/ }).fill("again");
  await expect(button(page, "Send")).toBeEnabled();
  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(page.getByText("List findings", { exact: true })).toHaveCount(0);
});
