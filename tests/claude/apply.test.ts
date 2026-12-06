import { describe, expect, it } from "vitest";
import { applyEntry, applySelected, type ProposalEntry, type Writer } from "../../src/lib/claude/apply";
import { HistoryStore } from "../../src/lib/history/store";
import { writeJsonKey, writeText, type Ctx, type WriteResult } from "../../src/lib/write";
import { createMemoryHost } from "../support/memory-host";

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

  it("ignores an entry added to the list while applying", async () => {
    const es = [keyed("/a.json", "a")];
    const late = keyed("/a.json", "late");
    const { w, calls } = writer((_, n) => {
      if (n === 1) es.push(late);
      return ok;
    });
    await applySelected(w, es, "q");
    expect(late.status).toBe("open");
    expect(calls).toEqual(["/a.json:a"]);
  });

  it("skips an entry the user unticks while applying", async () => {
    const es = [keyed("/a.json", "a"), keyed("/a.json", "b"), keyed("/a.json", "c")];
    const { w, calls } = writer((_, n) => {
      if (n === 1) es[1].include = false;
      return ok;
    });
    await applySelected(w, es, "q");
    expect(es.map((e) => e.status)).toEqual(["applied", "open", "applied"]);
    expect(calls).toEqual(["/a.json:a", "/a.json:c"]);
  });

  it("applies two entries on the same file in order", async () => {
    const es = [keyed("/a.json", "a"), keyed("/a.json", "b")];
    const { w, calls } = writer();
    await applySelected(w, es, "q");
    expect(calls).toEqual(["/a.json:a", "/a.json:b"]);
  });
});

describe("group apply against the real write path", () => {
  const F = "/Users/exo/.claude/settings.json";
  const setup = async () => {
    const host = createMemoryHost({ [F]: '{"a":1,"b":1}\n' });
    const ctx: Ctx = { host, store: await HistoryStore.open(host, "/app/history") };
    const w: Writer = {
      writeKey: (file, keyPath, value, base, _s, prompt) => writeJsonKey(ctx, file, keyPath, value, base, "claude", prompt === undefined ? undefined : { prompt }),
      writeFile: (path, text, baseHash, _s, prompt) => writeText(ctx, path, text, baseHash, "claude", prompt === undefined ? undefined : { prompt }),
    };
    return { host, w };
  };
  const entry = (key: string, base: unknown, value: unknown): ProposalEntry => ({
    p: { itemId: key, file: F, keyPath: [key], before: "", after: "", reason: "", value, base },
    status: "open",
    include: true,
  });

  it("conflicts a second entry on the same key and leaves a later entry open", async () => {
    const { host, w } = await setup();
    const es = [entry("a", 1, 2), entry("a", 1, 3), entry("b", 1, 9)];
    await applySelected(w, es, "q");
    expect(es.map((e) => e.status)).toEqual(["applied", "conflict", "open"]);
    expect(JSON.parse(host.files.get(F)!)).toEqual({ a: 2, b: 1 });
  });

  it("applies entries on different keys of one file and keeps both changes", async () => {
    const { host, w } = await setup();
    const es = [entry("a", 1, 2), entry("b", 1, 3)];
    await applySelected(w, es, "q");
    expect(es.map((e) => e.status)).toEqual(["applied", "applied"]);
    expect(JSON.parse(host.files.get(F)!)).toEqual({ a: 2, b: 3 });
  });

  it("leaves sibling entries untouched when one is applied or discarded", async () => {
    const { host, w } = await setup();
    const es = [entry("a", 1, 2), entry("b", 1, 3), entry("c", undefined, 4)];
    await applyEntry(w, es[0], "q");
    es[1].status = "discarded";
    expect(es.map((e) => e.status)).toEqual(["applied", "discarded", "open"]);
    expect(es[2].include).toBe(true);
    expect(es[2].failure).toBeUndefined();
    expect(JSON.parse(host.files.get(F)!)).toEqual({ a: 2, b: 1 });
  });
});
