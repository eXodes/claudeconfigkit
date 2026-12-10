import { app } from "../state.svelte";
import type { Sample, SampleError, SampleMessage } from "../platform/claude";
import type { Item } from "../scan/model";
import type { ProposalEntry, Writer } from "./apply";
import { makeTools, proposalNote, sampleOptions } from "./tools";
import { toolLabel, type ToolEvent } from "../views/segments";

export type Turn = {
  id: number;
  prompt: string;
  text: string;
  status: "running" | "done" | "stopped" | "error";
  error?: string;
  model?: string;
  truncated?: boolean;
  proposals: ProposalEntry[];
  rejected: string[];
  events: ToolEvent[];
};

export const askState = $state({ blocked: false });

const INSTRUCTIONS = `You are the assistant inside ClaudeConfigKit, a Mac app for viewing and editing Claude Code and Claude Desktop configuration.
Use the tools to look at the user's config: list_items, read_item and list_findings. Secrets are replaced by ‹redacted›. Never ask for them.
To suggest an edit, call propose_change. The user sees each proposal as a diff card and decides whether to apply it. You cannot write files yourself. Keep ‹redacted› exactly where it appears so the real value is kept.
Plugins, skills, MCP servers and extensions cannot be edited here. For those, tell the user which action to use on the item (add, remove, enable, disable, install).
A line starting [Proposals: ...] on an earlier answer records what the user did with your proposals. Do not propose a discarded change again unless the user asks. Never write a [Proposals: ...] line yourself; only the app adds it.
Answer in short paragraphs. You may use simple Markdown: **bold**, \`code\`, headings, horizontal rules, - or 1. lists (nested too), tables, > blockquotes, and \`\`\` fenced blocks. Refer to items by name and file.`;

const QUICK = "The user sees only your proposals, not your text. Make every change with propose_change.";

export const newTurn = (id: number, prompt: string): Turn => ({ id, prompt, text: "", status: "running", proposals: [], rejected: [], events: [] });

export function buildMessages(prompt: string, history: Turn[], o: { scope?: Item; quick?: boolean; home?: string; redact: string[] }): SampleMessage[] {
  const out: SampleMessage[] = [];
  for (const t of history) {
    if (!t.text) continue;
    const note = proposalNote(t.proposals, o.home, o.redact);
    out.push({ role: "user", content: t.prompt }, { role: "assistant", content: note ? `${t.text}\n\n${note}` : t.text });
  }
  const scope = o.scope ? `\n\nThe user opened this from the item "${o.scope.name}" (${o.scope.kind}, id ${o.scope.id}, file ${o.scope.file}). Start there.` : "";
  out.push({ role: "user", content: `${INSTRUCTIONS}${o.quick ? `\n${QUICK}` : ""}${scope}\n\nUser request:\n${prompt}` });
  return out;
}

// Entries live in $state, so plain copies go to the writer.
export const writer: Writer = {
  writeKey: (file, keyPath, value, base, source, prompt) => app.writeKey(file, keyPath, $state.snapshot(value), $state.snapshot(base), source, prompt),
  writeFile: (path, text, baseHash, source, prompt) => app.writeFile(path, text, baseHash, source, prompt),
};

// `t` must already live in reactive state; the caller owns the AbortController.
export async function runTurn(t: Turn, sample: Sample, history: Turn[], o: { scope?: Item; quick?: boolean }, signal: AbortSignal): Promise<void> {
  const tools = makeTools(() => ({ items: app.items, findings: app.findings, read: (p) => app.host.read(p) }), (p) => t.proposals.push({ p, status: "open", include: true }), app.prefs.redactPatterns).map((tool) => ({
    ...tool,
    async execute(i: unknown) {
      const at = t.text.length;
      const id = (i as { item_id?: unknown } | null)?.item_id;
      const label = toolLabel(tool.name, i, typeof id === "string" ? app.items.find((x) => x.id === id)?.name : undefined);
      // Reserve the chip's place at call start so parallel calls keep call order.
      const k = t.events.push({ name: tool.name, label, ok: true, at, itemId: tool.name === "read_item" && typeof id === "string" ? id : undefined }) - 1;
      try {
        const r = (await tool.execute(i)) as { ok?: boolean; error?: string };
        if (tool.name === "propose_change" && !r?.ok && r?.error) t.rejected.push(r.error);
        t.events[k].ok = r?.ok !== false;
        return r;
      } catch (e) {
        t.events[k].ok = false;
        throw e;
      }
    },
  }));
  try {
    const messages = buildMessages(t.prompt, history, { scope: o.scope, quick: o.quick, home: app.host?.home, redact: app.prefs.redactPatterns });
    const r = await sample(messages, { ...sampleOptions(app.prefs.claude), tools, signal, cache: false, onText: (u) => (t.text = u.text) });
    Object.assign(t, { text: r.text, truncated: r.truncated, model: r.modelApplied, status: "done" });
  } catch (e) {
    const err = (e ?? {}) as SampleError;
    if (typeof err.text === "string" && err.text) t.text = err.text;
    if (signal.aborted) t.status = "stopped";
    else {
      t.status = "error";
      if (err.code === "not_granted") askState.blocked = true;
      t.error = err.code === "not_granted" ? "Claude is not allowed for this app." : err.code === "rate_limited" ? "Claude is busy. Try again in a minute." : (err.message ?? String(e));
    }
  }
}
