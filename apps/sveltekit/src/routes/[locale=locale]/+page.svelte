<script lang="ts">
  import { enhance } from '$app/forms';
  import Avatar from '#lib/components/Avatar.svelte';
  import Footer from '#lib/components/Footer.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PartnerMeta from '#lib/components/PartnerMeta.svelte';
  import SvelteMark from '#lib/components/SvelteMark.svelte';
  import Topbar from '#lib/components/Topbar.svelte';
  import { getI18n, LOCALE_NAMES, LOCALES } from '#lib/i18n.ts';
  import { PARTNERS } from '#lib/partners.ts';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
  const i18n = getI18n();
  const countries = new Set(PARTNERS.map((partner) => partner.country)).size;
</script>

<Topbar route="/[locale=locale]" />
<main id="main" class="container signin">
  <section class="signin-hero">
    <span class="eyebrow">{i18n.t('signin.eyebrow')}</span>
    <h1>{i18n.t('signin.title')}</h1>
    <p>{i18n.t('signin.lede')}</p>
    <p class="demo-note">
      <span class="stack-badge"><SvelteMark /></span>
      {i18n.t('signin.demo', { framework: 'SvelteKit' })}
    </p>
    <dl class="hero-stats">
      <div>
        <dt>{i18n.t('signin.stats.partners')}</dt>
        <dd>{PARTNERS.length}</dd>
      </div>
      <div>
        <dt>{i18n.t('signin.stats.countries')}</dt>
        <dd>{countries}</dd>
      </div>
      <div>
        <dt>{i18n.t('signin.stats.languages')}</dt>
        <dd>{LOCALES.length}</dd>
      </div>
    </dl>
  </section>

  <section class="signin-main" aria-labelledby="choose-partner">
    <h2 id="choose-partner">{i18n.t('signin.choose')}</h2>
    <p class="hint">
      <Icon name="info" />
      <span>{i18n.t('signin.hint')}</span>
    </p>
    <form method="POST" action="?/signIn" use:enhance>
      <ul class="partner-list">
        {#each PARTNERS as partner (partner.id)}
          {@const current = partner.id === data.current}
          <li>
            <button class="partner-card" name="partner" value={partner.id} aria-current={current}>
              <Avatar {partner} large />
              <span>
                <span class="partner-name">{partner.name}</span>
                <PartnerMeta {partner} />
              </span>
              <span class="partner-side">
                {#if current}
                  <span class="badge-current">{i18n.t('signin.current')}</span>
                {:else}
                  <span class="chip" lang={partner.locale}>{LOCALE_NAMES[partner.locale]}</span>
                {/if}
                <Icon name="arrowRight" class="partner-go" />
              </span>
            </button>
          </li>
        {/each}
      </ul>
    </form>
  </section>
</main>
<Footer />
