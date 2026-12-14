import type { Page } from "@playwright/test";
import { APP, EMPTY } from "../fixtures/home";
import { expect, inspector, test } from "./fixtures";

const map = (page: Page) => page.getByRole("region", { name: /^Map\./ });
const node = (page: Page, label: string) => map(page).getByRole("button", { name: new RegExp(`^${label}(,|$)`) });
const percent = (page: Page) => page.getByRole("button", { name: /^Zoom \d+%/ });
const zoomButton = (page: Page, name: string) => page.getByRole("group", { name: "Zoom" }).getByRole("button", { name, exact: true });
const project = (page: Page) => page.getByRole("combobox", { name: "Project" });
const detail = (page: Page) => page.getByRole("strong");
const prompt = (page: Page) => page.getByText("Hover or select a node to see which source applies.");

async function openMap(page: Page, open: (params?: Record<string, string>, hash?: string) => Promise<void>) {
  await open({}, "#/map");
  await project(page).selectOption(APP);
  await expect(node(page, "github")).toBeVisible();
}

test("the project select changes the nodes and resets the zoom", async ({ page, open }) => {
  await openMap(page, open);
  await expect(percent(page)).toHaveText("100%");
  await expect(node(page, "release")).toBeVisible();
  await zoomButton(page, "Zoom in").click();
  await expect(percent(page)).toHaveText("110%");
  await project(page).selectOption(EMPTY);
  await expect(percent(page)).toHaveText("100%");
  await expect(node(page, "release")).toHaveCount(0);
  await expect(node(page, "github")).toBeVisible();
});

test("the kind select keeps one column", async ({ page, open }) => {
  await openMap(page, open);
  await expect(node(page, "deploy")).toBeVisible();
  await page.getByRole("combobox", { name: "Kind" }).selectOption({ label: "MCP servers" });
  await expect(node(page, "deploy")).toHaveCount(0);
  await expect(node(page, "github")).toBeVisible();
});

test("search and Conflicts only dim what does not match", async ({ page, open }) => {
  await openMap(page, open);
  const search = page.getByRole("searchbox", { name: "Search" });
  await expect(node(page, "github")).toHaveCSS("opacity", "1");
  await search.fill("zzz");
  await expect(page.getByText("No match")).toBeVisible();
  await expect(node(page, "github")).toHaveCSS("opacity", "0.15");
  await search.fill("github");
  await expect(page.getByText("No match")).toHaveCount(0);
  await expect(node(page, "github")).toHaveCSS("opacity", "1");
  await expect(node(page, "release")).toHaveCSS("opacity", "0.15");
  await search.fill("");
  await expect(page.getByText("No match")).toHaveCount(0);
  await expect(node(page, "release")).toHaveCSS("opacity", "1");
  await page.getByRole("checkbox", { name: "Conflicts only" }).check();
  await expect(node(page, "github")).toHaveCSS("opacity", "1");
  await expect(node(page, "release")).toHaveCSS("opacity", "0.15");
});

test("clearing Show disabled hides what is off", async ({ page, open }) => {
  await openMap(page, open);
  await expect(node(page, "fmt@acme")).toBeVisible();
  await page.getByRole("checkbox", { name: "Show disabled" }).uncheck();
  await expect(node(page, "fmt@acme")).toHaveCount(0);
  await expect(node(page, "github")).toBeVisible();
});

test("zoom buttons stop at their limits and the percentage resets", async ({ page, open }) => {
  await openMap(page, open);
  const zoomIn = zoomButton(page, "Zoom in");
  const zoomOut = zoomButton(page, "Zoom out");
  for (let i = 0; i < 10; i++) await zoomIn.click();
  await expect(percent(page)).toHaveText("200%");
  await expect(zoomIn).toBeDisabled();
  for (let i = 0; i < 15; i++) await zoomOut.click();
  await expect(percent(page)).toHaveText("50%");
  await expect(zoomOut).toBeDisabled();
  await percent(page).click();
  await expect(percent(page)).toHaveText("100%");
});

test("the map zooms by keys, Ctrl+wheel and Fit", async ({ page, open }) => {
  await openMap(page, open);
  await map(page).focus();
  await page.keyboard.press("+");
  await expect(percent(page)).toHaveText("110%");
  await page.keyboard.press("-");
  await page.keyboard.press("-");
  await expect(percent(page)).toHaveText("90%");
  await page.keyboard.press("0");
  await expect(percent(page)).toHaveText("100%");

  await map(page).hover();
  await page.keyboard.down("ControlOrMeta");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("ControlOrMeta");
  await expect(percent(page)).toHaveText("110%");

  for (let i = 0; i < 9; i++) await zoomButton(page, "Zoom in").click();
  await expect(percent(page)).toHaveText("200%");
  await zoomButton(page, "Fit the map in view").click();
  await expect(percent(page)).toHaveText(/^([5-9]\d|100)%$/);
});

test("hover highlights what is linked, a click pins it and Escape clears", async ({ page, open }) => {
  await openMap(page, open);
  await expect(prompt(page)).toBeVisible();
  await node(page, "github").hover();
  await expect(detail(page)).toHaveText("github");
  await expect(node(page, "github")).toHaveCSS("opacity", "1");
  await expect(node(page, "Project local \\(app\\)")).toHaveCSS("opacity", "1");
  await expect(node(page, "release")).toHaveCSS("opacity", "0.15");
  await page.mouse.move(0, 0);
  await expect(prompt(page)).toBeVisible();
  await expect(node(page, "release")).toHaveCSS("opacity", "1");

  await node(page, "github").click();
  await page.mouse.move(0, 0);
  await expect(node(page, "github")).toHaveAttribute("aria-pressed", "true");
  await expect(detail(page)).toHaveText("github");
  await expect(node(page, "release")).toHaveCSS("opacity", "0.15");
  await page.keyboard.press("Escape");
  await expect(node(page, "github")).toHaveAttribute("aria-pressed", "false");
  await expect(prompt(page)).toBeVisible();
  await expect(node(page, "release")).toHaveCSS("opacity", "1");
});

test("selecting a plugin opens it into its members until another selection", async ({ page, open }) => {
  await openMap(page, open);
  const folded = node(page, "kit · 12 skills");
  const members = map(page).getByRole("button", { name: /^kit:/ });
  await expect(folded).toBeVisible();
  await expect(members).toHaveCount(0);
  await node(page, "kit@acme").click();
  await expect(folded).toHaveCount(0);
  await expect(members).toHaveCount(12);
  await node(page, "github").click();
  await expect(members).toHaveCount(0);
  await expect(folded).toBeVisible();
});

test("Open on Home goes to the pinned item", async ({ page, open }) => {
  await openMap(page, open);
  await node(page, "release").click();
  await page.getByRole("link", { name: "Open on Home" }).click();
  await expect(inspector(page, "release")).toBeVisible();
  expect(decodeURIComponent(new URL(page.url()).hash)).toMatch(/^#\/home\/.*skills\/release\/SKILL\.md/);
});
