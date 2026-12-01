# AGENTS.md

Guidance for coding agents working in this repository, or in an app copied out of it.

## What this is

One product, the Kettle & Beancounter *Partner Hub*, built four times: `apps/nextjs`,
`apps/sveltekit`, `apps/django`, `apps/rails`. Each embeds Cluvio dashboards through sharing links
that require a signed secret. [`SPEC.md`](SPEC.md) is the contract between the four: pages, routes,
the token, and what the end-to-end suite checks. When an app and `SPEC.md` disagree, one of them is
wrong.

```
SPEC.md            what every app does
apps/              the four apps
shared/            partners, translations, the stylesheet, the brand: the source of the apps' copies
e2e/               one Playwright suite, run against any app by URL
site/              the index page linking all four
tools/             sync.ts (copies shared/ into each app), demo-config.ts (deploy workflow)
```

## Rules that are the point of the examples

Keep these in any change, and in any app built from one of these:

- **The embed secret is server-only.** `CLUVIO_EMBED_SECRET` signs tokens on the server. It is never
  sent to the browser, never put in a page, and never logged.
- **The tenant comes from the session, never from the request.** The token's `fixed_parameters`
  (`kettle_partner` or `kettle_chain`) are read from the signed-in session. The token endpoint
  ignores any partner, chain or parameter the request names, and is refused without a session and
  over GET.
- **Tokens are short-lived** (`CLUVIO_TOKEN_TTL`, default 300 seconds) and renewed by the browser
  before they expire. A token is signed for one sharing link, so the app signs one for whichever
  dashboard the iframe shows.
- **The apps are what a customer would write.** No server code shared between them, one JWT
  dependency per stack, and nothing else the scenario does not need.

## Changing behaviour

A change to what the Hub does goes into `SPEC.md` and into all four apps, and into `e2e/` when it is
something the suite should check. A change to one app alone is a fix to that app.

## Shared files are copied, not imported

`shared/` is the source; each app holds its own copy, in its own format (JSON, gettext catalogues
for Django, YAML for Rails), so an app still works when copied out of the repository. Edit
`shared/`, never the copies, then run:

```sh
npm run sync            # write the copies (Django and Rails also get @cluvio/embed's module)
npm run sync:check      # what CI runs: fails when a copy is out of date
```

## Commands

From the repository root (an npm workspace for Next.js, SvelteKit and `e2e/`):

```sh
npm install && npm run sync
npm test                                     # tools/ unit tests
npm run dev -w apps/nextjs                   # http://localhost:4101
npm run dev -w apps/sveltekit                # http://localhost:4102
BASE_URL=http://localhost:4101 npm run e2e   # the scenario, against one app
```

Next.js: `npm run lint|typecheck|build -w apps/nextjs`. SvelteKit: `npm run check -w apps/sveltekit`.

Django, in `apps/django`: `uv run --env-file .env manage.py runserver 0.0.0.0:4103`,
`uv run manage.py test`, `uv run ruff check . && uv run ruff format --check .`

Rails, in `apps/rails`: `bundle install`, `bin/dev` (port 4104), `bin/ci` (what CI runs).

## Configuration

Every app reads the same environment variables, listed in its `.env.example` and explained in
`SPEC.md` → *Configuration*. In Cluvio they come from:

- the dashboards' ids, and a sharing link to each with *Require Sharing Secret* and *Allow User to
  Change Filters* on (the link's token is `CLUVIO_*_SHARING_TOKEN`);
- the organization's embed secret, for `CLUVIO_EMBED_SECRET`;
- `SESSION_SECRET` is the app's own, any long random string.

Never commit a `.env` file or put real values in `.env.example`.

## Adapting an app to another product

Start from the app in your stack and its README, which builds it from an empty project. What
changes is the session (your own sign-in instead of the partner picker), the filter variables in
`fixed_parameters` (your tenant's, instead of `kettle_partner`/`kettle_chain`), and the dashboards.
The token endpoint and the browser half stay as they are.
