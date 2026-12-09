# The Partner Hub: what every app does

Every app in `apps/` is the same product, the **Kettle & Beancounter Partner Hub**, built in a
different stack. This file is the contract between them: what each page shows, what each route
answers, and what the end-to-end suite in `e2e/` checks. When an app and this file disagree, one of
them is wrong.

Kettle & Beancounter is a fictional coffee roaster. Its wholesale partners (cafés, offices, grocers)
sign in to the Partner Hub to see what they spend, what they order and what they owe. The numbers
come from three Cluvio dashboards, embedded in one iframe and signed per partner:

- *Partner portal*, the main page;
- *Partner deliveries*, which the page's Deliveries tab opens;
- *Partner product*, which a drill-down from the portal's *What you order* opens.

Each has a sharing link of its own: a token is signed for one link, so the app signs one for
whichever dashboard the iframe shows.

## Configuration

Every app reads the same environment variables. `.env.example` in each app lists them.

| Variable | Meaning |
|---|---|
| `CLUVIO_DASHBOARDS_URL` | Where sharing links are served. Default `https://dashboards.cluvio.com`, for organizations in every region: a link finds its region itself. Another value only for a white-labelled sharing domain. |
| `CLUVIO_DASHBOARD_ID` | The *Partner portal* dashboard's id, e.g. `e805-pqzp-g7rq`. |
| `CLUVIO_SHARING_TOKEN` | The sharing link's token (a UUID). The link must have *Require Sharing Secret* on. |
| `CLUVIO_DELIVERIES_DASHBOARD_ID`, `CLUVIO_DELIVERIES_SHARING_TOKEN` | *Partner deliveries* and its own sharing link, the same way. |
| `CLUVIO_PRODUCT_DASHBOARD_ID`, `CLUVIO_PRODUCT_SHARING_TOKEN` | *Partner product* and its own sharing link. The portal's link must not grant this dashboard: then a drill-down to it reaches the page as a `drillDown` event, and the page opens it with a token for this link. |
| `CLUVIO_EMBED_SECRET` | The organization's embed secret. **Server only.** Never sent to the browser, never logged. |
| `CLUVIO_INVOICE_REPORTS` | Comma-separated report ids (public ids, like `q694-zrqq-m8jo`) hidden from centrally invoiced partners (*Open invoices*, *Invoices*). Required for them: without it, an app refuses to sign their token rather than sign one that hides nothing. Cluvio ignores an id it cannot find on the link's dashboards, so a wrong one hides nothing, without an error. |
| `CLUVIO_TOKEN_TTL` | Seconds a signed token lives. Default `300`. The e2e suite sets it low to watch renewals. |
| `SESSION_SECRET` | Signs or encrypts the app's own session cookie. |

## The partners

A fixed list, the same in every app (`shared/partners.json` is the source; each app keeps its own
copy in its own idiom). `id` is the partner's id in the sample data, and the value of the dashboards'
`kettle_partner` filter, except for a head office.

| id | Name | Kind | City | Country | Locale | Currency | Invoiced centrally |
|---|---|---|---|---|---|---|---|
| 10089 | Lantern Coffee House | cafe | Lisbon | PT | pt | EUR | |
| 10258 | Linden Workspace | office | Rotterdam | NL | nl | EUR | |
| 10132 | Marigold Grocers | grocer | Hamburg | DE | de | EUR | |
| 20400 | Juniper & Rye — Paris 1 | cafe | Paris | FR | fr | EUR | yes |
| 20000 | Juniper & Rye — Head office | chain | Paris | FR | fr | EUR | |
| 10046 | Sparrow Grocers | grocer | London | GB | en | GBP | |
| 10205 | Pebble Grocers | grocer | Portland | US | en | USD | |

