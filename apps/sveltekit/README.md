# Partner Hub — SvelteKit

The Kettle & Beancounter Partner Hub built with SvelteKit 3 and Svelte 5: a fake sign-in, and three
Cluvio dashboards embedded per partner with [`@cluvio/embed`](https://github.com/cluvio/cluvio-embed). What every app
in this repository does is described in [SPEC.md](../../SPEC.md); this file shows how to build this
one from an empty SvelteKit project.

It runs at [sveltekit.embed-demo.cluvio.com](https://sveltekit.embed-demo.cluvio.com).

```sh
cp .env.example .env    # fill in the Cluvio values and a SESSION_SECRET
npm install             # from the repository root: this app is an npm workspace
npm run dev             # http://localhost:4102
```

`npm run check` type-checks, `npm run lint` runs Prettier and ESLint, `npm run build` builds for
Vercel (`.vercel/output`).

## 1. Create the project

```sh
npx sv create --template minimal --types ts --add prettier eslint sveltekit-adapter="adapter:vercel" partner-hub
cd partner-hub
npm install jose @cluvio/embed
```

`jose` signs JWTs, both the session cookie and the dashboard's tokens. `@cluvio/embed` is the
browser half: it creates the iframe and keeps its token fresh. Nothing else is needed.

SvelteKit 3 is configured in `vite.config.ts`. The adapter deploys to Vercel's `iad1` region:

```ts
sveltekit({ adapter: adapter({ regions: ['iad1'] }), … }),
```

Modules under `src/lib` are imported as `#lib/…` (a subpath import declared in `package.json`).

## 2. Configuration

SvelteKit 3 declares environment variables in [`src/env.ts`](src/env.ts), validated when the server
starts. Each one is either **public** (`$app/env/public`, may reach the browser) or **private**
(`$app/env/private`, server code only: importing it from anything that runs in the browser fails
the build).

```ts
export const variables = defineEnvVars({
  CLUVIO_DASHBOARD_ID: { public: true, schema: required('CLUVIO_DASHBOARD_ID') },
  CLUVIO_SHARING_TOKEN: { public: true, schema: required('CLUVIO_SHARING_TOKEN') },
  CLUVIO_DELIVERIES_DASHBOARD_ID: { public: true, schema: required('CLUVIO_DELIVERIES_DASHBOARD_ID') },
  CLUVIO_DELIVERIES_SHARING_TOKEN: { public: true, schema: required('CLUVIO_DELIVERIES_SHARING_TOKEN') },
  CLUVIO_PRODUCT_DASHBOARD_ID: { public: true, schema: required('CLUVIO_PRODUCT_DASHBOARD_ID') },
  CLUVIO_PRODUCT_SHARING_TOKEN: { public: true, schema: required('CLUVIO_PRODUCT_SHARING_TOKEN') },
  CLUVIO_EMBED_SECRET: { schema: required('CLUVIO_EMBED_SECRET') },
  CLUVIO_TOKEN_TTL: { schema: (value) => Number(value || 300) /* checked to be > 0 */ },
  …
});
```

The Hub embeds three dashboards, each through a sharing link of its own: _Partner portal_
(`CLUVIO_DASHBOARD_ID`, `CLUVIO_SHARING_TOKEN`), _Partner deliveries_, which the Deliveries tab
opens, and _Partner product_, which a drill-down from the portal opens. The portal's link must not
grant Partner product, so that drill-down reaches the page as a `drillDown` event.
[`src/lib/dashboards.ts`](src/lib/dashboards.ts) gathers the three into `LINKS`.

The dashboard ids and the sharing tokens are public on purpose: they are in the iframe's URL anyway,
and without a signed token they show nothing. **The embed secret is private**: whoever has it can
sign a token for any partner, so it must never reach the browser or a log.

The values are validated when the app is built too, so set them in Vercel for the build as well as
for the runtime (CI builds with placeholders).

## 3. The session

[`src/lib/server/session.ts`](src/lib/server/session.ts) keeps the signed-in partner's id in a
cookie holding a JWT signed with `SESSION_SECRET`:

```ts
const session = await new SignJWT({ partner: partner.id })
  .setProtectedHeader({ alg: 'HS256' })
  .setIssuedAt()
  .setExpirationTime(`${MAX_AGE}s`)
  .sign(key());

cookies.set(COOKIE, session, { path: '/', httpOnly: true, secure: !dev, sameSite: 'lax', maxAge: MAX_AGE });
```

Signed, so the browser cannot change whose session it is; `httpOnly`, so no script on the page can
read it; `secure` outside development. The file lives in `src/lib/server/`, which SvelteKit refuses
to bundle into browser code.

[`src/hooks.server.ts`](src/hooks.server.ts) reads the session once per request and puts the partner
in `event.locals.partner` (typed in [`src/app.d.ts`](src/app.d.ts)), where every load function,
action and endpoint finds it.

Signing in and out are **form actions** on the sign-in page
([`src/routes/[locale=locale]/+page.server.ts`](src/routes/[locale=locale]/+page.server.ts)), SvelteKit's
idiom for forms, in place of SPEC.md's `POST /:locale/session` (the path a form posts to is then
`/:locale?/signIn` and `/:locale?/signOut`; nothing else changes):

```ts
signIn: async ({ request, cookies }) => {
  const partner = findPartner((await request.formData()).get('partner'));
  if (!partner) error(400, 'Unknown partner');
  await signIn(cookies, partner);
  redirect(303, `/${partner.locale}/portal`);
},
```

The forms are plain `<form method="POST">`s, so they work without JavaScript; `use:enhance`
submits them without a full page load when it is there.

## 4. The token endpoint

This is the part that matters most.
[`src/routes/api/embed-token/+server.ts`](src/routes/api/embed-token/+server.ts) signs a token for
the partner in the session, for the dashboard the JSON body names
(`{"dashboard": "portal" | "deliveries" | "product"}`; no body or no `dashboard` means `portal`,
anything else is a `400` with `{"error": "unknown_dashboard"}`):

```ts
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
```

Why it looks like this:

- **The secret stays on the server.** The browser asks this endpoint for a token; it never sees the
  secret that signs it.
- **The tenant comes from the session, never from the request.** `fixed_parameters.kettle_partner`
  pins the dashboard's partner filter, and the viewer cannot change a fixed parameter. If the
  endpoint took the partner id from the body or the query, anyone could ask for anyone's numbers.
  The same goes for `hidden_reports`: the server decides from the partner record. The body only
  chooses which of the three links to sign for.
- **Every token fixes exactly one of `kettle_partner` and `kettle_chain`.** A head office (a partner
  record with `chain`) gets `kettle_chain`, so it sees every location of its chain; without either,
  a token would show every partner's numbers.
- **Tokens are short-lived** (`CLUVIO_TOKEN_TTL`, five minutes by default), so a token copied out of
  the page is soon worthless. `@cluvio/embed` renews it before it expires.
- **`keep_open_after_expiration: true`** keeps what a dashboard already shows on screen when its
  token expires, instead of an error (it cannot refresh or apply a filter until the library hands
  it the next one), so a late renewal (a laptop waking up)
  does not blank the page.
- **`POST` only, `Cache-Control: no-store`**: a token never sits in a URL, a browser history or a
  proxy cache. SvelteKit answers a `GET` with `405` because only `POST` is exported.

## 5. The page

The portal's load function
([`src/routes/[locale=locale]/portal/+page.server.ts`](src/routes/[locale=locale]/portal/+page.server.ts))
redirects to the sign-in page without a partner, and otherwise passes the partner to
[`Portal.svelte`](src/lib/components/Portal.svelte), which mounts the embed in an `$effect`:

```ts
const embed = await CluvioEmbed.mount({
  container,
  dashboardsUrl: CLUVIO_DASHBOARDS_URL,
  ...LINKS.portal, // dashboardId, sharingToken
  fetchToken: (signal) => fetchToken('portal', signal), // POST /api/embed-token
  locale: i18n.tag,
  currency: partner.currency,
  darkMode: pageDarkMode(),
  parameters: { timerange: 'previous_12_weeks', aggregation: 'week' },
  drillEvents: true, // a drill-down to a dashboard the link doesn't open: tell the page
  title: i18n.t('embed.title'),
  signal,
});
embed.on('parametersChanged', ({ parameters }) => { … });
embed.on('drillDown', ({ dashboardId, filters }) => { … }); // Partner product: open it
```

The tabs above the embed, _Overview_ and _Deliveries_ (and _Product_ after a drill-down), open their
dashboard in the same iframe with `navigate`, a `fetchToken` for that dashboard's link, and the time
range and grouping the host controls show:

```ts
await embed.navigate({
  ...LINKS[dashboard], // dashboardId, sharingToken
  fetchToken: (signal) => fetchToken(dashboard, signal),
  parameters: { timerange, aggregation, filters },
});
```

After `navigate`, the library renews with the target's `fetchToken`. A drill-down into _Partner
product_ opens it with the drill-down's filter values that are not `null` (`kettle_product`, and
`kettle_partner` when one is chosen); the token still fixes the partner or the chain.

