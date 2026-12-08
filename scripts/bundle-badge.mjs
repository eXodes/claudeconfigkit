import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const BADGE = /(badge\/bundle-).*?(-blue\))/;

/**
 * @param {string} readme
 * @param {Buffer} html
 */
export function withBundleSize(readme, html) {
  if (!BADGE.test(readme)) throw new Error("README has no bundle badge");
  /** @param {number} bytes */
  const kb = (bytes) => `${Math.round(bytes / 1000)}%20kB`;
  return readme.replace(BADGE, `$1${kb(html.length)}%20(${kb(gzipSync(html).length)}%20gzip)$2`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  writeFileSync("README.md", withBundleSize(readFileSync("README.md", "utf8"), readFileSync("dist/index.html")));
}
