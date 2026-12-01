import { SignJWT } from 'jose';
import { isDashboard, link, required, type DashboardName } from '@/lib/cluvio';
import type { Partner } from '@/lib/partners';
import { currentPartner } from '@/lib/session';

// #region sign
/** Signs a short-lived sharing secret that opens one dashboard's link for one partner only. */
function signEmbedToken(partner: Partner, dashboard: DashboardName): Promise<string> {
  const secret = new TextEncoder().encode(required('CLUVIO_EMBED_SECRET'));
  const ttl = Number(process.env.CLUVIO_TOKEN_TTL ?? 300);
  const invoiceReports = (process.env.CLUVIO_INVOICE_REPORTS ?? '').split(',').map((id) => id.trim()).filter(Boolean);
  // Signing without them would show this partner the reports the page says are hidden.
  if (partner.invoicedCentrally && !invoiceReports.length) {
    throw new Error('CLUVIO_INVOICE_REPORTS is not set; see .env.example');
  }

  return new SignJWT({
    sharing_token: link(dashboard).sharingToken,
    keep_open_after_expiration: true,
    // A head office sees every location of its chain; anyone else, only their own.
    fixed_parameters: partner.chain ? { kettle_chain: partner.chain } : { kettle_partner: partner.id },
    ...(partner.invoicedCentrally && { hidden_reports: invoiceReports }),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${ttl}s`)
    .sign(secret);
}

export async function POST(request: Request) {
  // The partner comes from the session, never from the request.
  const partner = await currentPartner();
  if (!partner) return Response.json({ error: 'not_signed_in' }, { status: 401 });

  // The request only says which dashboard: { "dashboard": "deliveries" }. Without one, the portal.
  const body: unknown = await request.json().catch(() => null);
  const dashboard = (body as { dashboard?: unknown } | null)?.dashboard ?? 'portal';
  if (!isDashboard(dashboard)) return Response.json({ error: 'unknown_dashboard' }, { status: 400 });

  const token = await signEmbedToken(partner, dashboard);
  return Response.json({ token }, { headers: { 'Cache-Control': 'no-store' } });
}
// #endregion
