<script lang="ts">
  import { lineDiff } from "../lib/history/diff";

  let { before, after }: { before: string; after: string } = $props();
  const lines = $derived(lineDiff(before, after));
</script>

<pre class="diff">{#each lines as l}<span class={l.op === "+" ? "add" : l.op === "-" ? "del" : ""}>{l.op === "=" ? " " : l.op} {l.line}
</span>{/each}</pre>

<style>
  .diff {
    padding: var(--s2) 0;
    font: var(--t-sm)/1.5 var(--mono);
    /* diffs sit on both bg and panel, and side equals panel in dark */
    background: color-mix(in srgb, var(--side), var(--text) 4%);
    border-radius: var(--r-sm);
    max-height: 20rem;
  }
  span {
    display: block;
    /* the hanging indent keeps wrapped text clear of the +/- mark */
    padding: 0 var(--s3) 0 calc(var(--s3) + 2ch);
    text-indent: -2ch;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .add {
    background: var(--add);
    box-shadow: inset 3px 0 var(--ok);
  }
  .del {
    background: var(--del);
    box-shadow: inset 3px 0 var(--err);
  }
</style>
