'use server';

import { redirect } from 'next/navigation';
import { isLocale } from '@/lib/i18n';
import { findPartner } from '@/lib/partners';
import { signIn, signOut } from '@/lib/session';

/** Signs in as the chosen partner (or switches to it), in the partner's own language. */
export async function signInAs(formData: FormData) {
  const partner = findPartner(formData.get('partner'));
  if (!partner) throw new Error('Unknown partner');
  await signIn(partner);
  redirect(`/${partner.locale}/portal`);
}

export async function signOutTo(formData: FormData) {
  await signOut();
  const locale = formData.get('locale');
  redirect(`/${isLocale(locale) ? locale : 'en'}`);
}
