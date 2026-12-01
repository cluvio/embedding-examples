<!-- "Café · 🇵🇹 Lisbon" -->
<script lang="ts">
  import { getI18n } from '#lib/i18n.ts';
  import { flag, type Partner } from '#lib/partners.ts';

  let { partner }: { partner: Partner } = $props();
  const i18n = getI18n();
</script>

<span class="partner-meta">
  <span>{i18n.t(`kind.${partner.kind}`)}</span>
  <span class="partner-meta-dot"></span>
  <span><span class="flag">{flag(partner.country)}</span> {partner.city}</span>
</span>
