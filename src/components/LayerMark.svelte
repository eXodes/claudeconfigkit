<script lang="ts">
  import Icon from "./Icon.svelte";
  import { layerMark, type LayerKey } from "../lib/views/layer";

  let { layer, size = 12 }: { layer: LayerKey; size?: number } = $props();
  const m = $derived(layerMark(layer));
</script>

<span class="layer-chip" style="--hue: var({m.token})" title={m.label} aria-label={m.label} role="img">
  {#if m.icon}<Icon name={m.icon} {size} />{:else}{m.letter}{/if}
</span>
