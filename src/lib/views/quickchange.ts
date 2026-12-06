import type { Turn } from "../claude/ask.svelte";
import type { ProposalEntry } from "../claude/apply";

export type QuickView = { proposals: ProposalEntry[]; rejected: string[]; error?: string; running: boolean; empty: boolean; stopped: boolean; truncated: boolean };

export function quickView(t: Turn | null): QuickView {
  if (!t) return { proposals: [], rejected: [], error: undefined, running: false, empty: false, stopped: false, truncated: false };
  return {
    proposals: t.proposals,
    rejected: t.rejected,
    error: t.error,
    running: t.status === "running",
    empty: t.status === "done" && !t.proposals.length && !t.rejected.length,
    stopped: t.status === "stopped",
    truncated: Boolean(t.truncated),
  };
}
