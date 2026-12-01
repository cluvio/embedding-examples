import { createContext } from 'svelte';
import de from './messages/de.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };
import fr from './messages/fr.json' with { type: 'json' };
import nl from './messages/nl.json' with { type: 'json' };
import pt from './messages/pt.json' with { type: 'json' };

export const LOCALES = ['en', 'de', 'fr', 'nl', 'pt'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

export type Messages = typeof en;

const MESSAGES: Record<Locale, Messages> = { en, de, fr, nl, pt };

/** The BCP 47 tag for formatting, and for the embed's own UI language. */
export const LOCALE_TAGS: Record<Locale, string> = {
  en: 'en-US',
  de: 'de-DE',
  fr: 'fr-FR',
  nl: 'nl-NL',
  pt: 'pt-PT',
};

/** Each language in its own name, for the switcher. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
  nl: 'Nederlands',
  pt: 'Português',
};

export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}

/** The first supported language in an `Accept-Language` header, by quality. */
export function negotiateLocale(acceptLanguage: string | null): Locale {
  const preferred = (acceptLanguage ?? '')
    .split(',')
    .map((part) => {
      const [tag = '', ...params] = part.trim().split(';');
      const q = params.find((param) => param.trim().startsWith('q='));
      return { language: tag.split('-')[0]!.toLowerCase(), q: q ? Number(q.trim().slice(2)) : 1 };
    })
    .filter(({ q }) => q > 0)
    .sort((a, b) => b.q - a.q);
  return preferred.map(({ language }) => language).find(isLocale) ?? DEFAULT_LOCALE;
}

/** Dotted paths to every string in the messages: `'signin.title'`, `'controls.by.week'`, … */
type MessageKey<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : MessageKey<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type TranslationKey = MessageKey<Messages>;
export type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

/** A translator for one language: looks up a message and fills in its `{placeholders}`. */
export function createTranslator(locale: Locale): Translate {
  const messages = MESSAGES[locale];
  return (key, values) => {
    const message = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], messages);
    if (typeof message !== 'string') throw new Error(`Missing message: ${key}`);
    return message.replace(/\{(\w+)\}/g, (match, name: string) => String(values?.[name] ?? match));
  };
}

export interface I18n {
  locale: Locale;
  /** `LOCALE_TAGS[locale]`. */
  tag: string;
  t: Translate;
}

/** The page's language, set by the `[locale]` layout for every component below it. */
export const [getI18n, setI18n] = createContext<I18n>();
