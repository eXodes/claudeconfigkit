<script lang="ts">
  import { app } from "../lib/state.svelte";
  import { itemLayer } from "../lib/views/layer";
  import type { ToolEvent } from "../lib/views/segments";
  import LayerMark from "./LayerMark.svelte";

  let { e }: { e: ToolEvent } = $props();
  const item = $derived(e.itemId ? app.items.find((i) => i.id === e.itemId) : undefined);
</script>

<span class="tool-line" class:bad={!e.ok}>
  {#if item}<LayerMark layer={itemLayer(item)} />{/if}
  {e.label}
</span>
