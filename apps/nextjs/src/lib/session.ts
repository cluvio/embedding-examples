import { jwtVerify, SignJWT } from 'jose';
import { cookies } from 'next/headers';
import { findPartner, type Partner } from './partners';

/*
 * The session is a cookie holding a signed JWT with the partner's id. Signed, so the browser
 * cannot change whose partner it is; httpOnly, so page scripts cannot read it.
 */

// Cookies are shared across ports, so each app on localhost needs a name of its own.
const COOKIE = 'partner_hub_nextjs_session';
const MAX_AGE = 60 * 60 * 24 * 7;

function key(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET is not set');
  return new TextEncoder().encode(secret);
}

export async function signIn(partner: Partner): Promise<void> {
  const session = await new SignJWT({ partner: partner.id })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());

  (await cookies()).set(COOKIE, session, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

/** The partner signed in in this request's session, if any. */
export async function currentPartner(): Promise<Partner | undefined> {
  const session = (await cookies()).get(COOKIE)?.value;
  if (!session) return undefined;
  try {
    const { payload } = await jwtVerify(session, key(), { algorithms: ['HS256'] });
    return findPartner(payload.partner);
  } catch {
    return undefined;
  }
}
