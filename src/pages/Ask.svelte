<script module lang="ts">
  import { newTurn, type Turn } from "../lib/claude/ask.svelte";

  // Kept at module level so the conversation, Stop and a refusal survive a trip to another page.
  let turns = $state<Turn[]>([]);
  let nextId = 0;
  let controller: AbortController | null = null;
</script>

<script lang="ts">
  import { app } from "../lib/state.svelte";
  import { href, route } from "../lib/router.svelte";
  import { getSample, type Sample } from "../lib/platform/claude";
  import { applyEntry } from "../lib/claude/apply";
  import { askState, runTurn, writer } from "../lib/claude/ask.svelte";
  import ProposalCard from "../components/ProposalCard.svelte";
  import ProposalGroup from "../components/ProposalGroup.svelte";
  import Markdown from "../components/Markdown.svelte";
  import Icon from "../components/Icon.svelte";
  import { proposalAnchor, segments } from "../lib/views/segments";

  let sample = $state<Sample | null | undefined>(undefined);
  getSample().then((s) => (sample = s));

  let input = $state("");
  const running = $derived(turns.some((t) => t.status === "running"));
  const scoped = $derived(route.param ? app.items.find((i) => i.id === route.param) : undefined);

  async function send() {
    const prompt = input.trim();
    if (!prompt || running || !sample || askState.blocked) return;
    input = "";
    turns.push(newTurn(nextId++, prompt));
    const t = turns[turns.length - 1];
    const ctl = (controller = new AbortController());
    try {
      await runTurn(t, sample, turns.slice(0, -1), { scope: scoped }, ctl.signal);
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

{#snippet proposed(t: Turn)}
  {#if t.proposals.length > 1}
    <ProposalGroup entries={t.proposals} prompt={t.prompt} {writer} />
  {:else}
    {#each t.proposals as e}<ProposalCard entry={e} onapply={() => applyEntry(writer, e, t.prompt)} ondiscard={() => (e.status = "discarded")} />{/each}
  {/if}
{/snippet}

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
      <div class="empty-state">
        <Icon name="sparkle" size={32} />
        <h2>Start a conversation</h2>
        <p class="muted">Ask for a review of your config, or describe a change. Claude proposes changes as cards. Nothing is written until you apply one.</p>
      </div>
    {/if}

    <div class="log">
      {#each turns as t (t.id)}
        <div class="you"><Markdown text={t.prompt} /></div>
        {@const segs = segments(t.text, t.events)}
        {@const anchor = proposalAnchor(segs)}
        <div class="answer">
          {#each segs as s, i}
            {#if s.t === "text"}<Markdown text={s.v} />{:else}<span class="chip" class:bad={!s.e.ok}>{s.e.label}</span>{/if}
            {#if i === anchor}{@render proposed(t)}{/if}
          {:else}
            {#if t.status === "running"}<p class="muted">Thinking…</p>{/if}
          {/each}
          {#each t.rejected as r}<p class="callout warn">A proposed change was refused: {r}</p>{/each}
          {#if anchor < 0}{@render proposed(t)}{/if}
          {#if t.status === "stopped"}<p class="muted">Stopped.</p>{/if}
          {#if t.truncated}<p class="muted">The answer was cut short.</p>{/if}
          {#if t.error}<p class="callout err">{t.error}</p>{/if}
          {#if t.model}<small class="muted">{t.model}</small>{/if}
        </div>
      {/each}
    </div>

    {#if askState.blocked}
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
    --text-2: var(--sel-text);
    --text-3: var(--sel-text);
  }
  .answer {
    display: grid;
    /* a long unbroken word must wrap, not widen the column past the page */
    grid-template-columns: minmax(0, 1fr);
    overflow-wrap: anywhere;
    gap: var(--s2);
  }
  .chip {
    justify-self: start;
    padding: 0 var(--s2);
    border-radius: var(--r-sm);
    background: var(--sel);
    --text-2: var(--sel-text);
    --text-3: var(--sel-text);
    color: var(--sel-text);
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
    box-shadow: var(--shadow-sm);
  }
  textarea {
    flex: 1;
    resize: vertical;
  }
</style>
