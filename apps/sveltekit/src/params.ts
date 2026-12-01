import { defineParams } from '@sveltejs/kit/params';
import { isLocale } from '#lib/i18n.ts';

/** `[locale=locale]` matches the five languages only, and types the param as a `Locale`. */
export const params = defineParams({
  locale: (param) => (isLocale(param) ? param : undefined),
});
