import stacks from '@/data/stacks.json';
import type { Translate } from '@/lib/i18n';

const SELF = 'nextjs';

export function Footer({ t }: { t: Translate }) {
  const self = stacks.stacks.find((stack) => stack.id === SELF)!;
  return (
    <footer className="footer">
      <div className="container">
        <p>
          {t('footer.builtWith', { framework: self.name })}{' '}
          <a href={`${stacks.repository}/tree/main/apps/${SELF}`}>{t('footer.source')}</a>
        </p>
        <nav aria-label={t('footer.otherStacks')} className="footer-stacks">
          <span>{t('footer.otherStacks')}</span>
          {stacks.stacks
            .filter((stack) => stack.id !== SELF)
            .map((stack) => (
              <a key={stack.id} href={stack.url}>
                {stack.name}
              </a>
            ))}
        </nav>
        <a href="https://www.cluvio.com">{t('footer.poweredBy')}</a>
      </div>
    </footer>
  );
}
