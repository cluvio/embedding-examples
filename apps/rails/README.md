# Partner Hub · Rails

The Kettle & Beancounter Partner Hub in Rails 8.1: a wholesale partner signs in, and Cluvio
dashboards, signed for that partner only, are embedded in the page. [SPEC.md](../../SPEC.md) describes
what every version of the Hub does; this one is built the Rails way: a controller signs the token
with [ruby-jwt](https://github.com/jwt/ruby-jwt), Rails' encrypted cookie session holds the partner,
and Hotwire (Turbo and Stimulus, through import maps) runs the page.

It runs at [rails.embed-demo.cluvio.com](https://rails.embed-demo.cluvio.com).

```sh
cp .env.example .env   # and fill it in
bundle install
bin/dev                # http://localhost:4104
```

`bin/rails test`, `bin/rubocop` and `bin/brakeman` check it; `bin/ci` runs all three.

The rest of this file builds the app from an empty Rails project, one step at a time.

## 1. Create the project

The Hub has no database, no mail and no background jobs, so leave them out:

```sh
rails new partner_hub --skip-active-record --skip-active-storage --skip-active-job \
  --skip-action-mailer --skip-action-mailbox --skip-action-text --skip-action-cable \
  --skip-jbuilder --skip-system-test --skip-kamal --skip-thruster --skip-solid \
  --skip-ci --skip-devcontainer --skip-bundler-audit
```

What stays is Action Pack, Action View, Propshaft, import maps, Turbo, Stimulus, Minitest, RuboCop
and Brakeman. Then add the two gems the Hub needs:

```ruby
# Gemfile
gem "jwt"         # signs the Cluvio embed tokens
gem "rails-i18n"  # month names and date formats in every language the Hub speaks
```

## 2. Configuration

Everything comes from the environment ([.env.example](.env.example)):

| Variable | |
|---|---|
| `CLUVIO_DASHBOARDS_URL` | Where sharing links are served: `https://dashboards.cluvio.com` in every region, or a white-labelled sharing domain. |
| `CLUVIO_DASHBOARD_ID` | The *Partner portal* dashboard. |
| `CLUVIO_SHARING_TOKEN` | Its sharing link, with *Require Sharing Secret* on. |
| `CLUVIO_DELIVERIES_DASHBOARD_ID`, `CLUVIO_DELIVERIES_SHARING_TOKEN` | *Partner deliveries*, which the Deliveries tab opens, and its own sharing link. |
| `CLUVIO_PRODUCT_DASHBOARD_ID`, `CLUVIO_PRODUCT_SHARING_TOKEN` | *Partner product*, which a drill-down from *What you order* opens, and its own sharing link. The portal's link must not grant it, so the drill-down reaches the page as a `drillDown` event. |
| `CLUVIO_EMBED_SECRET` | The organization's embed secret. **Server only.** |
| `CLUVIO_INVOICE_REPORTS` | Reports hidden from partners invoiced centrally. Without it, they get no token. |
| `CLUVIO_TOKEN_TTL` | Seconds a token lives (default 300). |
| `SESSION_SECRET` | Encrypts the session cookie in production (`config.secret_key_base`). |

A token is signed for one sharing link, so each dashboard has its own. `Dashboard` reads a
dashboard's pair of variables by its name:

```ruby
# app/models/dashboard.rb
class Dashboard < Data.define(:name, :dashboard_id, :sharing_token)
  PREFIXES = { "portal" => "CLUVIO", "deliveries" => "CLUVIO_DELIVERIES", "product" => "CLUVIO_PRODUCT" }.freeze

  def self.find(name)
    prefix = PREFIXES[name] or return
    new(name:, dashboard_id: ENV.fetch("#{prefix}_DASHBOARD_ID"), sharing_token: ENV.fetch("#{prefix}_SHARING_TOKEN"))
  end
end
```

`bin/dev` reads `.env` before it starts the server, so no gem is needed for it. In production the
platform sets the variables ([fly.toml](fly.toml) for Fly.io).

## 3. Partners, and the session

The partners are a fixed list, [config/partners.json](config/partners.json). A `Data` class is all a
read-only record needs:

```ruby
# app/models/partner.rb
class Partner < Data.define(:id, :name, :kind, :city, :country, :locale, :currency, :since, :invoiced_centrally, :chain)
  # A head office's chain, the dashboards' `kettle_chain` filter value; nil for a single location.
  def initialize(chain: nil, **) = super

  ALL = JSON.parse(Rails.root.join("config/partners.json").read).map do |attributes|
    attributes = attributes.transform_keys { it.underscore.to_sym }
    new(**attributes.merge(since: Date.iso8601(attributes[:since])))
  end.freeze

  def self.find(id) = ALL.find { it.id == Integer(id, exception: false) }
end
```

Signing in is a fake with no passwords: a form posts the partner's id, and the controller keeps it in
the session.

```ruby
# app/controllers/sessions_controller.rb
def create
  partner = Partner.find(params.expect(:partner)) or return head :bad_request

  reset_session
  session[:partner_id] = partner.id
  redirect_to portal_path(locale: partner.locale), status: :see_other
end
```

The session is Rails' default cookie store, which **encrypts and signs** the cookie with
`secret_key_base`: the browser can neither read nor change whose partner it holds. It is httpOnly, so
page scripts cannot read it, and `force_ssl` in production makes it secure. `reset_session` gives
every sign-in a fresh session, so one fixed before signing in is worth nothing.

```ruby
# app/controllers/application_controller.rb
def current_partner
  @current_partner ||= Partner.find(session[:partner_id])
end
```

## 4. The token endpoint

This is the part that matters. The browser never sees the embed secret: it asks the app's own server
for a token, and the server signs one for the partner **in the session**. The request names only the
dashboard, `{"dashboard": "portal" | "deliveries" | "product"}`: none means the portal, and any other
value is a `400` with `{"error": "unknown_dashboard"}`.

```ruby
# config/routes.rb
post "api/embed-token" => "embed_tokens#create", as: :embed_token
# A token never travels in a URL that a proxy or the browser history could keep.
match "api/embed-token", via: :all, to: ->(_env) { [ 405, { "allow" => "POST" }, [] ] }
```

```ruby
# app/controllers/embed_tokens_controller.rb
def create
  # The partner comes from the session, never from the request.
  return render json: { error: "not_signed_in" }, status: :unauthorized unless current_partner

  # The request only says which dashboard: {"dashboard": "deliveries"}. Without one, the portal.
  dashboard = Dashboard.find(params[:dashboard] || "portal") or
    return render json: { error: "unknown_dashboard" }, status: :bad_request

  no_store
  render json: { token: sign_embed_token(current_partner, dashboard) }
end

private
  # Signs a short-lived sharing secret that opens one dashboard's link for one partner only.
  def sign_embed_token(partner, dashboard)
    now = Time.now.to_i
    payload = {
      sharing_token: dashboard.sharing_token,
      keep_open_after_expiration: true,
      # A head office sees every location of its chain; anyone else, only their own.
      fixed_parameters: partner.head_office? ? { kettle_chain: partner.chain } : { kettle_partner: partner.id },
      hidden_reports: (invoice_reports if partner.invoiced_centrally?),
      iat: now,
      exp: now + ENV.fetch("CLUVIO_TOKEN_TTL", "300").to_i
    }.compact

    JWT.encode(payload, ENV.fetch("CLUVIO_EMBED_SECRET"), "HS256")
  end

  # Signing without them would show the partner the reports the page says are hidden.
  def invoice_reports
    ids = ENV.fetch("CLUVIO_INVOICE_REPORTS", "").split(",").map(&:strip).reject(&:empty?)
    ids.presence or raise KeyError, "CLUVIO_INVOICE_REPORTS is not set; see .env.example"
  end
```

Why it is shaped like this:

- **The secret stays on the server.** Only `ENV` on the server has it; the page gets the signed
  token, which is worth nothing for any other partner and expires in minutes.
- **The tenant comes from the session, never the request.** `fixed_parameters.kettle_partner` is the
  dashboard filter Cluvio enforces; whatever the browser posts (`{"partner": 10132}`) is ignored.
  A head office's token fixes `kettle_chain` instead, so it sees every location of its chain. Every
  token fixes exactly one of the two: without either, it would show every partner's numbers.
  Hiding the invoice reports is likewise the server's decision, from the partner record.
- **Short-lived tokens, renewed by the library.** `exp` is a few minutes away. `@cluvio/embed` asks
  for a new token at 80% of its lifetime and hands it to the dashboard, so a leaked token is soon
  useless and the partner never sees an expiry.
- **`keep_open_after_expiration: true`** keeps what a dashboard already shows on screen if a renewal
  is late (a laptop that slept), instead of replacing it with an error; it cannot refresh or apply
  a filter until the library hands it the next token, which it fetches at once.
- **`no_store`, and POST only.** No cache and no history keeps a token. The endpoint keeps Rails'
  CSRF protection: the page sends the token from `csrf_meta_tags` in `X-CSRF-Token`.

## 5. The page, with `@cluvio/embed`

The library is one ES module, vendored as `vendor/javascript/cluvio-embed.js` and pinned:

```ruby
# config/importmap.rb
pin "@cluvio/embed", to: "cluvio-embed.js"
```

The portal view puts the non-secret half of the configuration on a Stimulus controller, and the
controller mounts the dashboard:

```js
// app/javascript/controllers/portal_controller.js
this.embed = await CluvioEmbed.mount({
  container: this.hostTarget,
  dashboardsUrl: this.dashboardsUrlValue,
  ...this.linksValue.portal, // dashboardId, sharingToken
  fetchToken: (signal) => fetchToken("portal", signal), // POST /api/embed-token
  locale: this.localeValue,
  currency: this.currencyValue,
  darkMode: pageDarkMode(),
  parameters: { timerange: "previous_12_weeks", aggregation: "week" },
  drillEvents: true, // a drill-down to a dashboard the link doesn't open: tell the page
  title: this.titleValue,
  signal,
})
this.embed.on("parametersChanged", ({ parameters }) => this.showParameters(parameters))
```

`fetchToken` posts `{"dashboard": …}` to `/api/embed-token` with the CSRF header. The page gets all
three dashboards' links (`linksValue`); the tabs above the embed open the others in the same iframe
with `embed.navigate`, with a `fetchToken` for that dashboard and the host controls' time range and
grouping:

```js
await embed.navigate({
  ...this.linksValue[dashboard], // dashboardId, sharingToken
  fetchToken: (signal) => fetchToken(dashboard, signal),
  parameters: { ...this.controls(), filters },
})
```

The portal's link does not grant *Partner product*, so a drill-down from *What you order* reaches the
page as a `drillDown` event, and the page opens the product with the drill-down's values that are not
null. Turbo Drive replaces the page on every
visit, so `disconnect()` aborts `signal`, which destroys the iframe and stops the renewals; switching
partner renders a new page and mounts a new embed. The portal is exempt from Turbo's cache
(`turbo_exempts_page_from_cache`), so a preview never shows a stale dashboard.

The host controls call `embed.changeParameters`, a `MutationObserver` on `<html data-theme>` calls
`embed.setDarkMode`, and the inspector beside the dashboard shows each token, the code above (read
from these files at request time, by `SourceExcerpt`) and every message that crosses the iframe.

## 6. Languages

The locale is the first segment of every path, and `/` picks one from `Accept-Language`:

```ruby
# config/routes.rb
root to: redirect(status: 302) { |_params, request| "/#{Locale.negotiate(request.headers["Accept-Language"])}" }

scope "/:locale", locale: /en|de|fr|nl|pt/ do
  get "/" => "sessions#new", as: :sign_in
  resource :session, only: %i[create destroy]
  resource :portal, only: :show
end
```

```ruby
# app/controllers/application_controller.rb
around_action :switch_locale

def switch_locale(&action)
  I18n.with_locale(params[:locale], &action)
end

def default_url_options
  { locale: I18n.locale }
end
```

The strings are in `config/locales/<locale>.yml`, under `hub.` (`t("hub.portal.greeting", name:)`),
generated from the repository's `shared/messages` by `tools/sync.ts`. "Partner since" uses
`l(date, format: :month_and_year)`, with the month names from rails-i18n. The embed gets the page's
BCP 47 tag (`pt-PT`) and the partner's currency, so Cluvio's numbers and dates match the page.

## 7. Run and deploy

```sh
bin/dev                 # development, port 4104
bin/rails test          # token endpoint, sessions, locale redirect
fly launch --copy-config --no-deploy && fly secrets set … && fly deploy
```

The Dockerfile is the one Rails generates; it serves on port 4104, the port [fly.toml](fly.toml)
routes to, in Virginia (`iad`).
