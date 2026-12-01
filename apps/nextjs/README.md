# Partner Hub in Next.js

The Kettle & Beancounter Partner Hub built with the Next.js App Router: a wholesale partner signs in
and sees Cluvio dashboards showing their own spend, orders, deliveries and invoices, and nobody
else's. A chain's head office sees every location of the chain.

It runs at [nextjs.embed-demo.cluvio.com](https://nextjs.embed-demo.cluvio.com).

This README builds it from an empty project. What every version of the Hub must do is in
[`SPEC.md`](../../SPEC.md); the other stacks are in [`apps/`](..).

```
src/
├── app/
│   ├── route.ts                    GET / → /<preferred language>
│   ├── actions.ts                  Server Actions: sign in as a partner, sign out
│   ├── api/embed-token/route.ts    POST: signs the Cluvio token  ← the part that matters
│   └── [locale]/
│       ├── layout.tsx              <html lang>, fonts, theme
│       ├── page.tsx                sign-in: choose a partner
│       └── portal/page.tsx         the Hub
├── components/
│   ├── portal.tsx                  host controls + the embed (@cluvio/embed)
│   └── inspector.tsx               token, code and events, beside the embed
└── lib/
    ├── session.ts                  signed session cookie
    ├── i18n.ts                     five languages, typed message keys
    └── partners.ts, cluvio.ts, source.ts
```

## Run it

You need three Cluvio dashboards (*Partner portal*, *Partner deliveries* and *Partner product*), each
with a sharing link that has **Require Sharing Secret** on, and the organization's embed secret
(*Organization settings → Embedding*). The portal's link must not grant *Partner product*: a
drill-down to it then comes to the page, which opens it (step 4).

```sh
npm install                       # from the repository root: it is an npm workspace
cp apps/nextjs/.env.example apps/nextjs/.env.local   # and fill it in
npm run dev -w apps/nextjs        # http://localhost:4101
```

## 1. An empty App Router project

```sh
npx create-next-app@latest partner-hub --ts --app --src-dir --eslint --no-tailwind
npm install jose
```

[`jose`](https://github.com/panva/jose) signs and verifies JWTs. It is the only dependency the
Hub adds to Next.js and React (besides `@cluvio/embed`, below).

## 2. Who is signed in: a signed session cookie

The partner a visitor is signed in as decides which rows the dashboard shows, so it must live
somewhere the browser cannot change it. [`lib/session.ts`](src/lib/session.ts) keeps the partner's
id in an `httpOnly` cookie holding a JWT signed with `SESSION_SECRET`:

```ts
export async function signIn(partner: Partner): Promise<void> {
  const session = await new SignJWT({ partner: partner.id })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());

  (await cookies()).set(COOKIE, session, { httpOnly: true, secure: …, sameSite: 'lax', path: '/', maxAge: MAX_AGE });
}
```

`currentPartner()` verifies the cookie and looks the partner up. A real app has real sign-in here;
the Hub's is a list of partners to choose from, and choosing one is a
[Server Action](src/app/actions.ts) that calls `signIn` and redirects to `/<partner's language>/portal`.

## 3. Signing the token — the part that matters

The dashboard's sharing link has *Require Sharing Secret* on, so Cluvio shows it only with a **sharing
secret**: a JWT signed with the organization's embed secret. The token carries what the viewer may
see, so it is signed **on the server**, from **the session**, and never from anything the browser
sends. [`api/embed-token/route.ts`](src/app/api/embed-token/route.ts):

```ts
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
```

Line by line:

- **`sharing_token`** ties the secret to this one sharing link. The Hub has three, one per
  dashboard, so the page says which one it needs; that is all the request decides.
- **`fixed_parameters`** sets the dashboards' *Partner* filter, `kettle_partner`, and the viewer
  cannot change it. This is what keeps one partner out of another's rows: editing the page, the
  iframe's URL or the request changes nothing, because the value is inside the signature. A head
  office gets the *Chain* filter, `kettle_chain`, instead: every location of its chain, and it may
  pick one of them in Cluvio's filter bar.
- **`hidden_reports`** removes reports for this viewer: a café invoiced through its chain's head
  office has no invoices of its own to see.
- **`exp`** of a few minutes, not days: a token copied out of the page is soon useless. The page
  renews it before it runs out (step 4).
- **`keep_open_after_expiration`** keeps the dashboard on screen if a renewal is late (a laptop
  waking up), instead of replacing it with an error.
- It is a **`POST`** with `Cache-Control: no-store`: a token never sits in a URL, a proxy or the
  browser's history. Next.js answers other methods with `405` on its own.

The embed secret never leaves the server. If it does, rotate it in Cluvio.

## 4. The page: `@cluvio/embed`

[`@cluvio/embed`](https://github.com/cluvio/cluvio-embed) is the browser half: it creates the iframe, asks your server
for a token before the current one expires, hands the new one to the dashboard
(`updateSharingSecret`), answers the dashboard's `secretExpired`, sizes the iframe to the
dashboard, and relays the dashboard's events and actions. In
[`components/portal.tsx`](src/components/portal.tsx), a Client Component:

```tsx
const embed = await CluvioEmbed.mount({
  container: container.current!,
  dashboardsUrl: config.dashboardsUrl,
  ...config.links.portal, // dashboardId, sharingToken
  fetchToken: (signal) => fetchToken('portal', signal), // POST /api/embed-token
  locale: localeTag,
  currency: partner.currency,
  darkMode: pageDarkMode(),
  parameters: { timerange: 'previous_12_weeks', aggregation: 'week' },
  drillEvents: true, // a drill-down to a dashboard the link doesn't open: tell the page
  title: t('embed.title'),
  signal,
});
embed.on('parametersChanged', ({ parameters }) => {
  if (parameters.timerange) setTimerange(parameters.timerange);
  if (parameters.aggregation) setAggregation(parameters.aggregation);
});
```

`fetchToken` is a plain `fetch('/api/embed-token', { method: 'POST', body: '{"dashboard":"portal"}' })`. The `signal` is the
effect's `AbortController`, so React's cleanup (a partner switch, Strict Mode's double effect)
destroys the embed or cancels it while its first token is still on the way.

The Hub's own controls drive the dashboard with `embed.changeParameters({ timerange })`, and
`parametersChanged` brings changes made in Cluvio's filter bar back into them. The theme toggle
calls `embed.setDarkMode()`.

### Tabs and drill-downs: `navigate`

The tabs above the embed, *Overview* and *Deliveries*, open the other dashboards in the same
iframe. `navigate` takes the target's link and a `fetchToken` that signs for it, and the library
renews with that from then on:

```tsx
await embed.navigate({
  ...config.links[dashboard], // dashboardId, sharingToken
  fetchToken: (signal) => fetchToken(dashboard, signal),
  parameters: { ...controls.current, filters },
});
```

*What you order* on the portal drills into *Partner product*. The portal's link does not grant
that dashboard, and the embed was mounted with `drillEvents`, so instead of opening it Cluvio
sends the page a `drillDown` with the target's id and the filter values. The page opens it with
`navigate`, its filters being the product's SKU (and the location a head office picked). The
token still fixes the partner, so the filters choose a product, never whose rows.

The dashboard ids and sharing tokens are not secret (they are useless without a signed token), so
the portal page, a Server Component, passes them to the Client Component as props.

## 5. Five languages

The locale is the first path segment, `app/[locale]/`, so a link carries its language and
`generateStaticParams` with `dynamicParams = false` makes any other segment a 404.
[`lib/i18n.ts`](src/lib/i18n.ts) holds the dictionaries (`src/messages/*.json`) and a translator
whose keys are type-checked (`t('signin.title')`). The embed follows the page: `locale: 'pt-PT'`
translates Cluvio's own interface and formats its numbers and dates, and `currency` puts the
partner's currency symbol on the right side of the number.

## 6. The inspector

Beside the dashboard, the Hub shows what is going on: the decoded token and a countdown to its
renewal, the messages crossing the iframe, and the code above. That code is
[read from the app's own files](src/lib/source.ts) between `// #region` markers, so it cannot
drift from what runs; `outputFileTracingIncludes` in [`next.config.ts`](next.config.ts) keeps the
two files in the deployment.

## Deploying

The Hub deploys to Vercel (region `fra1`). Set the variables from `.env.example` in the project's
settings; `CLUVIO_EMBED_SECRET` and `SESSION_SECRET` as sensitive.
