# Partner Hub — Django

The Kettle & Beancounter Partner Hub (see [`SPEC.md`](../../SPEC.md)) in Django 6.1: a fake
sign-in, and three Cluvio dashboards embedded in one iframe with
[`@cluvio/embed`](https://github.com/cluvio/cluvio-embed), each signed per partner on the server.

It runs at [django.embed-demo.cluvio.com](https://django.embed-demo.cluvio.com).

```
partnerhub/            the project: settings, urls, wsgi
hub/                   the app
  views.py             pages, sign-in, and POST /api/embed-token (the part that matters)
  urls.py              routes, with the language as a path converter
  middleware.py        activates the language from the URL
  partners.py          partners.json as frozen dataclasses
  cluvio.py            the three dashboards' links, and the Cluvio settings the page needs
  source.py            reads the inspector's code excerpts from this app's own files
  templatetags/hub.py  icons, language links, footer
  templates/hub/       base, sign-in, portal, includes
  static/hub/          hub.css, portal.js (the embed), menus.js, theme.js, tabs.js, vendor/
  tests.py
locale/                gettext catalogues (generated)
```

`hub/static/hub/hub.css`, `favicon.svg`, `vendor/cluvio-embed.js`, `hub/partners.json`,
`hub/stacks.json` and `locale/` are written by `node tools/sync.ts` at the repository root from
`shared/`; edit those, not the copies.

## Run it

You need [uv](https://docs.astral.sh/uv/) (it brings Python 3.12 if you do not have it).

```sh
cp .env.example .env        # fill in the Cluvio values and a SESSION_SECRET
uv run --env-file .env manage.py runserver 0.0.0.0:4103
```

Open <http://localhost:4103>. Tests and lint:

```sh
uv run --env-file .env manage.py test
uv run ruff check . && uv run ruff format --check .
```

The tests need `SESSION_SECRET` (it signs the session cookie); they set the Cluvio values
themselves.

## Building it, step by step

### 1. A project with no database

```sh
uv init --bare --name partner-hub-django
uv add django pyjwt whitenoise gunicorn
uv add --dev ruff
uv run django-admin startproject partnerhub .
uv run manage.py startapp hub
```

PyJWT is the one dependency the embedding needs. WhiteNoise and gunicorn are for production.

The partners are a fixed list and the session lives in a signed cookie, so there is no database
and none of the apps that need one (admin, auth, contenttypes). In `partnerhub/settings.py`,
everything that differs between a laptop and production comes from the environment:

```python
INSTALLED_APPS = ["whitenoise.runserver_nostatic", "django.contrib.staticfiles", "hub"]
DATABASES = {}

SECRET_KEY = os.environ.get("SESSION_SECRET", "")

CLUVIO_DASHBOARDS_URL = os.environ.get("CLUVIO_DASHBOARDS_URL", "https://dashboards.cluvio.com")
CLUVIO_DASHBOARD_ID = os.environ.get("CLUVIO_DASHBOARD_ID", "")
CLUVIO_SHARING_TOKEN = os.environ.get("CLUVIO_SHARING_TOKEN", "")
CLUVIO_DELIVERIES_DASHBOARD_ID = os.environ.get("CLUVIO_DELIVERIES_DASHBOARD_ID", "")
CLUVIO_DELIVERIES_SHARING_TOKEN = os.environ.get("CLUVIO_DELIVERIES_SHARING_TOKEN", "")
CLUVIO_PRODUCT_DASHBOARD_ID = os.environ.get("CLUVIO_PRODUCT_DASHBOARD_ID", "")
CLUVIO_PRODUCT_SHARING_TOKEN = os.environ.get("CLUVIO_PRODUCT_SHARING_TOKEN", "")
CLUVIO_EMBED_SECRET = os.environ.get("CLUVIO_EMBED_SECRET", "")
CLUVIO_INVOICE_REPORTS = [
    report.strip()
    for report in os.environ.get("CLUVIO_INVOICE_REPORTS", "").split(",")
    if report.strip()
]
CLUVIO_TOKEN_TTL = int(os.environ.get("CLUVIO_TOKEN_TTL", "300"))
```

`uv run --env-file .env` loads `.env` without another dependency.

The Hub embeds three dashboards, *Partner portal*, *Partner deliveries* and *Partner product*, each
through a sharing link of its own. A token is signed for one link, so `hub/cluvio.py` names them
and finds each one's settings by prefix:

```python
DASHBOARDS = {"portal": "CLUVIO", "deliveries": "CLUVIO_DELIVERIES", "product": "CLUVIO_PRODUCT"}


def link(dashboard: str) -> dict[str, str]:
    prefix = DASHBOARDS[dashboard]
    return {
        "dashboardId": required(f"{prefix}_DASHBOARD_ID"),
        "sharingToken": required(f"{prefix}_SHARING_TOKEN"),
    }
```

One Django default has to change for embedding. `SecurityMiddleware` sends
`Referrer-Policy: same-origin`, which gives the dashboard's iframe no referrer at all. Where the
browser has no `location.ancestorOrigins` (Firefox), Cluvio reads the embedding site from the
referrer, for the organization's usage statistics. Use the browser's own default instead:

```python
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
```

### 2. The session: who the partner is

```python
SESSION_ENGINE = "django.contrib.sessions.backends.signed_cookies"
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SECURE = not DEBUG
```

The session holds the partner's id and nothing else, in a cookie signed with `SECRET_KEY`: the
browser cannot change whose partner it is, and httpOnly keeps it from page scripts. Signing in is
a form posting to a view:

```python
@require_POST
def sign_in(request: HttpRequest, locale: str) -> HttpResponse:
    """Signs in as the chosen partner (or switches to it), in the partner's own language."""
    partner = find_partner(request.POST.get("partner"))
    if partner is None:
        return HttpResponseBadRequest("Unknown partner")
    request.session[SESSION_PARTNER] = partner.id
    return HttpResponseSeeOther(reverse("portal", kwargs={"locale": partner.locale}))
```

In a real app this is your login; what matters is that the server knows the tenant.

### 3. The token endpoint

This is the whole server half of embedding, in `hub/views.py`:

```python
def sign_embed_token(partner: Partner, dashboard: str) -> str:
    """Signs a short-lived sharing secret that opens one dashboard's link for one partner only."""
    claims = {
        "sharing_token": link(dashboard)["sharingToken"],
        "keep_open_after_expiration": True,
        # A head office sees every location of its chain; anyone else, only their own.
        "fixed_parameters": (
            {"kettle_chain": partner.chain} if partner.chain else {"kettle_partner": partner.id}
        ),
    }
    if partner.invoiced_centrally:
        # Signing without them would show the partner the reports the page says are hidden.
        claims["hidden_reports"] = required("CLUVIO_INVOICE_REPORTS")

    now = datetime.now(UTC)
    claims |= {"iat": now, "exp": now + timedelta(seconds=settings.CLUVIO_TOKEN_TTL)}
    return jwt.encode(claims, required("CLUVIO_EMBED_SECRET"), algorithm="HS256")


@never_cache
@require_POST
def embed_token(request: HttpRequest) -> JsonResponse:
    # The partner comes from the session, never from the request.
    partner = current_partner(request)
    if partner is None:
        return JsonResponse({"error": "not_signed_in"}, status=401)

    # The request only says which dashboard: {"dashboard": "deliveries"}. Without one, the portal.
    dashboard = requested_dashboard(request)
    if dashboard is None:
        return JsonResponse({"error": "unknown_dashboard"}, status=400)

    return JsonResponse({"token": sign_embed_token(partner, dashboard)})
```

and its route, outside the language prefix: `path("api/embed-token", views.embed_token)`.
`requested_dashboard` reads the JSON body: no body or no `dashboard` means `portal`, a name it does
not know answers `400 {"error": "unknown_dashboard"}`.

Why it looks like this:

- **The secret stays on the server.** `CLUVIO_EMBED_SECRET` is read here and nowhere else; the
  browser receives only the signed token. Anyone holding the secret could sign a token for any
  partner.
- **The tenant comes from the session, never from the request.** `fixed_parameters` pins the
  dashboard's `kettle_partner` filter, and the viewer cannot change a fixed parameter. If the id
  came from the request body, any partner could ask for another's numbers. The request names only
  the dashboard, and every dashboard's token fixes the same partner. The same goes for
  `hidden_reports`: the server decides from the partner record.
- **Exactly one of `kettle_partner` and `kettle_chain`.** A head office (a partner record with a
  `chain`) gets `kettle_chain`, so it sees every location of its chain; everyone else gets
  `kettle_partner`. A token that fixed neither would show every partner's numbers.
- **Short-lived.** A token lives `CLUVIO_TOKEN_TTL` seconds (5 minutes). A leaked token is soon
  useless; `@cluvio/embed` fetches a fresh one before it expires, so the viewer never notices.
- **`keep_open_after_expiration`** keeps an open dashboard showing after its token expires (a
  laptop that slept), until the library hands it the next one, rather than replacing it with an
  error.
- **POST only, never cached.** `@require_POST` answers a GET with 405, so a token never ends up in
  a URL a proxy or history could keep; `@never_cache` sends `Cache-Control: no-store`.
- **CSRF stays on.** The endpoint changes nothing, but it acts on the session cookie, and Django's
  CSRF check is how a Django view says "only this site's pages may call me". The page sends the
  token from a meta tag (next step).

`jwt.encode` turns the `datetime`s into the numeric `iat` and `exp` claims.

### 4. The page

`base.html` renders the CSRF token for scripts and maps the bare specifier `@cluvio/embed` to the
vendored module with an import map. `{% static %}` resolves to the hashed file name in
production, so module imports keep working with long-cached static files:

```html
<meta name="csrf-token" content="{{ csrf_token }}">
<script type="importmap">{"imports": {"@cluvio/embed": "{% static 'hub/vendor/cluvio-embed.js' %}"}}</script>
```

The portal view passes the page what it needs, all of it non-secret, with `json_script`:

```html
{{ page|json_script:"portal-config" }}
<script type="module" src="{% static 'hub/portal.js' %}"></script>
```

`hub/static/hub/portal.js` is a native ES module, no bundler:

```js
import { CluvioEmbed } from '@cluvio/embed';

async function fetchToken(dashboard, signal) {
  const csrfToken = document.querySelector('meta[name="csrf-token"]').content;
  const response = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ dashboard }),
    signal,
  });
  if (!response.ok) throw new Error(`Token request failed: ${response.status}`);
  const { token } = await response.json();
  return token;
}

const embed = await CluvioEmbed.mount({
  container,
  dashboardsUrl: config.embed.dashboardsUrl,
  ...config.embed.links.portal, // dashboardId, sharingToken
  fetchToken: (signal) => fetchToken('portal', signal), // POST /api/embed-token
  locale: config.localeTag,
  currency: config.currency,
  darkMode: pageDarkMode(),
  parameters: { timerange: 'previous_12_weeks', aggregation: 'week' },
  drillEvents: true, // a drill-down to a dashboard the link doesn't open: tell the page
  title: config.title,
  signal,
});
embed.on('parametersChanged', ({ parameters }) => { … });
embed.on('drillDown', ({ dashboardId, filters }) => { … }); // Partner product: open it
```

The library calls `fetchToken` for the first token, again at 80% of each token's lifetime, when
the dashboard reports an expired one, and when the tab becomes visible after a renewal was due.

The tabs above the embed, and a drill-down from *What you order* into *Partner product*, open the
other dashboards in the same iframe with `navigate`, a `fetchToken` for that dashboard's link, and
the time range and grouping the host controls show:

```js
await embed.navigate({
  ...config.embed.links[dashboard], // dashboardId, sharingToken
  fetchToken: (signal) => fetchToken(dashboard, signal),
  parameters: { ...controls, filters },
});
```

The portal's link does not grant *Partner product*, so the dashboard reports that drill-down as a
`drillDown` event rather than following it; the page opens the product with the drill-down's
filter values that are not `null`. After `navigate`, the library renews with the new `fetchToken`.
The page's own controls call `embed.changeParameters(…)`, and a `MutationObserver` on
`<html data-theme>` calls `embed.setDarkMode(…)`.

The rest of the JavaScript is small and generic: `menus.js` closes the `<details>` menus on
Escape or a click outside, `theme.js` is the dark-mode toggle, `tabs.js` the inspector's tabs.
No HTMX: nothing on these pages is a server round trip that a fragment swap would improve.

### 5. Languages

The catalogues in `locale/` are keyed by the English text, so templates use it directly:

```html
{% translate "Sign in as a partner" %}
{% blocktranslate with name=partner.name %}Welcome back, {{ name }}{% endblocktranslate %}
```

and Python uses `gettext` / `gettext_lazy` with the same strings. `LOCALE_PATHS` points at
`locale/`; the `.mo` files are generated too, so gettext need not be installed.

The language is the first segment of every path: `/de` is the sign-in page, `/de/portal` the
Hub. Django's `i18n_patterns` cannot express `/de` (it always puts a slash after the language,
`/de/`), so `hub/urls.py` captures it with a path converter, and a small middleware activates it:

```python
class LocaleConverter:
    regex = "|".join(code for code, _ in settings.LANGUAGES)
    …

register_converter(LocaleConverter, "locale")

urlpatterns = [
    path("", views.home, name="home"),
    path("api/embed-token", views.embed_token, name="embed-token"),
    path("<locale:locale>", views.sign_in_page, name="sign-in"),
    path("<locale:locale>/portal", views.portal, name="portal"),
    path("<locale:locale>/session", views.sign_in, name="session"),
    path("<locale:locale>/session/delete", views.sign_out, name="session-delete"),
]
```

`/` redirects with Django's own `get_language_from_request`, which reads `Accept-Language`. The
language switcher reverses the current view with another `locale`. "Partner since" is
`{{ partner.since|date:"YEAR_MONTH_FORMAT" }}`, Django's own localized format.

## Production (Fly.io)

`DJANGO_DEBUG` unset means production: secure cookies, and WhiteNoise serving the static files
that `collectstatic` hashed and compressed (`CompressedManifestStaticFilesStorage`).
`DJANGO_ALLOWED_HOSTS` lists the host names.

```sh
fly launch --copy-config --no-deploy
fly secrets set CLUVIO_DASHBOARD_ID=… CLUVIO_SHARING_TOKEN=… \
  CLUVIO_DELIVERIES_DASHBOARD_ID=… CLUVIO_DELIVERIES_SHARING_TOKEN=… \
  CLUVIO_PRODUCT_DASHBOARD_ID=… CLUVIO_PRODUCT_SHARING_TOKEN=… CLUVIO_EMBED_SECRET=… \
  CLUVIO_INVOICE_REPORTS=… SESSION_SECRET="$(openssl rand -base64 32)"
fly deploy
```

The `Dockerfile` installs the locked dependencies with uv, runs `collectstatic`, and starts
gunicorn on port 8000; `fly.toml` runs it in Frankfurt (`fra`). Fly terminates TLS and forwards
`X-Forwarded-Proto`, which `SECURE_PROXY_SSL_HEADER` trusts.
