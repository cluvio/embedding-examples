# Cluvio embedding examples

**One app, built four times**: the Kettle & Beancounter *Partner Hub*, a wholesale portal with a
Cluvio dashboard embedded in it, in the stacks our customers build with. Each partner sees their own
spend, orders and invoices, and nobody else's.

| | Live | Signs the token in | Session | Page |
|---|---|---|---|---|
| [**Next.js**](apps/nextjs) | [nextjs.embed-demo.cluvio.com](https://nextjs.embed-demo.cluvio.com) | a route handler | signed cookie (`jose`) | React Server and Client Components |
| [**SvelteKit**](apps/sveltekit) | [sveltekit.embed-demo.cluvio.com](https://sveltekit.embed-demo.cluvio.com) | a `+server.ts` endpoint | signed cookie (`jose`) | Svelte 5 |
| [**Django**](apps/django) | [django.embed-demo.cluvio.com](https://django.embed-demo.cluvio.com) | a view | Django's signed-cookie sessions | templates, ES modules |
| [**Rails**](apps/rails) | [rails.embed-demo.cluvio.com](https://rails.embed-demo.cluvio.com) | a controller | Rails' encrypted cookie session | Hotwire, Stimulus |

Every app's README is a tutorial, from an empty project of that framework to the Hub.

## Why these exist

Embedding a Cluvio dashboard is two halves, and the hard one is yours:

1. **The server signs.** The dashboard's sharing link requires a *secret*: a short-lived JWT your
   server signs with your organization's embed secret. It names the viewer's tenant in
   `fixed_parameters`, taken from **your own session**, never from the request, so nobody sees
   another tenant's rows by editing a URL. The secret never reaches the browser.
2. **The browser keeps it signed.** The token expires in minutes, so the page has to ask for a new
   one before it does, hand it to the iframe, and answer the dashboard when it reports an expired
   one. [`@cluvio/embed`](https://github.com/cluvio/cluvio-embed) does that, sizes the iframe to the dashboard, and turns
   the `postMessage` API into typed calls and events.

Beside the dashboard, each app shows what is going on: the decoded token with a countdown to its
renewal, the code that signed it (read from the app's own source), and every message crossing the
iframe.

## The repository

```
SPEC.md            what every app does: pages, routes, the token, what the tests check
apps/              the four apps
shared/            partners, translations (en, de, fr, nl, pt), the stylesheet, the brand
e2e/               one Playwright suite, run against any app by URL
site/              the index page linking all four
tools/             sync.ts, which copies shared/ into each app
```

The apps are what a customer would write: no shared server code, one dependency for JWT signing
per stack. What they have in common lives in `shared/` and is **copied** into each app by
`npm run sync`, in that app's own format, so any app can be copied out of this repository and
still work. CI fails when a copy is out of date.

## Running an app

Each app reads the same environment variables (its `.env.example` lists them): the dashboard's id,
its sharing link (with *Require Sharing Secret* on), the organization's embed secret, and a session secret.

```sh
npm install && npm run sync
npm run dev -w apps/nextjs            # http://localhost:4101
```

The other apps' READMEs say how to run them: SvelteKit on 4102, Django on 4103, Rails on 4104.
The index page is `site/`, any static server, on 4100.

Opening the development servers from another machine (a remote box, a phone on the LAN) needs
that hostname allowed, each framework in its own way: `ALLOWED_DEV_ORIGINS` (Next.js, read in
`next.config.ts`), `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` (SvelteKit), `DJANGO_ALLOWED_HOSTS`
and `RAILS_DEVELOPMENT_HOSTS`, each a comma-separated list.

The dashboards are *Partner portal*, *Partner deliveries* and *Partner product*, from Cluvio's
Kettle & Beancounter sample data. To run an app against your own organization, it needs dashboards
whose reports filter on `kettle_partner` and `kettle_chain` filter variables (and `kettle_product`
on the product), and a sharing link to each with *Require Sharing Secret* and *Allow User to Change
Filters* turned on. The portal's link must not also grant *Partner product*, so that a drill-down
to it reaches the page.

## Deploying

Next.js and SvelteKit run on Vercel, Django and Rails on Fly.io, one EU and one US app on each.
Each region's apps embed that region's Cluvio *demo organization*, which Cluvio rebuilds from its
templates whenever they change. A rebuild gives the dashboards, their reports and their sharing
links new ids, so Cluvio then starts `demo-rebuilt.yml` with the new values, and it stores them with the region's two
apps and redeploys them. It can also be started by hand from the Actions tab. A push to `main` that changes any app, the library, `shared/` or
`e2e/` deploys all four, with the values they have (`deploy.yml`). Both go through `deploy-app.yml`, which runs the e2e suite against each deployed
app, as `scheduled.yml` does every morning.

The two workflows share one concurrency group, so deploys never overlap, but GitHub keeps only
one run of a group waiting: a new one cancels the one that was waiting. A push to `main` while a
`demo-rebuilt.yml` run waits behind another cancels it, and that region's apps keep the old
dashboards. Wait until it has started, or re-run it afterwards.

Set by hand, once per app, at its host: `CLUVIO_EMBED_SECRET` (the region's demo organization's;
a rebuild keeps it) and `SESSION_SECRET`.

| | |
|---|---|
| Secrets | `VERCEL_ORG_ID`; per app, so each token deploys only its own: `VERCEL_TOKEN_NEXTJS` and `VERCEL_TOKEN_SVELTEKIT` (each scoped to its project), `VERCEL_PROJECT_ID_NEXTJS`, `VERCEL_PROJECT_ID_SVELTEKIT`, `FLY_API_TOKEN_DJANGO` and `FLY_API_TOKEN_RAILS` (deploy tokens) |
| Variables | `NEXTJS_URL`, `SVELTEKIT_URL`, `DJANGO_URL`, `RAILS_URL`, and `TOKEN_TTL` if not 300 |

### Connecting a region's apps to its demo organization

Which apps belong to which region is `cluvioRegion` in [`shared/stacks.json`](shared/stacks.json):
Next.js and Django are EU, SvelteKit and Rails are US. Once per region:

1. **The GitHub App** (once, shared by both regions). Cluvio starts `demo-rebuilt.yml` as a GitHub App
   installed on this repository. In the organization's *Developer settings → GitHub Apps*, create one
   with *Webhook* off, the repository permission *Actions: Read and write* and nothing else, and
   *Only on this account*. *Request user authorization (OAuth) during installation* stays off and
   *Expire user authorization tokens* is irrelevant: the App acts only as its installation, with
   tokens that last an hour. Note its *App ID*, generate a *private key*, and install it on this
   repository alone (*Only select repositories*).
2. **Cluvio's settings**, in the region's deployment, before its demo organization is built:
   `CLUVIO_EMBEDDING_EXAMPLES_REPOSITORY` (`cluvio/embedding-examples`),
   `CLUVIO_EMBEDDING_EXAMPLES_GITHUB_APP_ID`, and `CLUVIO_EMBEDDING_EXAMPLES_GITHUB_APP_KEY`, the
   private key base64-encoded (`base64 -w0 key.pem`; on macOS `base64 -i key.pem`). Without all three
   Cluvio starts no workflow, and says nothing about it. Set them in production only: the workflow
   knows the region and not the deployment, so a staging demo organization's build would deploy the
   region's public apps with staging's dashboards. Staging's demo works without them; it only tells
   no apps.
3. **The embed secret, staged.** Sign in as the demo organization's admin, copy its embed secret, and
   store it as `CLUVIO_EMBED_SECRET` with the region's two apps without deploying them: on Vercel,
   replace it in the project's Production environment; on Fly.io,
   `flyctl secrets set --stage CLUVIO_EMBED_SECRET=… -a <app>`. The next deploy takes it together with
   the new dashboards, and a deploy before it would pair the old tokens with a secret that does not
   sign for them.
4. **The build.** Building the demo organization (`bin/rails demo:app_demo:create` in a deployment
   that has none, `bin/rails demo:app_demo:refresh` to rebuild one now rather than overnight after
   its templates change) starts `demo-rebuilt.yml`, which deploys the region's apps.
5. **Check.** The Actions tab shows a *Demo rebuilt* run by the App, whose deploys end with a passing
   e2e suite, and each app shows its region's demo. When GitHub refuses or cannot be reached, Cluvio
   retries for an hour and then logs that the workflow must be run by hand: run it from the Actions tab
   with the values of the demo organization's three sharing links (*Partner Hub*,
   *Partner Hub · Deliveries*, *Partner Hub · Product*) and the portal's reports.

From then on nothing is manual: a rebuild starts the workflow. Rotating the embed secret is step 3
and then re-running the region's last *Demo rebuilt* run, which deploys with the same values;
rotating the App's key is step 2.

## Tests

```sh
npm test                                         # tools/ unit tests
BASE_URL=http://localhost:4101 npm run e2e       # the scenario, against one app
```

`TOKEN_TTL` tells the suite the app's `CLUVIO_TOKEN_TTL` when it is not the default 300.

## License

[MIT](LICENSE).