*Head office*: a record with `chain` (`"Juniper & Rye"`, the dashboards' `kettle_chain` filter value)
is the chain's head office. Its id is the app's own, not a partner in the sample data: its token
fixes `kettle_chain` instead of `kettle_partner`, so it sees every location of the chain, and can
pick one in Cluvio's filter bar. The page says so in a notice.

*Invoiced centrally*: in this demo's story, the location's invoices go to the chain's head office, so
its token hides the invoice reports (`hidden_reports`). The flag is the app's own partner record;
the sample data has invoices for every partner, which is what makes hiding them visible. That decision is the server's, from the partner record; nothing in
the browser can change it.

## Languages

`en`, `de`, `fr`, `nl`, `pt`: English plus the language of every non-English country Kettle has
partners in. Every user-visible string of the app is translated (`shared/messages/<locale>.json` is
the source). The locale is in the URL path (`/de/portal`), so a link carries its language; `/`
redirects to the locale the browser prefers (`Accept-Language`), falling back to `en`.

The embed follows the page: the iframe gets `locale=<tag>` with the BCP 47 tag of the page's
language (`en-US`, `de-DE`, `fr-FR`, `nl-NL`, `pt-PT`), so Cluvio's own UI and its number and date
formats match. The partner's currency is passed as `currencySymbol` / `currencySymbolPost`, derived
from the locale by `@cluvio/embed`.

## Pages and routes

Paths are the same in every app. `:locale` is one of the five above.

### `GET /` → redirect to `/:locale`

### `GET /:locale` — sign in

A fake sign-in with no passwords: the list of partners, each a button. Choosing one is a `POST` that
puts the partner's id in the **server-side session** (a signed or encrypted cookie, or a server
store) and redirects to `/:locale/portal`. If the session already has a partner, the page still
shows the list (it is also how you switch), with that partner marked.

If the session already has a partner, its card is marked `aria-current="true"` with a *Signed in*
badge.

Must show: the brand, a one-line explanation that this is a demo of Cluvio embedded analytics built
with *<framework>*, the partner list (name, kind, city, country), the language switcher.

### `POST /:locale/session` — sign in as / switch partner

Form field `partner` (the id). Unknown id → `400`. Sets the session, redirects (`303`) to
`/<the partner's locale>/portal`: signing in as the Lisbon café shows the Hub, and the dashboard,
in Portuguese. The language switcher changes it from there.

Next.js (Server Actions) and SvelteKit (form actions, `?/signIn` and `?/signOut`) do this, and
sign-out, in their own idiom for forms; the form then posts to the page's own path, and nothing
else changes.

### `POST /:locale/session/delete` (or `DELETE /:locale/session`) — sign out

Clears the session, redirects to `/:locale`.

### `GET /:locale/portal` — the Partner Hub

Without a partner in the session → redirect to `/:locale`.

The page has:

1. **Top bar**: brand; the partner switcher (current partner; a menu of the others, each a `POST`
   to `/:locale/session`); the language switcher (same path, other locale); the theme toggle; sign
   out.
2. **Header**: a greeting with the partner's name; kind, city and "partner since"; the **host
   controls**: time range (`previous_4_weeks`, `previous_12_weeks`, `previous_6_months`,
   `previous_12_months`) and aggregation (`day`, `week`, `month`). Default: 12 weeks, by week.
3. A notice when the partner is invoiced centrally: the invoice reports are hidden by the token.
   For a head office, a notice that it sees every location of its chain.
4. **The dashboard tabs**, above the embed: *Overview* (Partner portal) and *Deliveries* (Partner
   deliveries), and, after a drill-down, *Product* with the product's SKU. A tab opens its
   dashboard in the same iframe with the library's `navigate`, with a token signed for that
   dashboard's link and the time range and grouping the host controls show.
5. **The embed**: the dashboard, created by `@cluvio/embed`, as tall as the dashboard says it is
   (`embedSize`). It opens on *Partner portal*.
