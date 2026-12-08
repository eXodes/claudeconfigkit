import { expect, it } from "vitest";
import { desktopLink } from "../../src/lib/platform/desktop-link";

it("links an artifact's own host to its page in Claude Desktop", () => {
  expect(desktopLink("00000000-0000-4000-8000-000000000001.frame.claudeusercontent.com")).toBe(
    "https://claude.ai/desktop/artifact/111111114bZ6BZRUqUqZep",
  );
});

it.each(["", "localhost", "claude.ai", "00000000-0000-4000-8000-000000000001.example.com"])("gives no link for %j", (host) => {
  expect(desktopLink(host)).toBeNull();
});
