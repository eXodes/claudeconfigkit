<script module lang="ts">
  import type { ProposalEntry } from "../lib/claude/apply";
  import type { ToolEvent } from "../lib/views/segments";

  type Turn = {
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

  // Kept at module level so the conversation, Stop and a refusal survive a trip to another page.
  let turns = $state<Turn[]>([]);
  let nextId = 0;
  let blocked = $state(false);
  let controller: AbortController | null = null;
</script>

<script lang="ts">
  import { app } from "../lib/state.svelte";
  import { href, route } from "../lib/router.svelte";
  import { getSample, type Sample, type SampleError, type SampleMessage } from "../lib/platform/claude";
  import { makeTools, proposalNote, sampleOptions } from "../lib/claude/tools";
  import { applyEntry, type Writer } from "../lib/claude/apply";
  import ProposalCard from "../components/ProposalCard.svelte";
  import ProposalGroup from "../components/ProposalGroup.svelte";
  import Markdown from "../components/Markdown.svelte";
  import { segments, toolLabel } from "../lib/views/segments";

  const INSTRUCTIONS = `You are the assistant inside ClaudeConfigKit, a Mac app for viewing and editing Claude Code and Claude Desktop configuration.
Use the tools to look at the user's config: list_items, read_item and list_findings. Secrets are replaced by ‹redacted›. Never ask for them.
To suggest an edit, call propose_change. The user sees each proposal as a diff card and decides whether to apply it. You cannot write files yourself. Keep ‹redacted› exactly where it appears so the real value is kept.
Plugins, skills, MCP servers and extensions cannot be edited here. For those, tell the user which action to use on the item (add, remove, enable, disable).
A line starting [Proposals: ...] on an earlier answer records what the user did with your proposals. Do not propose a discarded change again unless the user asks. Never write a [Proposals: ...] line yourself; only the app adds it.
Answer in short paragraphs. You may use simple Markdown: **bold**, \`code\`, headings, horizontal rules, - or 1. lists (nested too), tables, > blockquotes, and \`\`\` fenced blocks. Refer to items by name and file.`;

  let sample = $state<Sample | null | undefined>(undefined);
  getSample().then((s) => (sample = s));

  let input = $state("");
  const running = $derived(turns.some((t) => t.status === "running"));
  const scoped = $derived(route.param ? app.items.find((i) => i.id === route.param) : undefined);

  function messages(prompt: string): SampleMessage[] {
    const out: SampleMessage[] = [];
    for (const t of turns.slice(0, -1)) {
      if (!t.text) continue;
      const note = proposalNote(t.proposals, app.host?.home, app.prefs.redactPatterns);
      out.push({ role: "user", content: t.prompt }, { role: "assistant", content: note ? `${t.text}\n\n${note}` : t.text });
    }
    const scope = scoped ? `\n\nThe user opened this from the item "${scoped.name}" (${scoped.kind}, id ${scoped.id}, file ${scoped.file}). Start there.` : "";
    out.push({ role: "user", content: `${INSTRUCTIONS}${scope}\n\nUser request:\n${prompt}` });
    return out;
  }

  // Entries live in $state, so plain copies go to the writer.
  const writer: Writer = {
    writeKey: (file, keyPath, value, base, source, prompt) => app.writeKey(file, keyPath, $state.snapshot(value), $state.snapshot(base), source, prompt),
    writeFile: (path, text, baseHash, source, prompt) => app.writeFile(path, text, baseHash, source, prompt),
  };

  async function send() {
    const prompt = input.trim();
    if (!prompt || running || !sample || blocked) return;
    input = "";
    turns.push({ id: nextId++, prompt, text: "", status: "running", proposals: [], rejected: [], events: [] });
    const t = turns[turns.length - 1];
    const ctl = (controller = new AbortController());
    const tools = makeTools(() => ({ items: app.items, findings: app.findings, read: (p) => app.host.read(p) }), (p) => t.proposals.push({ p, status: "open", include: true }), app.prefs.redactPatterns).map((tool) => ({
      ...tool,
      async execute(i: unknown) {
        const at = t.text.length;
        const id = (i as { item_id?: unknown } | null)?.item_id;
        const label = toolLabel(tool.name, i, typeof id === "string" ? app.items.find((x) => x.id === id)?.name : undefined);
        // Reserve the chip's place at call start so parallel calls keep call order.
        const k = t.events.push({ name: tool.name, label, ok: true, at }) - 1;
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
      const r = await sample(messages(prompt), { ...sampleOptions(app.prefs.claude), tools, signal: ctl.signal, cache: false, onText: (u) => (t.text = u.text) });
      Object.assign(t, { text: r.text, truncated: r.truncated, model: r.modelApplied, status: "done" });
    } catch (e) {
      const err = (e ?? {}) as SampleError;
      if (typeof err.text === "string" && err.text) t.text = err.text;
      if (ctl.signal.aborted) t.status = "stopped";
      else {
        t.status = "error";
        if (err.code === "not_granted") blocked = true;
        t.error =
          err.code === "not_granted" ? "Claude is not allowed for this app." : err.code === "rate_limited" ? "Claude is busy. Try again in a minute." : (err.message ?? String(e));
      }
    } finally {
      if (controller === ctl) controller = null;
    }
  }

  function onkey(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      void send();
    }
  }
</script>

<div class="page ask">
  <header class="page-head">
    <h1>Ask Claude</h1>
    {#if turns.length}<button onclick={() => (turns = [])} disabled={running}>New conversation</button>{/if}
  </header>

  {#if sample === null}
    <p class="muted">Claude is not available here, so Ask Claude is off. Local checks still run.</p>
  {:else}
    {#if scoped}
      <p class="scope">About <strong>{scoped.name}</strong> <code>{scoped.file}</code> <a href={href("ask")}>Clear</a></p>
    {/if}
    {#if !turns.length}
      <p class="muted">Ask for a review of your config, or describe a change. Claude proposes changes as cards. Nothing is written until you apply one.</p>
    {/if}

    <div class="log">
      {#each turns as t (t.id)}
        <div class="you"><Markdown text={t.prompt} /></div>
        <div class="answer">
          {#each segments(t.text, t.events) as s}
            {#if s.t === "text"}<Markdown text={s.v} />{:else}<span class="chip" class:bad={!s.e.ok}>{s.e.label}</span>{/if}
          {:else}
            {#if t.status === "running"}<p class="muted">Thinking…</p>{/if}
          {/each}
          {#each t.rejected as r}<p class="callout warn">A proposed change was refused: {r}</p>{/each}
          {#if t.proposals.length > 1}
            <ProposalGroup entries={t.proposals} prompt={t.prompt} {writer} />
          {:else}
            {#each t.proposals as e}<ProposalCard entry={e} onapply={() => applyEntry(writer, e, t.prompt)} ondiscard={() => (e.status = "discarded")} />{/each}
          {/if}
          {#if t.status === "stopped"}<p class="muted">Stopped.</p>{/if}
          {#if t.truncated}<p class="muted">The answer was cut short.</p>{/if}
          {#if t.error}<p class="callout err">{t.error}</p>{/if}
          {#if t.model}<small class="muted">{t.model}</small>{/if}
        </div>
      {/each}
    </div>

    {#if blocked}
      <p class="muted">Claude is not allowed for this app, so Ask Claude is off.</p>
    {:else}
      <div class="compose">
        <textarea bind:value={input} onkeydown={onkey} rows="3" placeholder="Ask about your config or describe a change" disabled={sample === undefined}></textarea>
        {#if running}
          <button onclick={() => controller?.abort()}>Stop</button>
        {:else}
          <button class="primary" onclick={send} disabled={!input.trim() || !sample}>Send</button>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .ask {
    display: flex;
    flex-direction: column;
    gap: var(--s3);
    max-width: 52rem;
  }
  .page-head {
    margin-bottom: 0;
  }
  p {
    margin: 0;
  }
  .scope code {
    color: var(--text-2);
    font-size: var(--t-sm);
  }
  .scope a {
    color: var(--link);
    margin-left: var(--s2);
  }
  .log {
    display: grid;
    gap: var(--s3);
  }
  .you {
    justify-self: end;
    max-width: 80%;
    padding: var(--s2) var(--s3);
    border-radius: var(--r-md);
    background: var(--sel);
  }
  .answer {
    display: grid;
    gap: var(--s2);
  }
  .chip {
    justify-self: start;
    padding: 0 var(--s2);
    border-radius: var(--r-sm);
    background: var(--sel);
    color: var(--text-2);
    font-size: var(--t-sm);
  }
  .chip.bad {
    color: var(--warn);
    background: var(--warn-bg);
  }
  .compose {
    display: flex;
    gap: var(--s2);
    align-items: flex-end;
    position: sticky;
    bottom: 0;
    padding: var(--s2);
    border-radius: var(--r-md);
    background: var(--panel);
    box-shadow: var(--shadow-1);
  }
  textarea {
    flex: 1;
    resize: vertical;
  }
</style>
