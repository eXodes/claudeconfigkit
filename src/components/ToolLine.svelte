<script lang="ts">
  import { app } from "../lib/state.svelte";
  import { itemLayer } from "../lib/views/layer";
  import type { ToolEvent } from "../lib/views/segments";
  import LayerMark from "./LayerMark.svelte";

  let { e }: { e: ToolEvent } = $props();
  const item = $derived(e.itemId ? app.items.find((i) => i.id === e.itemId) : undefined);
  const parts = $derived(e.label.split(" · "));
  const target = $derived(parts.slice(1).join(" · "));
</script>

<span class={["tool-line", { bad: !e.ok }]}>
  {#if item}<LayerMark layer={itemLayer(item)} />{/if}
  {parts[0]}{#if target}{" "}<code>{target}</code>{/if}{#if !e.ok}{" "}<span>failed</span>{/if}
</span>
