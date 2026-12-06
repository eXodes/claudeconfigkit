import type { Turn } from "../claude/ask.svelte";
import type { ProposalEntry } from "../claude/apply";

export function quickView(t: Turn | null): { proposals: ProposalEntry[]; rejected: string[]; error?: string; running: boolean; empty: boolean } {
  if (!t) return { proposals: [], rejected: [], error: undefined, running: false, empty: false };
  return {
    proposals: t.proposals,
    rejected: t.rejected,
    error: t.error,
    running: t.status === "running",
    empty: t.status === "done" && !t.proposals.length && !t.rejected.length,
  };
}
