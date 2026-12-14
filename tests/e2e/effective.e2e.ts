import type { Page } from "@playwright/test";
import { APP, EMPTY } from "../fixtures/home";
import { expect, inspector, test } from "./fixtures";

const project = (page: Page) => page.getByRole("combobox", { name: "Project" });
const key = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const row = (page: Page, name: string) => page.getByRole("row").filter({ has: key(page, name) });
const cell = (page: Page, name: string) => page.getByRole("link", { name, exact: true });

async function openEffective(page: Page, open: (params?: Record<string, string>, hash?: string) => Promise<void>) {
  await open({}, "#/effective");
  await project(page).selectOption(APP);
  await expect(row(page, "setting:model")).toBeVisible();
}

test("a row shows each layer's value and what a managed policy overrides", async ({ page, open }) => {
  await openEffective(page, open);
  await expect(cell(page, "setting:model in Project local, overridden")).toHaveText("haiku");
  await expect(cell(page, "setting:model in Global, overridden")).toHaveText("sonnet");
  await expect(row(page, "setting:model")).toContainText("managed policy");
  await expect(cell(page, "setting:outputStyle in Project local, applies")).toHaveText("Learning");
  await expect(cell(page, "setting:outputStyle in Global, overridden")).toBeVisible();
});

test("expanding a row shows each layer's lines with beaten values struck", async ({ page, open }) => {
  await openEffective(page, open);
  const env = key(page, "setting:env");
  const value = page.getByRole("region", { name: "setting:env value" });
  await expect(env).toHaveAttribute("aria-expanded", "false");
  await env.click();
  await expect(env).toHaveAttribute("aria-expanded", "true");
  await expect(value.getByText('"FOO": "0",')).toHaveCSS("text-decoration-line", "line-through");
  await expect(value.getByText('"FOO": "1",')).toHaveCSS("text-decoration-line", "line-through");
  await expect(value.getByText('"FOO": "2",')).toHaveCSS("text-decoration-line", "none");
  await expect(value.getByRole("img", { name: "Project local" }).first()).toBeVisible();
  await env.click();
  await expect(env).toHaveAttribute("aria-expanded", "false");
  await expect(value).toHaveCount(0);
});

test("the project select changes the rows", async ({ page, open }) => {
  await openEffective(page, open);
  await expect(row(page, "setting:outputStyle")).toContainText("Learning");
  await expect(row(page, "setting:projectLocalExperiment")).toBeVisible();
  await project(page).selectOption(EMPTY);
  await expect(cell(page, "setting:outputStyle in Global, applies")).toHaveText("Concise");
  await expect(row(page, "setting:outputStyle")).not.toContainText("Learning");
  await expect(row(page, "setting:projectLocalExperiment")).toHaveCount(0);
  await expect(cell(page, "setting:model in Global, overridden")).toHaveText("sonnet");
  await expect(page.getByRole("link", { name: /^setting:model in Project/ })).toHaveCount(0);
});

test("a cell value link opens the item on Home", async ({ page, open }) => {
  await openEffective(page, open);
  await cell(page, "setting:model in Project local, overridden").click();
  await expect(inspector(page, "model")).toContainText("haiku");
  expect(decodeURIComponent(new URL(page.url()).hash)).toContain(`${APP}/.claude/settings.local.json`);
});
