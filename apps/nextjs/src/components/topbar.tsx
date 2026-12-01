import Link from 'next/link';
import stacks from '@/data/stacks.json';
import { signInAs, signOutTo } from '@/app/actions';
import { LOCALE_NAMES, LOCALES, type Locale, type Translate } from '@/lib/i18n';
import { PARTNERS, type Partner } from '@/lib/partners';
import { Icon, Logo } from './icons';
import { Menu } from './menu';
import { Avatar } from './partner-badges';
import { ThemeToggle } from './theme-toggle';

export function Topbar({
  locale,
  t,
  partner,
  path,
}: {
  locale: Locale;
  t: Translate;
  partner?: Partner;
  /** The current page's path after the locale, for the language switcher. */
  path: '' | '/portal';
}) {
  return (
    <header className="topbar">
      <div className="container">
        <Link className="brand" href={`/${locale}${partner ? '/portal' : ''}`}>
          <Logo />
          <span className="brand-name">{t('brand.name')}</span>
          <span className="brand-product">{t('brand.product')}</span>
        </Link>

        <div className="topbar-actions">
          {partner && (
            <Menu
              label={t('nav.switchPartner')}
              trigger={
                <>
                  <Avatar partner={partner} />
                  <span className="menu-label">{partner.name}</span>
                </>
              }
            >
              <p className="menu-heading">{t('nav.switchPartner')}</p>
              <form action={signInAs}>
                {PARTNERS.map((other) => (
                  <button
                    key={other.id}
                    className="menu-item"
                    name="partner"
                    value={other.id}
                    aria-current={other.id === partner.id}
                  >
                    <Avatar partner={other} />
                    <span className="menu-item-text">
                      {other.name}
                      <small>
                        {t(`kind.${other.kind}`)} · {other.city}
                      </small>
                    </span>
                  </button>
                ))}
              </form>
              <div className="menu-separator" />
              <form action={signOutTo}>
                <input type="hidden" name="locale" value={locale} />
                <button className="menu-item">
                  <Icon name="logOut" width={18} height={18} />
                  {t('nav.signOut')}
                </button>
              </form>
            </Menu>
          )}

          <Menu label={t('nav.language')} compact trigger={<><Icon name="globe" />{locale}</>}>
            <p className="menu-heading">{t('nav.language')}</p>
            {LOCALES.map((other) => (
              <Link
                key={other}
                className="menu-item"
                href={`/${other}${path}`}
                hrefLang={other}
                lang={other}
                aria-current={other === locale ? 'page' : undefined}
              >
                {LOCALE_NAMES[other]}
              </Link>
            ))}
          </Menu>

          <ThemeToggle label={t('nav.theme')} />

          <a
            className="button button-ghost button-icon"
            href={`${stacks.repository}/tree/main/apps/nextjs`}
            aria-label={t('footer.source')}
            title={t('footer.source')}
          >
            <Icon name="github" />
          </a>
        </div>
      </div>
    </header>
  );
}
