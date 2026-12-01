<!-- A disclosure menu: works without JavaScript, and with it also closes on Escape, on a click
     outside it, and when the page changes. -->
<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let {
    label,
    compact = false,
    trigger,
    children,
  }: { label: string; compact?: boolean; trigger: Snippet; children: Snippet } = $props();

  let menu: HTMLDetailsElement;

  function close(event: Event) {
    if (!menu.open) return;
    if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menu.contains(event.target as Node)) {
      menu.open = false;
    }
  }

  // Not on 'enter', the first hydration: it would close a menu opened before the page hydrated.
  afterNavigate(({ type }) => {
    if (type !== 'enter') menu.open = false;
  });
</script>

<svelte:document onpointerdown={close} onkeydown={close} />

<details class="menu" bind:this={menu}>
  <summary class={['menu-trigger', compact && 'menu-trigger-compact']} aria-label={label}>
    {@render trigger()}
    <Icon name="chevronDown" class="chevron" />
  </summary>
  <div class="menu-panel">{@render children()}</div>
</details>