6. **The inspector**, beside the embed on wide screens and below it (collapsible) on narrow ones:
   - **Token**: a ring counting down to the next renewal, the expiry time, the renewal count, and the
     decoded token payload (pretty-printed JSON, `fixed_parameters` and `hidden_reports`
     highlighted). It updates on every renewal.
   - **Code**: the server code that signed the token, **read from the app's own source** (the
     signing function and the endpoint, 20–30 lines, with file path and line numbers), and the few
     lines of `@cluvio/embed` the page uses, read the same way. Both are syntax-coloured by the
     app's server as it reads them: comments, strings, numbers, keywords, literals and the names of
     functions called or defined, in the classes `c-comment`, `c-string`, `c-number`, `c-keyword`,
     `c-literal` and `c-function`.
   - **Events**: a live log of what crossed the iframe boundary, newest first, at most 50 entries:
     events from the embed (`embedSize`, `parametersChanged`, `parametersReverted`,
     `secretExpired`), actions sent to it (`changeParameters`, `updateSharingSecret`,
     `updateSettings`), and renewals. Each entry shows its payload as JSON, coloured like the
     token's.

Host controls ↔ embed:
- Changing a host control sends `changeParameters` with `timerange` and `aggregation`.
- `parametersChanged` from the embed (someone used Cluvio's own filter bar) updates the host
  controls. A time range that is not one of the four presets shows as *Custom*.
- The theme toggle sends `updateSettings` with `darkMode`.

Drill-down: the embed is mounted with `drillEvents`, so a drill-down to a dashboard the portal's
link does not grant arrives as `drillDown`. When its `dashboardId` is *Partner product*'s, the page
opens it with `navigate`, its filters being the drill-down's values that are not `null`
(`kettle_product`, and `kettle_partner` when one is chosen). Others are only logged. A token still
fixes the partner or the chain, whatever the filters ask for.

### `POST /api/embed-token` — sign a token

The only route the browser calls for a token. It reads the partner **from the session only**: any
partner id in the request body or query is ignored. No partner in the session → `401` with
`{"error": "not_signed_in"}`.

The JSON body names the dashboard to sign for: `{"dashboard": "portal" | "deliveries" | "product"}`.
No body, or no `dashboard`, means `portal`. Any other value → `400` with
`{"error": "unknown_dashboard"}`.

Responds `200` with:

```json
{ "token": "<JWT>" }
```

The JWT is HS256-signed with `CLUVIO_EMBED_SECRET` and carries exactly:

```json
{
  "sharing_token": "<the dashboard's sharing token>",
  "exp": <now + CLUVIO_TOKEN_TTL>,
  "iat": <now>,
  "keep_open_after_expiration": true,
  "fixed_parameters": { "kettle_partner": <partner id, a number> }, // a head office: { "kettle_chain": "<chain>" }
  "hidden_reports": ["<report public id>", …] // only for partners invoiced centrally
}
```

Every token fixes exactly one of `kettle_partner` and `kettle_chain`: without either, it would show
every partner's numbers.

`Cache-Control: no-store`. A `GET` is not accepted (`405`), so a token is never in a URL a proxy or
browser history could keep.

## The browser half

Every app uses [`@cluvio/embed`](https://github.com/cluvio/cluvio-embed) for the iframe, the renewals and the messages:

```ts
const embed = await CluvioEmbed.mount({
  container,
  dashboardsUrl, dashboardId, sharingToken,          // not secret: in the page
  fetchToken: () => post('/api/embed-token', { dashboard: 'portal' }), // the app's own server signs
  locale: 'pt-PT', currency: 'EUR',
  parameters: { timerange: 'previous_12_weeks', aggregation: 'week' },
  drillEvents: true,
});
embed.on('parametersChanged', ({ parameters }) => …);
embed.changeParameters({ timerange: 'previous_4_weeks' });
embed.on('drillDown', ({ dashboardId, filters }) => …);
await embed.navigate({
  dashboardId, sharingToken,                         // Partner deliveries' link
  fetchToken: () => post('/api/embed-token', { dashboard: 'deliveries' }),
  parameters: { timerange, aggregation },
});
```

The library renews the token at 80% of its lifetime, answers `secretExpired` by fetching a new one,
and catches up immediately when the tab becomes visible after the timer was due (a laptop that
slept). After `navigate`, it renews with the target's `fetchToken`.

## Look

One design, `shared/styles/hub.css`, copied into every app: same tokens, same components, light and
dark, responsive from 360 px. The pages look the same in all four, so they use the same markup and
class names: `apps/nextjs` is the reference (its rendered HTML at `/en` and `/en/portal` is the
markup to match). Fonts: Inter, Fraunces (with the `SOFT` and `opsz` axes) and JetBrains Mono from
Google Fonts.

**Theme.** `<html data-theme="light|dark">` when the viewer chose one with the toggle (kept in
`localStorage` under `theme`, applied by an inline script before first paint); no attribute means
the system's. The embed opens with `darkMode` `true`/`false`/`'auto'` accordingly, and the page
watches `data-theme` (a `MutationObserver`) to call the library's `setDarkMode`, which sends
`updateSettings`, when it changes.

**Menus** (partner switcher, language) are `<details class="menu">`, so they work without
JavaScript; a little script closes them on Escape and on a click outside.

**Hooks the e2e suite relies on**, identical in every app:
- `.embed-card[data-state="loading|ready|error"]`: `ready` after the first `embedSize`.
- `[data-testid="token-payload"]`: the `<pre>` with the decoded payload.
- `[data-testid="renewals"]`: the renewal count.
- `.event` per log entry, its name in a `<strong>`; the inspector's tabs are `role="tab"` inside
  `.inspector`.
- `.dashboard-tabs`, `role="tablist"`, with a `role="tab"` button per dashboard, in the order
  Overview, Deliveries, Product; `aria-selected="true"` on the one shown. The embed card is their
  `role="tabpanel"`, `id="dashboard"`. They are disabled until the embed is `ready`.
- Partner cards are `<button>`s whose accessible name starts with the partner's name.

**Translations** come from `shared/messages/<locale>.json`; `tools/sync.ts` writes each app's copy
(JSON, gettext catalogues for Django keyed by the English text, YAML under `hub.` for Rails). Never
hand-edit a copy.

## Running locally

| App | Port |
|---|---|
| index page | 4100 |
| Next.js | 4101 |
| SvelteKit | 4102 |
| Django | 4103 |
| Rails | 4104 |

## What the e2e suite checks

`e2e/` runs against any app by `BASE_URL`:

1. `/` redirects to a locale; the sign-in page lists seven partners.
2. Signing in as Lantern Coffee House lands on `/pt/portal`; the greeting names the partner.
3. The token in the inspector carries `fixed_parameters.kettle_partner = 10089`, `exp - iat` equal to
   the TTL, and no `hidden_reports`.
4. The iframe loads the *Partner portal* and shows its reports.
5. Switching to Juniper & Rye gives a token with `hidden_reports`, and the notice.
6. `POST /api/embed-token` with `{"partner": 10132}` in the body still signs the session's partner;
   without a session it answers `401`; `GET` answers `405`. For each of three personas (a partner,
   a centrally invoiced partner, the head office) and each dashboard, the token is for that
   dashboard's link and fixes exactly the partner or the chain; an unknown dashboard answers `400`.
   The head office's token fixes `kettle_chain` and hides nothing.
7. With a short TTL, the renewal count goes up and the events log shows `updateSharingSecret`.
8. Changing the time range logs `changeParameters`. The Deliveries tab opens Partner deliveries in
   the same iframe, with a token for its link, and Overview goes back.
9. Each language renders its own strings (`<html lang>` and a translated heading), and the iframe
   gets the matching `locale`.
10. At phone width the iframe takes the height the dashboard reports, and the page does not scroll
    sideways. (A full-height iframe at phone width needs the frontend change that reports the
    height again after the reports stack into one column; it is not yet released.)
