import type { Cookies } from '@sveltejs/kit';
import { SESSION_SECRET } from '$app/env/private';
import { dev } from '$app/env';
import { jwtVerify, SignJWT } from 'jose';
import { findPartner, type Partner } from '#lib/partners.ts';

/*
 * The session is a cookie holding a signed JWT with the partner's id. Signed, so the browser
 * cannot change whose partner it is; httpOnly, so page scripts cannot read it.
 */

// Cookies are shared across ports, so each app on localhost needs a name of its own.
const COOKIE = 'partner_hub_sveltekit_session';
const MAX_AGE = 60 * 60 * 24 * 7;

const key = () => new TextEncoder().encode(SESSION_SECRET);

export async function signIn(cookies: Cookies, partner: Partner): Promise<void> {
  const session = await new SignJWT({ partner: partner.id })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());

  cookies.set(COOKIE, session, { path: '/', httpOnly: true, secure: !dev, sameSite: 'lax', maxAge: MAX_AGE });
}

export function signOut(cookies: Cookies): void {
  cookies.delete(COOKIE, { path: '/' });
}

/** The partner signed in in this request's session, if any. */
export async function sessionPartner(cookies: Cookies): Promise<Partner | undefined> {
  const session = cookies.get(COOKIE);
  if (!session) return undefined;
  try {
    const { payload } = await jwtVerify(session, key(), { algorithms: ['HS256'] });
    return findPartner(payload.partner);
  } catch {
    return undefined;
  }
}
