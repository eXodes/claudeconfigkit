<script lang="ts">
  import { flushSync } from "svelte";
  import type { HTMLInputAttributes } from "svelte/elements";

  type Props = Omit<HTMLInputAttributes, "value" | "oninput"> & {
    value: string;
    options: string[];
    oninput?: (v: string) => void;
    oncommit?: (v: string) => void;
  };
  let { value, options, oninput, oncommit, ...rest }: Props = $props();

  const uid = $props.id();
  let el: HTMLInputElement;
  let open = $state(false);
  let active = $state(-1);
  // Empty after opening, so a filled field still lists every option.
  let query = $state("");

  const shown = $derived(open ? options.filter((o) => o.toLowerCase().includes(query.toLowerCase())) : []);
  const expanded = $derived(shown.length > 0);

  function show() {
    if (open) return;
    open = true;
    query = "";
    active = -1;
  }

  function pick(o: string) {
    el.value = o;
    open = false;
    oninput?.(o);
    oncommit?.(o);
  }

  function onkeydown(e: KeyboardEvent) {
    if (!options.length || e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      if (!expanded) {
        open = false;
        show();
        active = step > 0 ? 0 : shown.length - 1;
      } else active = active < 0 && step < 0 ? shown.length - 1 : (active + step + shown.length) % shown.length;
      // A list opened by this key press has no rows in the DOM yet.
      flushSync();
      document.getElementById(`${uid}-${active}`)?.scrollIntoView?.({ block: "nearest" });
    } else if (e.key === "Enter" && expanded) {
      if (active >= 0) {
        e.preventDefault();
        pick(shown[active]);
      } else open = false;
    } else if (e.key === "Escape" && expanded) {
      e.preventDefault();
      e.stopPropagation();
      open = false;
    }
  }
</script>

<div class="combobox">
  <input
    {...rest}
    bind:this={el}
    {value}
    autocomplete="off"
    role={options.length ? "combobox" : undefined}
    aria-expanded={options.length ? expanded : undefined}
    aria-controls={options.length ? `${uid}-list` : undefined}
    aria-autocomplete={options.length ? "list" : undefined}
    aria-activedescendant={expanded && active >= 0 ? `${uid}-${active}` : undefined}
    onclick={show}
    onblur={() => (open = false)}
    {onkeydown}
    oninput={(e) => {
      query = e.currentTarget.value;
      open = true;
      active = -1;
      oninput?.(query);
    }}
    onchange={(e) => oncommit?.(e.currentTarget.value)}
  />
  {#if options.length}
    <!-- Pressing on the list must not blur the input, or it closes before the click lands. -->
    <ul id="{uid}-list" role="listbox" aria-label="Suggestions" hidden={!expanded} onmousedown={(e) => e.preventDefault()}>
      {#each shown as o, i (o)}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li id="{uid}-{i}" role="option" tabindex="-1" aria-selected={i === active} onclick={() => pick(o)} onmousemove={() => (active = i)}>{o}</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .combobox {
    position: relative;
    display: grid;
  }
  input {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }
  ul {
    position: absolute;
    top: calc(100% + var(--s1));
    inset-inline: 0;
    z-index: 10;
    max-height: 15rem;
    overflow: auto;
    margin: 0;
    padding: var(--s1);
    list-style: none;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--r-sm);
    box-shadow: var(--shadow-md);
  }
  li {
    display: block;
    padding: var(--s1) var(--s2);
    border: 0;
    border-radius: var(--r-sm);
    cursor: default;
    overflow-wrap: anywhere;
  }
  li[aria-selected="true"] {
    background: var(--sel);
    --text-2: var(--sel-text);
    --text-3: var(--sel-text);
    color: var(--sel-text);
  }
</style>
