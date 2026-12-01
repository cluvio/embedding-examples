<!-- Sets `<html data-theme>`, which the embed follows too (see Portal.svelte). The stored choice
     is applied before the first paint by the script in app.html. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import Icon from './Icon.svelte';

  let { label }: { label: string } = $props();

  const systemDark = new MediaQuery('(prefers-color-scheme: dark)', false);
  let chosen = $state<string>();
  const dark = $derived(chosen ? chosen === 'dark' : systemDark.current);

  onMount(() => {
    chosen = document.documentElement.dataset.theme;
  });

  function toggle() {
    const theme = dark ? 'light' : 'dark';
    chosen = document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('theme', theme);
    } catch {
      // Private mode: the choice lasts for this page only.
    }
  }
</script>

<button
  type="button"
  class="button button-ghost button-icon"
  aria-pressed={dark}
  aria-label={label}
  title={label}
  onclick={toggle}
>
  <Icon name={dark ? 'sun' : 'moon'} />
</button>
