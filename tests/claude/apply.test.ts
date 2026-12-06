import { describe, expect, it } from "vitest";
import { applyEntry, applySelected, type ProposalEntry, type Writer } from "../../src/lib/claude/apply";
import type { WriteResult } from "../../src/lib/write";

const ok = { ok: true, entry: {} } as unknown as WriteResult;
const keyed = (file: string, key: string): ProposalEntry => ({
  p: { itemId: key, file, keyPath: [key], before: "", after: "", reason: "", value: 1, base: 0 },
  status: "open",
  include: true,
});
const writer = (res: (file: string, n: number) => WriteResult | Promise<WriteResult> = () => ok) => {
  const calls: string[] = [];
  const w: Writer = {
    async writeKey(file, keyPath) {
      calls.push(`${file}:${keyPath.join(".")}`);
      return res(file, calls.length);
    },
    async writeFile(path) {
      calls.push(path);
      return res(path, calls.length);
    },
  };
  return { w, calls };
};
const conflict = (current: string): WriteResult => ({ ok: false, reason: "conflict", message: "changed", current });

describe("applyEntry", () => {
  it("marks an entry applied on success", async () => {
    const e = keyed("/a.json", "a");
    await applyEntry(writer().w, e, "q");
    expect(e.status).toBe("applied");
  });

  it("sets conflict with the current value", async () => {
    const e = keyed("/a.json", "a");
    await applyEntry(writer(() => conflict('{"a":2}')).w, e, "q");
    expect(e.status).toBe("conflict");
    expect(e.current).toBe("2");
  });

  it("uses the whole file text as current for text proposals", async () => {
    const e: ProposalEntry = { p: { itemId: "x", file: "/a.md", before: "old", after: "new", reason: "" }, status: "open", include: true };
    await applyEntry(writer(() => conflict("disk")).w, e, "q");
    expect(e.status).toBe("conflict");
    expect(e.current).toBe("disk");
  });

  it("keeps open with a failure message on a non-conflict failure", async () => {
    const e = keyed("/a.json", "a");
    await applyEntry(writer(() => ({ ok: false, reason: "io", message: "disk full" })).w, e, "q");
    expect(e.status).toBe("open");
    expect(e.failure).toBe("disk full");
  });

  it("keeps open with a failure message on a thrown error", async () => {
    const e = keyed("/a.json", "a");
    await applyEntry(writer(() => Promise.reject(new Error("boom"))).w, e, "q");
    expect(e.status).toBe("open");
    expect(e.failure).toBe("Apply failed: boom");
  });
});

describe("applySelected", () => {
  it("stops at the first conflict and leaves later entries open", async () => {
    const es = [keyed("/a.json", "a"), keyed("/a.json", "b"), keyed("/a.json", "c")];
    const { w, calls } = writer((_, n) => (n === 2 ? conflict('{"b":9}') : ok));
    await applySelected(w, es, "q");
    expect(es.map((e) => e.status)).toEqual(["applied", "conflict", "open"]);
    expect(calls).toHaveLength(2);
  });

  it("stops at the first failure", async () => {
    const es = [keyed("/a.json", "a"), keyed("/a.json", "b")];
    await applySelected(writer((_, n) => (n === 1 ? { ok: false, reason: "io", message: "no" } : ok)).w, es, "q");
    expect(es.map((e) => e.status)).toEqual(["open", "open"]);
    expect(es[0].failure).toBe("no");
  });

  it("skips entries with include false and entries not open", async () => {
    const es = [keyed("/a.json", "a"), keyed("/a.json", "b"), keyed("/a.json", "c")];
    es[0].include = false;
    es[1].status = "discarded";
    const { w, calls } = writer();
    await applySelected(w, es, "q");
    expect(es.map((e) => e.status)).toEqual(["open", "discarded", "applied"]);
    expect(calls).toEqual(["/a.json:c"]);
  });

  it("applies two entries on the same file in order", async () => {
    const es = [keyed("/a.json", "a"), keyed("/a.json", "b")];
    const { w, calls } = writer();
    await applySelected(w, es, "q");
    expect(calls).toEqual(["/a.json:a", "/a.json:b"]);
  });
});
