import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Inter, JetBrains_Mono } from 'next/font/google';
import { notFound } from 'next/navigation';
import { ThemeScript } from '@/components/theme-toggle';
import { createTranslator, getMessages, isLocale, LOCALES } from '@/lib/i18n';
import '../hub.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const bricolage = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-bricolage', axes: ['opsz'] });
const jetbrains = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains' });

export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = createTranslator(getMessages(locale));
  return {
    title: t('meta.title'),
    description: t('meta.description'),
    alternates: { languages: Object.fromEntries(LOCALES.map((other) => [other, `/${other}`])) },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f4f5f2' },
    { media: '(prefers-color-scheme: dark)', color: '#0c0e11' },
  ],
};

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = createTranslator(getMessages(locale));

  return (
    <html
      lang={locale}
      className={`${inter.variable} ${bricolage.variable} ${jetbrains.variable}`}
      // ThemeScript sets data-theme before React hydrates.
      suppressHydrationWarning
    >
      <body>
        <ThemeScript />
        <a className="skip-link" href="#main">
          {t('nav.skip')}
        </a>
        {children}
      </body>
    </html>
  );
}
