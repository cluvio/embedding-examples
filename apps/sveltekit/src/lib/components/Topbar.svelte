<script lang="ts">
  import { enhance } from '$app/forms';
  import { resolve } from '$app/paths';
  import { getI18n, LOCALE_NAMES, LOCALES } from '#lib/i18n.ts';
  import { PARTNERS, type Partner } from '#lib/partners.ts';
  import stacks from '#lib/data/stacks.json' with { type: 'json' };
  import Avatar from './Avatar.svelte';
  import Icon from './Icon.svelte';
  import Logo from './Logo.svelte';
  import Menu from './Menu.svelte';
  import ThemeToggle from './ThemeToggle.svelte';

  let {
    partner,
    route,
  }: {
    partner?: Partner;
    /** The current page, for the language switcher. */
    route: '/[locale=locale]' | '/[locale=locale]/portal';
  } = $props();

  const i18n = getI18n();
</script>

<header class="topbar">
  <div class="container">
    <a class="brand" href={resolve(partner ? '/[locale=locale]/portal' : '/[locale=locale]', { locale: i18n.locale })}>
      <Logo />
      <span class="brand-name">{i18n.t('brand.name')}</span>
      <span class="brand-product">{i18n.t('brand.product')}</span>
    </a>

    <div class="topbar-actions">
      {#if partner}
        <Menu label={i18n.t('nav.switchPartner')}>
          {#snippet trigger()}
            <Avatar {partner} />
            <span class="menu-label">{partner.name}</span>
          {/snippet}

          <p class="menu-heading">{i18n.t('nav.switchPartner')}</p>
          <form method="POST" action="/{i18n.locale}?/signIn" use:enhance>
            {#each PARTNERS as other (other.id)}
              <button class="menu-item" name="partner" value={other.id} aria-current={other.id === partner.id}>
                <Avatar partner={other} />
                <span class="menu-item-text">
                  {other.name}
                  <small>{i18n.t(`kind.${other.kind}`)} · {other.city}</small>
                </span>
              </button>
            {/each}
          </form>
          <div class="menu-separator"></div>
          <form method="POST" action="/{i18n.locale}?/signOut" use:enhance>
            <button class="menu-item">
              <Icon name="logOut" width={18} height={18} />
              {i18n.t('nav.signOut')}
            </button>
          </form>
        </Menu>
      {/if}

      <Menu label={i18n.t('nav.language')} compact>
        {#snippet trigger()}
          <Icon name="globe" />{i18n.locale}
        {/snippet}

        <p class="menu-heading">{i18n.t('nav.language')}</p>
        {#each LOCALES as other (other)}
          <a
            class="menu-item"
            href={resolve(route, { locale: other })}
            hreflang={other}
            lang={other}
            aria-current={other === i18n.locale ? 'page' : undefined}
          >
            {LOCALE_NAMES[other]}
          </a>
        {/each}
      </Menu>

      <ThemeToggle label={i18n.t('nav.theme')} />

      <a
        class="button button-ghost button-icon"
        href="{stacks.repository}/tree/main/apps/sveltekit"
        rel="external"
        aria-label={i18n.t('footer.source')}
        title={i18n.t('footer.source')}
      >
        <Icon name="github" />
      </a>
    </div>
  </div>
</header>