The effect returns `() => controller.abort()`: aborting the `signal` destroys the embed, so leaving
the page cleans up the iframe, its timers and its listeners. The page wraps `Portal` in
`{#key}` on the partner and the language, so switching either mounts a fresh embed.

The library fetches the first token, creates the iframe, renews the token at 80% of its lifetime,
answers the dashboard's `secretExpired`, and catches up when a sleeping tab becomes visible. The
page sends `changeParameters` from its own controls, follows `parametersChanged` back, and calls
`setDarkMode` when the theme toggle changes `<html data-theme>`.

The inspector beside the dashboard shows the code above **read from this app's source**:
[`src/lib/server/source.ts`](src/lib/server/source.ts) imports the two files with Vite's `?raw` and
cuts out the lines between `// #region` and `// #endregion`, at build time, so it cannot drift.

## 6. Languages

The locale is the first path segment. A param matcher in [`src/params.ts`](src/params.ts) accepts the
five languages only (and types the param as a `Locale`), so routes live under
`src/routes/[locale=locale]/`; `/` ([`src/routes/+server.ts`](src/routes/+server.ts)) redirects to
the best match for `Accept-Language`.

[`src/lib/i18n.ts`](src/lib/i18n.ts) is a small typed translator over the JSON in
`src/lib/messages/` (`t('controls.by.week')` is checked against the English messages). The
`[locale]` layout sets it as a Svelte context for every component below it. `<html lang>` comes from
`%lang%` in [`src/app.html`](src/app.html), filled in by the `handle` hook.

The embed follows the page: its `locale` is the page's BCP 47 tag (`pt-PT`), and the partner's
currency is passed alongside.

## Files

```
src/
  env.ts                      configuration: public and private variables
  params.ts                   the [locale=locale] matcher
  hooks.server.ts             session → locals.partner, <html lang>
  app.html                    fonts, theme script before first paint
  routes/
    +server.ts                / → /<locale>
    [locale=locale]/
      +layout.svelte          i18n context, <head>
      +page.server.ts         sign-in page data; signIn / signOut actions
      +page.svelte            sign-in page
      portal/                 the Partner Hub
    api/embed-token/+server.ts  signs a token for one dashboard
  lib/
    server/session.ts         the signed session cookie
    server/source.ts          source excerpts for the inspector
    components/               Portal, Inspector, Topbar, Menu, ThemeToggle, …
    dashboards.ts             the three dashboards and their sharing links
    i18n.ts, partners.ts
```

`src/lib/styles/hub.css`, `src/lib/messages/`, `src/lib/data/` and `static/favicon.svg` are copies
written by `tools/sync.ts` from `shared/`; edit those, not the copies.
