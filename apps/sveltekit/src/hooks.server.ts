import type { Handle } from '@sveltejs/kit/hooks';
import { DEFAULT_LOCALE } from '#lib/i18n.ts';
import { sessionPartner } from '#lib/server/session.ts';

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.partner = await sessionPartner(event.cookies);

  // `[locale=locale]` has matched one of the five by now; other pages (a 404) are in English.
  const lang = event.params.locale ?? DEFAULT_LOCALE;
  return resolve(event, { transformPageChunk: ({ html }) => html.replace('%lang%', lang) });
};
