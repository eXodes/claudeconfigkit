import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const heading = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
const hash = (page: Page) => new URL(page.url()).hash;
const link = (page: Page, name: string) => page.getByRole("navigation").getByRole("link", { name: new RegExp(`^${name}`) });

const PAGES = [
  { label: "Map", path: "map", title: "Map" },
  { label: "Effective", path: "effective", title: "Effective" },
  { label: "Timeline", path: "timeline", title: "Timeline" },
  { label: "Ask Claude", path: "ask", title: "Ask Claude" },
  { label: "Preferences", path: "preferences", title: "Preferences" },
  { label: "Home", path: "home", title: /error|warning|All clear/ },
];

test("sidebar links open each page", async ({ page, open }) => {
  await open();
  for (const { label, path, title } of PAGES) {
    await link(page, label).click();
    await heading(page, title);
    expect(hash(page)).toBe(`#/${path}`);
    await expect(link(page, label)).toHaveAttribute("aria-current", "page");
  }
});

test("a deep link opens its page and Back returns to it", async ({ page, open }) => {
  await open({}, "#/effective");
  await heading(page, "Effective");
  await link(page, "Map").click();
  await heading(page, "Map");
  await page.goBack();
  await heading(page, "Effective");
  expect(hash(page)).toBe("#/effective");
});

test("Quick Open filters, moves with the arrows and opens the item on Home", async ({ page, open }) => {
  await open();
  const dialog = page.getByRole("dialog", { name: "Find config" });
  await page.keyboard.press("ControlOrMeta+K");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("option", { name: "Timeline" })).toHaveCount(1);
  await page.keyboard.type("deploy");
  const options = dialog.getByRole("option");
  await expect(options.filter({ hasText: "Timeline" })).toHaveCount(0);
  await expect(options.first()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowDown");
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
  const file = (await options.nth(1).innerText()).split("·")[1].trim();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { level: 2, name: "deploy", exact: true })).toBeVisible();
  expect(hash(page)).toMatch(/^#\/home\/./);
  expect(decodeURIComponent(hash(page))).toContain(file);
});

test("Escape closes Quick Open and returns focus", async ({ page, open }) => {
  await open();
  const dialog = page.getByRole("dialog", { name: "Find config" });
  await link(page, "Timeline").focus();
  await page.keyboard.press("ControlOrMeta+K");
  await expect(dialog.getByRole("combobox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(link(page, "Timeline")).toBeFocused();
});

test("Ask Claude says it is off when Claude is not available", async ({ page, open }) => {
  await open({ sample: "none" }, "#/ask");
  await expect(page.getByText("Claude is not available here, so Ask Claude is off.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send" })).toHaveCount(0);
  await expect(page.getByRole("textbox")).toHaveCount(0);
});

test("an unavailable feature shows why", async ({ page, open }) => {
  await open({ fail: "window" });
  await expect(page.getByRole("status").filter({ hasText: "Window style unavailable." })).toHaveText("Window style unavailable. ENOTSUP: hidden");
});
