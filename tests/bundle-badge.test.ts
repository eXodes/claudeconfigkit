import { gzipSync } from "node:zlib";
import { expect, test } from "vitest";
import { withBundleSize } from "../scripts/bundle-badge.mjs";

const line = "![Bundle size](https://img.shields.io/badge/bundle-1%20kB%20(1%20kB%20gzip)-blue)";
const html = Buffer.alloc(337_523, "a");
const gzip = Math.round(gzipSync(html).length / 1000);

test("writes the raw and gzip size into the badge", () => {
  expect(withBundleSize(`x\n${line}\ny`, html)).toBe(
    `x\n${line.replace("1%20kB%20(1%20kB", `338%20kB%20(${gzip}%20kB`)}\ny`,
  );
});

test("fails when the README has no bundle badge", () => {
  expect(() => withBundleSize("no badge", html)).toThrow("bundle badge");
});
