import { CLUVIO_EMBED_SECRET, CLUVIO_INVOICE_REPORTS, CLUVIO_TOKEN_TTL } from '$app/env/private';
import { SignJWT } from 'jose';
import { isDashboard, LINKS, type DashboardName } from '#lib/dashboards.ts';
import type { Partner } from '#lib/partners.ts';
import type { RequestHandler } from './$types';

// #region sign
/** Signs a short-lived sharing secret that opens one dashboard's link for one partner only. */
function signEmbedToken(partner: Partner, dashboard: DashboardName): Promise<string> {
  // Signing without them would show this partner the reports the page says are hidden.
  if (partner.invoicedCentrally && !CLUVIO_INVOICE_REPORTS.length) {
    throw new Error('CLUVIO_INVOICE_REPORTS is not set; see .env.example');
  }
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    sharing_token: LINKS[dashboard].sharingToken,
    keep_open_after_expiration: true,
    // A head office sees every location of its chain; anyone else, only their own.
    fixed_parameters: partner.chain ? { kettle_chain: partner.chain } : { kettle_partner: partner.id },
    ...(partner.invoicedCentrally && { hidden_reports: CLUVIO_INVOICE_REPORTS }),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(now)
    .setExpirationTime(now + CLUVIO_TOKEN_TTL)
    .sign(new TextEncoder().encode(CLUVIO_EMBED_SECRET));
}

export const POST: RequestHandler = async ({ locals, request }) => {
  // The partner comes from the session, never from the request.
  if (!locals.partner) return Response.json({ error: 'not_signed_in' }, { status: 401 });

  // The request only says which dashboard: { "dashboard": "deliveries" }. Without one, the portal.
  const body: unknown = await request.json().catch(() => null);
  const dashboard = (body as { dashboard?: unknown } | null)?.dashboard ?? 'portal';
  if (!isDashboard(dashboard)) return Response.json({ error: 'unknown_dashboard' }, { status: 400 });

  const token = await signEmbedToken(locals.partner, dashboard);
  return Response.json({ token }, { headers: { 'Cache-Control': 'no-store' } });
};
// #endregion
