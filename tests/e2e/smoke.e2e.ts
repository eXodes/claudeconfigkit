import { expect, test } from "./fixtures";

test("the mock app boots to Home", async ({ page, open }) => {
  await open();
  await expect(page.getByRole("navigation")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/error|warning|All clear/);
});
