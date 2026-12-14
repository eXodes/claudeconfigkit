import { test as base, expect, type Locator, type Page } from "@playwright/test";

type Fixtures = {
  open: (params?: Record<string, string>, hash?: string) => Promise<void>;
  file: (path: string) => Promise<string | null>;
  trashed: () => Promise<string[]>;
  execs: () => Promise<string[]>;
  history: () => Promise<{ source: string; files: string[] }[]>;
  allowErrors: (re: RegExp) => void;
  allowed: RegExp[];
  consoleErrors: void;
};

export const test = base.extend<Fixtures>({
  open: async ({ page }, use) => {
    await use(async (params = {}, hash = "") => {
      const query = new URLSearchParams(params).toString();
      await page.goto(`/tests/mock/${query ? `?${query}` : ""}${hash && !hash.startsWith("#") ? `#${hash}` : hash}`);
      await page.waitForFunction(() => window.mockReady);
    });
  },
  file: async ({ page }, use) => {
    await use((path) => page.evaluate((p) => window.mockHost.files.get(p) ?? null, path));
  },
  trashed: async ({ page }, use) => {
    await use(() => page.evaluate(() => [...window.mockHost.trashed]));
  },
  execs: async ({ page }, use) => {
    await use(() => page.evaluate(() => [...window.mockHost.execs]));
  },
  history: async ({ page }, use) => {
    await use(() =>
      page.evaluate(async () => (await window.mockApp.store.entries()).map((e) => ({ source: e.source, files: e.files.map((f) => f.path) }))),
    );
  },
  allowed: async ({}, use) => {
    await use([]);
  },
  allowErrors: async ({ allowed }, use) => {
    await use((re) => {
      allowed.push(re);
    });
  },
  consoleErrors: [
    async ({ page, allowed }, use) => {
      const errors: string[] = [];
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      page.on("pageerror", (e) => errors.push(e.message));
      await use();
      expect(errors.filter((e) => !allowed.some((re) => re.test(e))), "console errors and page errors").toEqual([]);
    },
    { auto: true },
  ],
});

export const inspector = (page: Page, name: string) => page.getByRole("article").filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) });

export async function openRow(page: Page, section: string, group: string, name: RegExp): Promise<Locator> {
  const top = page.getByRole("group").filter({ has: page.getByText(section, { exact: true }) }).first();
  await top.getByText(section, { exact: true }).click();
  await top.getByText(new RegExp(`^${group} \\d+$`)).click();
  const row = top.getByRole("link", { name });
  await row.click();
  return row;
}

export { expect };
