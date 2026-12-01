<script lang="ts">
  import '#lib/styles/hub.css';
  import { createTranslator, LOCALE_TAGS, LOCALES, setI18n } from '#lib/i18n.ts';
  import type { LayoutProps } from './$types';

  let { params, children }: LayoutProps = $props();
  const t = $derived(createTranslator(params.locale));

  setI18n({
    get locale() {
      return params.locale;
    },
    get tag() {
      return LOCALE_TAGS[params.locale];
    },
    get t() {
      return t;
    },
  });

  // `hooks.server.ts` sets `lang` in the server-rendered page; navigating to another language
  // in the browser keeps the document, so it follows here.
  $effect(() => {
    document.documentElement.lang = params.locale;
  });
</script>

<svelte:head>
  <title>{t('meta.title')}</title>
  <meta name="description" content={t('meta.description')} />
  {#each LOCALES as other (other)}
    <link rel="alternate" hreflang={other} href="/{other}" />
  {/each}
</svelte:head>

<a class="skip-link" href="#main">{t('nav.skip')}</a>
{@render children()}
