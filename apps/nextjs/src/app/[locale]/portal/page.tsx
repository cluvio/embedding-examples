import { notFound, redirect } from 'next/navigation';
import { Footer } from '@/components/footer';
import { Avatar, PartnerChips } from '@/components/partner-badges';
import { Portal } from '@/components/portal';
import { Topbar } from '@/components/topbar';
import { embedConfig } from '@/lib/cluvio';
import { createTranslator, getMessages, isLocale, LOCALE_TAGS } from '@/lib/i18n';
import { currentPartner } from '@/lib/session';
import { readRegion } from '@/lib/source';

export default async function PortalPage({ params }: PageProps<'/[locale]/portal'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const partner = await currentPartner();
  if (!partner) redirect(`/${locale}`);

  const messages = getMessages(locale);
  const t = createTranslator(messages);
  const [server, browser] = await Promise.all([
    readRegion('src/app/api/embed-token/route.ts', 'sign'),
    readRegion('src/components/portal.tsx', 'embed'),
  ]);

  return (
    <>
      <Topbar locale={locale} t={t} partner={partner} path="/portal" />
      <main id="main" className="container">
        <Portal
          key={partner.id}
          config={embedConfig()}
          partner={partner}
          localeTag={LOCALE_TAGS[locale]}
          messages={messages}
          sources={{ server, browser }}
          heading={
            <div className="portal-title">
              <Avatar partner={partner} large />
              <div>
                <h1>{t('portal.greeting', { name: partner.name })}</h1>
                <p>{t('portal.lede')}</p>
                <PartnerChips partner={partner} t={t} localeTag={LOCALE_TAGS[locale]} />
              </div>
            </div>
          }
        />
      </main>
      <Footer t={t} />
    </>
  );
}
