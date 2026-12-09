<script module lang="ts">
  export type IconName = "home" | "map" | "table" | "clock" | "sparkle" | "gear" | "chevron" | "check" | "search" | "history" | "collapse" | "expand" | "plug" | "cloud" | "shield" | "monitor" | "globe" | "folder" | "folder-dashed";
</script>

<script lang="ts">
  let { name, size = 16 }: { name: IconName; size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {#if name === "home"}
    <path d="M2.5 7 8 2.5 13.5 7v6.5h-4v-4h-3v4h-4z" />
  {:else if name === "map"}
    <path d="M1.5 3.5 5.5 2l5 1.5 4-1.5v10.5l-4 1.5-5-1.5-4 1.5zM5.5 2v10.5M10.5 3.5V14" />
  {:else if name === "table"}
    <rect x="2" y="2.5" width="12" height="11" rx="1.5" /><path d="M2 6h12M2 9.5h12M6.5 6v7.5" />
  {:else if name === "clock"}
    <circle cx="8" cy="8" r="6" /><path d="M8 4.5V8l2.5 1.5" />
  {:else if name === "sparkle"}
    <path d="M8 1.5c.5 3.5 2 5 5.5 6.5-3.5 1.5-5 3-5.5 6.5-.5-3.5-2-5-5.5-6.5 3.5-1.5 5-3 5.5-6.5z" />
  {:else if name === "gear"}
    <circle cx="8" cy="8" r="2" /><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4" />
  {:else if name === "chevron"}
    <path d="m6 3.5 4.5 4.5L6 12.5" />
  {:else if name === "check"}
    <path d="m3 8.5 3 3 7-7" />
  {:else if name === "search"}
    <circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3.5 3.5" />
  {:else if name === "history"}
    <path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9M2.5 2v2.5H5M8 5v3l2 1.5" />
  {:else if name === "collapse"}
    <path d="M3 8h10M5.5 2.5 8 5l2.5-2.5M5.5 13.5 8 11l2.5 2.5" />
  {:else if name === "expand"}
    <path d="M3 8h10M5.5 5.5 8 3l2.5 2.5M5.5 10.5 8 13l2.5-2.5" />
  {:else if name === "plug"}
    <path d="M5.5 2v3.5M10.5 2v3.5M3.5 5.5h9V8a4.5 4.5 0 0 1-9 0zM8 12.5V14.5" />
  {:else if name === "cloud"}
    <path d="M4.5 12.5a3 3 0 0 1-.4-5.97 4 4 0 0 1 7.7.97 2.5 2.5 0 0 1-.3 5z" />
  {:else if name === "shield"}
    <path d="M8 1.8 13 3.5v4.2c0 3-2.1 5.2-5 6.5-2.9-1.3-5-3.5-5-6.5V3.5z" /><path d="m5.8 8 1.6 1.6 3-3.2" />
  {:else if name === "monitor"}
    <rect x="2" y="2.5" width="12" height="8" rx="1.5" /><path d="M6 13.5h4M8 10.5v3" />
  {:else if name === "globe"}
    <circle cx="8" cy="8" r="6" /><path d="M2 8h12M8 2c2 2 2.6 4 2.6 6S10 12 8 14c-2-2-2.6-4-2.6-6S6 4 8 2z" />
  {:else if name === "folder"}
    <path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6l1.4 1.5h5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z" />
  {:else if name === "folder-dashed"}
    <path stroke-dasharray="2.2 2" d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6l1.4 1.5h5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z" />
  {/if}
</svg>

<style>
  svg {
    flex: none;
  }
</style>
