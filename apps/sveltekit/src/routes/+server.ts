import { redirect } from '@sveltejs/kit';
import { negotiateLocale } from '#lib/i18n.ts';
import type { RequestHandler } from './$types';

/** `/` goes to the language the browser prefers. */
export const GET: RequestHandler = ({ request }) => {
  redirect(307, `/${negotiateLocale(request.headers.get('accept-language'))}`);
};
