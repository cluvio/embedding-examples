import { redirect } from '@sveltejs/kit';
import { SOURCES } from '#lib/server/source.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, params }) => {
  if (!locals.partner) redirect(307, `/${params.locale}`);
  return { partner: locals.partner, sources: SOURCES };
};
