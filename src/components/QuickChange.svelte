<script lang="ts">
  import { getSample, type Sample } from "../lib/platform/claude";
  import { applyEntry } from "../lib/claude/apply";
  import { askState, newTurn, runTurn, writer, type Turn } from "../lib/claude/ask.svelte";
  import { quickView } from "../lib/views/quickchange";
  import ProposalCard from "./ProposalCard.svelte";
  import ProposalGroup from "./ProposalGroup.svelte";

  let sample = $state<Sample | null | undefined>(undefined);
  getSample().then((s) => (sample = s));

  let input = $state("");
  let turn = $state<Turn | null>(null);
  let controller: AbortController | null = null;
  let nextId = 0;

  const v = $derived(quickView(turn));

  async function send() {
    const prompt = input.trim();
    if (!prompt || v.running || !sample || askState.blocked) return;
    input = "";
    turn = newTurn(nextId++, prompt);
    const t = turn;
    if (!t) return;
    const ctl = (controller = new AbortController());
    try {
      await runTurn(t, sample, [], { quick: true }, ctl.signal);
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

{#if sample !== null && !askState.blocked}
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
      {#if v.running}<p class="muted">Working…</p>{/if}
      {#each v.rejected as r}<p class="callout warn">A proposed change was refused: {r}</p>{/each}
      {#if v.proposals.length > 1}
        <ProposalGroup entries={v.proposals} prompt={turn.prompt} {writer} />
      {:else}
        {#each v.proposals as e}<ProposalCard entry={e} onapply={() => applyEntry(writer, e, turn?.prompt ?? "")} ondiscard={() => (e.status = "discarded")} />{/each}
      {/if}
      {#if v.error}<p class="callout err">{v.error}</p>{/if}
      {#if v.empty}<p class="muted">No changes proposed.</p>{/if}
    {/if}
  </div>
{/if}

<style>
  .quick {
    display: grid;
    gap: var(--s2);
    margin-top: var(--s3);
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
</style>
