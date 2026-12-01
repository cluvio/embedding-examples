<script lang="ts">
  import { getI18n } from '#lib/i18n.ts';
  import { flag, type Partner } from '#lib/partners.ts';
  import Icon from './Icon.svelte';

  let { partner }: { partner: Partner } = $props();
  const i18n = getI18n();
  const since = $derived(
    new Intl.DateTimeFormat(i18n.tag, { month: 'long', year: 'numeric' }).format(new Date(partner.since)),
  );
</script>

<div class="portal-meta">
  <span class="chip">{i18n.t(`kind.${partner.kind}`)}</span>
  <span class="chip"><span class="flag">{flag(partner.country)}</span> {partner.city}</span>
  <span class="chip">
    <Icon name="calendar" width={14} height={14} />
    {i18n.t('partner.since', { date: since })}
  </span>
</div>
