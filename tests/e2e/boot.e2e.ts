import type { Page } from "@playwright/test";
import { paths } from "../../src/lib/platform/paths";
import { APP, H } from "../fixtures/home";
import { expect, test } from "./fixtures";

const PREFS = `${paths(H).appData}/prefs.json`;

const calls = (page: Page) => page.evaluate(() => window.mockDesktop);
const home = (page: Page) => expect(page.getByRole("heading", { level: 1 })).toContainText(/error|warning|All clear/);
const noAccess = (page: Page) => page.getByRole("heading", { name: "ClaudeConfigKit needs full access" });

test("the default scenario finishes loading on Home", async ({ page, open }) => {
  await open();
  await home(page);
  await expect(page.getByRole("navigation")).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveCount(0);
});

test("an app that is not installed offers to install it", async ({ page, open }) => {
  await open({ install: "available" });
  await page.getByRole("button", { name: "Install as app" }).click();
  await expect(page.getByText("ClaudeConfigKit is installed.")).toBeVisible();
  expect((await calls(page)).installRequest).toBe(1);
});

test("an installed app can be opened from the page", async ({ page, open }) => {
  await open({ install: "installed" });
  await page.getByRole("button", { name: "Open app" }).click();
  await expect.poll(async () => (await calls(page)).installOpen).toBe(1);
});

test("allowing full access boots the app", async ({ page, open }) => {
  await open({ access: "prompt" });
  await expect(noAccess(page)).toBeVisible();
  await page.getByRole("button", { name: "Allow full access" }).click();
  await home(page);
  expect((await calls(page)).permissionRequest).toBe(1);
});

test("denied access offers the permissions dialog", async ({ page, open }) => {
  await open({ access: "denied" });
  await expect(noAccess(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Open permissions" })).toBeVisible();
});

test("unconfirmed access says so and Try again boots again", async ({ page, open }) => {
  await open({ access: "unavailable" });
  await expect(page.getByText("Claude has not confirmed access yet")).toBeVisible();
  await page.evaluate(() => {
    const boot = window.mockApp.boot.bind(window.mockApp);
    window.mockApp.boot = (d) => {
      document.body.dataset.rebooted = "yes";
      return boot(d);
    };
  });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-rebooted", "yes");
  await expect(noAccess(page)).toBeVisible();
});

test("a failed boot shows the error and Try again recovers", async ({ page, open, allowErrors }) => {
  allowErrors(/Disk on fire/);
  await open({ fail: "boot" });
  await expect(page.getByRole("heading", { name: "Could not load config" })).toBeVisible();
  await expect(page.getByText("Disk on fire")).toBeVisible();
  await page.evaluate(() => (window.mockFault = null));
  await page.getByRole("button", { name: "Try again" }).click();
  await home(page);
});

test("onboarding saves the chosen projects", async ({ page, open, file }) => {
  await open({ home: "fresh" });
  await expect(page.getByRole("heading", { name: "Pick projects to track" })).toBeVisible();
  expect(await file(PREFS)).toBeNull();
  const project = page.getByRole("checkbox", { name: APP });
  const save = page.getByRole("button", { name: "Save" });
  await expect(project).toBeChecked();
  await project.uncheck();
  await expect(save).toBeDisabled();
  await project.check();
  await save.click();
  await home(page);
  expect(JSON.parse((await file(PREFS))!).projects).toEqual([APP]);
});

test("skipping onboarding saves no preferences", async ({ page, open, file }) => {
  await open({ home: "fresh" });
  await page.getByRole("button", { name: "Skip" }).click();
  await home(page);
  expect(await file(PREFS)).toBeNull();
});
