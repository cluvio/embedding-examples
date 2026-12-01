import { error, redirect } from '@sveltejs/kit';
import { findPartner } from '#lib/partners.ts';
import { signIn, signOut } from '#lib/server/session.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({ current: locals.partner?.id });

export const actions = {
  /** Signs in as the chosen partner (or switches to it), in the partner's own language. */
  signIn: async ({ request, cookies }) => {
    const partner = findPartner((await request.formData()).get('partner'));
    if (!partner) error(400, 'Unknown partner');
    await signIn(cookies, partner);
    redirect(303, `/${partner.locale}/portal`);
  },

  signOut: ({ cookies, params }) => {
    signOut(cookies);
    redirect(303, `/${params.locale}`);
  },
} satisfies Actions;
