<script lang="ts">
  import { initials, type Partner } from '#lib/partners.ts';

  let { partner, large = false }: { partner: Partner; large?: boolean } = $props();
</script>

<span class={['avatar', large && 'avatar-large']} data-kind={partner.kind} aria-hidden="true">{initials(partner)}</span>
