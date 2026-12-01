<script lang="ts">
  import Footer from '#lib/components/Footer.svelte';
  import Portal from '#lib/components/Portal.svelte';
  import Topbar from '#lib/components/Topbar.svelte';
  import type { PageProps } from './$types';

  let { data, params }: PageProps = $props();
</script>

<Topbar partner={data.partner} route="/[locale=locale]/portal" />
<main id="main" class="container">
  <!-- Another partner, or another language, is another embed: mount it afresh. -->
  {#key `${data.partner.id}/${params.locale}`}
    <Portal partner={data.partner} sources={data.sources} />
  {/key}
</main>
<Footer />
