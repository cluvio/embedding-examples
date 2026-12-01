<script lang="ts">
  import stacks from '#lib/data/stacks.json' with { type: 'json' };
  import { getI18n } from '#lib/i18n.ts';

  const SELF = 'sveltekit';
  const self = stacks.stacks.find((stack) => stack.id === SELF)!;
  const i18n = getI18n();
</script>

<footer class="footer">
  <div class="container">
    <p>
      {i18n.t('footer.builtWith', { framework: self.name })}
      <a href="{stacks.repository}/tree/main/apps/{SELF}" rel="external">{i18n.t('footer.source')}</a>
    </p>
    <nav aria-label={i18n.t('footer.otherStacks')} class="footer-stacks">
      <span>{i18n.t('footer.otherStacks')}</span>
      {#each stacks.stacks.filter((stack) => stack.id !== SELF) as stack (stack.id)}
        <a href={stack.url} rel="external">{stack.name}</a>
      {/each}
    </nav>
    <a href="https://www.cluvio.com">{i18n.t('footer.poweredBy')}</a>
  </div>
</footer>
