<script module lang="ts">
  import { newTurn, type Turn } from "../lib/claude/ask.svelte";

  // Module level so a request, its result and Stop survive Overview unmounting.
  let turn = $state<Turn | null>(null);
  let nextId = 0;
  let controller: AbortController | null = null;
</script>

<script lang="ts">
  import { slide } from "svelte/transition";
  import { dur } from "../lib/motion";
  import { getSample, type Sample } from "../lib/platform/claude";
  import { applyEntry } from "../lib/claude/apply";
  import { askState, runTurn, writer } from "../lib/claude/ask.svelte";
  import { href } from "../lib/router.svelte";
  import { quickView } from "../lib/views/quickchange";
  import ProposalCard from "./ProposalCard.svelte";
  import ProposalGroup from "./ProposalGroup.svelte";

  let sample = $state<Sample | null | undefined>(undefined);
  getSample().then((s) => (sample = s));

  let input = $state("");

  const v = $derived(quickView(turn));

  async function send() {
    const prompt = input.trim();
    if (!prompt || v.running || !sample || askState.blocked) return;
    input = "";
    turn = newTurn(nextId++, prompt);
    const ctl = (controller = new AbortController());
    try {
      await runTurn(turn!, sample, [], { quick: true }, ctl.signal);
    } finally {
      if (controller === ctl) controller = null;
    }
  }

  function onkey(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      void send();
    }
  }
</script>

{#if askState.blocked}
  <p class="muted off">Claude is not allowed for this app, so quick changes are off.</p>
{:else if sample !== null}
  <div class="quick">
    <div class="compose">
      <input bind:value={input} onkeydown={onkey} aria-label="Describe a change" placeholder="Describe a change to your config" disabled={sample === undefined} />
      {#if v.running}
        <button onclick={() => controller?.abort()}>Stop</button>
      {:else}
        <button class="primary" onclick={send} disabled={!input.trim() || !sample}>Send</button>
      {/if}
    </div>
    {#if turn}
      <div class="result" transition:slide={{ duration: dur("base") }}>
        <p class="muted asked">{turn.prompt}</p>
        {#if v.running}<p class="muted">Working…</p>{/if}
        {#each v.rejected as r}<p class="callout warn">A proposed change was refused: {r}</p>{/each}
        {#if v.proposals.length > 1}
          <ProposalGroup entries={v.proposals} prompt={turn.prompt} {writer} live={v.running} />
        {:else}
          {#each v.proposals as e}<ProposalCard entry={e} onapply={() => applyEntry(writer, e, turn?.prompt ?? "")} ondiscard={() => (e.status = "discarded")} />{/each}
        {/if}
        {#if v.stopped}<p class="muted">Stopped.</p>{/if}
        {#if v.truncated}<p class="muted">The answer was cut short.</p>{/if}
        {#if v.error}<p class="callout err">{v.error}</p>{/if}
        {#if v.empty}<p class="muted">No changes proposed. <a href={href("ask")}>Ask Claude</a> for details.</p>{/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .quick {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--s2);
    margin-top: var(--s3);
  }
  .result {
    grid-template-columns: minmax(0, 1fr);
    display: grid;
    gap: var(--s2);
  }
  .compose {
    display: flex;
    gap: var(--s2);
  }
  input {
    flex: 1;
  }
  p {
    margin: 0;
  }
  .off {
    margin-top: var(--s3);
  }
  .asked {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  a {
    color: var(--link);
  }
</style>
