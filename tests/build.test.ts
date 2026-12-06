import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";

let html = "";

beforeAll(() => {
  execSync("npx vite build", { stdio: "pipe" });
  html = existsSync("dist/index.html") ? readFileSync("dist/index.html", "utf8") : "";
}, 60_000);

test("builds a single index.html", () => {
  expect(html).not.toBe("");
});

test("has title and full-access manifest", () => {
  expect(html).toContain("<title>ClaudeConfigKit</title>");
  expect(html).toMatch(/id="claude-artifacts-manifest"[^>]*>[^<]*"full-access"/);
});

test("inlines all scripts and styles", () => {
  expect(html).not.toMatch(/<script[^>]*\ssrc=/);
  expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*href=/);
});

test("landing has the inline logo and a GitHub link without remote assets", () => {
  expect(html).toContain("https://github.com/eXodes/claudeconfigkit");
  expect(html).toContain("View on GitHub");
  expect(html).toContain("noopener noreferrer");
  expect(html).not.toMatch(/<img[^>]*\ssrc="https?:/);
});

test("inlines the package version", () => {
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  expect(html).toContain(`v${version}`);
});
