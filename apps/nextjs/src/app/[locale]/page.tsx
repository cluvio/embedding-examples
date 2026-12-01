import { notFound } from 'next/navigation';
import { signInAs } from '@/app/actions';
import { Footer } from '@/components/footer';
import { FrameworkMark, Icon } from '@/components/icons';
import { Avatar, PartnerMeta } from '@/components/partner-badges';
import { Topbar } from '@/components/topbar';
import { createTranslator, getMessages, isLocale, LOCALE_NAMES, LOCALES } from '@/lib/i18n';
import { PARTNERS } from '@/lib/partners';
import { currentPartner } from '@/lib/session';

export default async function SignInPage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = createTranslator(getMessages(locale));
  const current = await currentPartner();
  const countries = new Set(PARTNERS.map((partner) => partner.country)).size;

  return (
    <>
      <Topbar locale={locale} t={t} path="" />
      <main id="main" className="container signin">
        <section className="signin-hero">
          <span className="eyebrow">{t('signin.eyebrow')}</span>
          <h1>{t('signin.title')}</h1>
          <p>{t('signin.lede')}</p>
          <p className="demo-note">
            <span className="stack-badge">
              <FrameworkMark />
            </span>
            {t('signin.demo', { framework: 'Next.js' })}
          </p>
          <dl className="hero-stats">
            <div>
              <dt>{t('signin.stats.partners')}</dt>
              <dd>{PARTNERS.length}</dd>
            </div>
            <div>
              <dt>{t('signin.stats.countries')}</dt>
              <dd>{countries}</dd>
            </div>
            <div>
              <dt>{t('signin.stats.languages')}</dt>
              <dd>{LOCALES.length}</dd>
            </div>
          </dl>
        </section>

        <section className="signin-main" aria-labelledby="choose-partner">
          <h2 id="choose-partner">{t('signin.choose')}</h2>
          <p className="hint">
            <Icon name="info" />
            <span>{t('signin.hint')}</span>
          </p>
          <form action={signInAs}>
            <ul className="partner-list">
              {PARTNERS.map((partner) => (
                <li key={partner.id}>
                  <button className="partner-card" name="partner" value={partner.id} aria-current={partner.id === current?.id}>
                    <Avatar partner={partner} large />
                    <span>
                      <span className="partner-name">{partner.name}</span>
                      <PartnerMeta partner={partner} t={t} />
                    </span>
                    <span className="partner-side">
                      {partner.id === current?.id ? (
                        <span className="badge-current">{t('signin.current')}</span>
                      ) : (
                        <span className="chip" lang={partner.locale}>
                          {LOCALE_NAMES[partner.locale as keyof typeof LOCALE_NAMES]}
                        </span>
                      )}
                      <Icon name="arrowRight" className="partner-go" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </form>
        </section>
      </main>
      <Footer t={t} />
    </>
  );
}
