import { sha256 } from "../history/hash";
import { getAt, parseJson } from "../json/keypath";
import type { WriteResult } from "../write";
import type { Proposal } from "./tools";
import { errorText } from "../util";

export type ProposalStatus = "open" | "applying" | "applied" | "discarded" | "conflict";
export type ProposalEntry = { p: Proposal; status: ProposalStatus; include: boolean; failure?: string; current?: string };
export type Writer = {
  writeKey(file: string, keyPath: string[], value: unknown, base: unknown, source: "claude", prompt?: string): Promise<WriteResult>;
  writeFile(path: string, text: string, baseHash: string | null, source: "claude", prompt?: string): Promise<WriteResult>;
};

// applyEntry mutates the status, which narrowing cannot see across the await.
const statusOf = (e: ProposalEntry): ProposalStatus => e.status;
const pretty = (v: unknown) => (v === undefined ? "" : JSON.stringify(v, null, 2));

export async function applyEntry(w: Writer, e: ProposalEntry, prompt: string): Promise<void> {
  const { p } = e;
  e.status = "applying";
  e.failure = undefined;
  try {
    const r = p.keyPath
      ? await w.writeKey(p.file, p.keyPath, p.value, p.base, "claude", prompt)
      : await w.writeFile(p.file, p.after, await sha256(p.before), "claude", prompt);
    if (r.ok) {
      e.status = "applied";
    } else if (r.reason !== "conflict") {
      e.failure = r.message;
      e.status = "open";
    } else {
      const parsed = p.keyPath && r.current !== undefined ? parseJson(r.current) : null;
      e.current = p.keyPath ? (parsed?.ok ? pretty(getAt(parsed.value, p.keyPath)) : "") : (r.current ?? "");
      e.status = "conflict";
    }
  } catch (err) {
    e.failure = `Apply failed: ${errorText(err)}`;
    e.status = "open";
  }
}

// Runs in order so a later entry on the same file sees the earlier write and conflicts instead of overwriting it.
export async function applySelected(w: Writer, entries: ProposalEntry[], prompt: string): Promise<void> {
  // Snapshot at click time: a proposal that arrives mid-apply was never seen by the user.
  for (const e of entries.filter((x) => x.include && x.status === "open")) {
    if (!e.include || e.status !== "open") continue;
    await applyEntry(w, e, prompt);
    if (statusOf(e) === "conflict" || e.failure) return;
  }
}
