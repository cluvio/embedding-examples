import { Controller } from "@hotwired/stimulus"
import { CluvioEmbed } from "@cluvio/embed"

const TIMERANGES = ["previous_4_weeks", "previous_12_weeks", "previous_6_months", "previous_12_months"]

// Asks this app's server for a token signed for one dashboard, for the partner in the session.
async function fetchToken(dashboard, signal) {
  const response = await fetch("/api/embed-token", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": document.querySelector("meta[name=csrf-token]").content,
    },
    body: JSON.stringify({ dashboard }),
    signal,
  })
  if (!response.ok) throw new Error(`Token request failed: ${response.status}`)
  const { token } = await response.json()
  return token
}

// The theme the page shows, for the embed: the toggle's choice, else the system's.
function pageDarkMode() {
  const theme = document.documentElement.dataset.theme
  return theme ? theme === "dark" : "auto"
}

// Mounts the dashboard, and connects it to the host controls, the dashboard tabs, the theme toggle and
// the inspector.
export default class extends Controller {
  static targets = ["host", "card", "skeleton", "loading", "error", "timeranges", "customRange", "tab", "productTab"]
  static values = {
    dashboardsUrl: String,
    links: Object, // { portal: { dashboardId, sharingToken }, deliveries: …, product: … }
    locale: String,
    currency: String,
    title: String,
  }
  static outlets = ["inspector"]

  connect() {
    // The embed follows the page's theme toggle.
    this.themeObserver = new MutationObserver(() => {
      const dark = pageDarkMode()
      if (typeof dark === "boolean") this.embed?.setDarkMode(dark)
    })
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] })
    this.mount()
  }

  // Turbo replaces the page on every visit: aborting destroys the iframe and stops the renewals.
  disconnect() {
    this.themeObserver.disconnect()
    this.aborter.abort()
    this.embed = undefined
  }

  async mount() {
    this.aborter = new AbortController()
    const { signal } = this.aborter
    this.show("loading")
    try {
      // #region embed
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
      // "What you order" drills into Partner product, which the portal's link does not open: the page
      // opens it, with the product (and location) the drill-down was for.
      this.embed.on("drillDown", ({ dashboardId, filters }) => {
        if (dashboardId !== this.linksValue.product.dashboardId) return
        const values = filters.filter(({ value }) => value != null).map(({ variableName, value }) => [variableName, value])
        this.go("product", Object.fromEntries(values))
      })
      // #endregion
      // The controls stay usable while the first token is on its way; the dashboard opened without
      // any choice made then.
      const chosen = this.changedControls()
      if (chosen) this.embed.changeParameters(chosen)
    } catch (error) {
      if (!signal.aborted) this.show("error", error)
      return
    }
    this.showView("portal")
    this.connectInspector()
  }

  connectInspector() {
    const { embed } = this
    const inspector = this.inspectorOutlet
    inspector.showToken(embed.token)
    inspector.log("token", "initial", embed.token.claims)
    embed.on("token", (state) => {
      inspector.showToken(state)
      inspector.log("token", state.reason, { renewals: state.renewals, exp: state.claims.exp })
    })
    embed.on("embedSize", () => this.show("ready"))
    embed.on("received", ({ event, params }) => inspector.log("in", event, params))
    // `updateSharingSecret` and `navigate` carry a token: the log shows only its start.
    embed.on("sent", ({ action, params }) =>
      inspector.log(
        "out",
        action,
        params?.sharingSecret ? { ...params, sharingSecret: `${params.sharingSecret.slice(0, 16)}…` } : params,
      ),
    )
    embed.on("error", ({ error, retryIn }) =>
      inspector.log("token", "error", `${error}${retryIn === undefined ? "" : `; retrying in ${retryIn / 1000}s`}`),
    )
  }

  // Opens one of the three dashboards in the same iframe, with a token the server signs for that
  // dashboard's link, and the time range and grouping the host controls show.
  async open(embed, dashboard, filters) {
    await embed.navigate({
      ...this.linksValue[dashboard], // dashboardId, sharingToken
      fetchToken: (signal) => fetchToken(dashboard, signal),
      parameters: { ...this.controls(), filters },
    })
    this.showView(dashboard, filters?.kettle_product)
  }

  // Like open(), for a click or a drill-down: a failure leaves the dashboard where it was, and says
  // so in the log.
  go(dashboard, filters) {
    if (!this.embed) return
    this.open(this.embed, dashboard, filters).catch((error) => {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        this.inspectorOutlet.log("token", "error", String(error))
      }
    })
  }

  select({ params: { dashboard } }) {
    if (dashboard !== this.view) this.go(dashboard)
  }

  // Marks the tab of the dashboard shown; a product gets a tab of its own, with its SKU.
  showView(dashboard, sku) {
    this.view = dashboard
    for (const tab of this.tabTargets) tab.setAttribute("aria-selected", tab.dataset.portalDashboardParam === dashboard)
    this.productTab?.remove()
    this.productTab = undefined
    if (dashboard === "product") {
      this.productTab = this.productTabTarget.content.firstElementChild.cloneNode(true)
      this.productTab.querySelector("code").textContent = String(sku)
      this.productTabTarget.parentElement.append(this.productTab)
    }
  }

  changeTimerange({ target }) {
    this.customTimerange = undefined
    this.embed?.changeParameters({ timerange: target.value })
  }

  changeAggregation({ target }) {
    this.embed?.changeParameters({ aggregation: target.value })
  }

  renew() {
    this.embed?.renew().catch(() => {})
  }

  retry() {
    this.aborter.abort()
    this.mount()
  }

  // Someone used Cluvio's own filter bar: the host controls follow. A time range that is not one of
  // the presets shows as Custom.
  showParameters({ timerange, aggregation }) {
    if (timerange) {
      const custom = !TIMERANGES.includes(timerange)
      this.customTimerange = custom ? timerange : undefined
      this.customRangeLabel ??= this.customRangeTarget.content.firstElementChild.cloneNode(true)
      if (custom) this.timerangesTarget.append(this.customRangeLabel)
      else this.customRangeLabel.remove()
      this.check(custom ? "custom" : timerange, "timerange")
    }
    if (aggregation) this.check(aggregation, "aggregation")
  }

  // What the controls show that differs from what mount() opens the dashboard with.
  changedControls() {
    const timerange = this.element.querySelector('input[name="timerange"]:checked')?.value
    const aggregation = this.element.querySelector('input[name="aggregation"]:checked')?.value
    const changed = {}
    if (TIMERANGES.includes(timerange) && timerange !== "previous_12_weeks") changed.timerange = timerange
    if (aggregation && aggregation !== "week") changed.aggregation = aggregation
    return Object.keys(changed).length ? changed : undefined
  }

  // The time range and grouping the host controls show, a custom range included.
  controls() {
    return {
      timerange: this.customTimerange ?? this.element.querySelector('input[name="timerange"]:checked')?.value,
      aggregation: this.element.querySelector('input[name="aggregation"]:checked')?.value,
    }
  }

  check(value, name) {
    const input = this.element.querySelector(`input[name="${name}"][value="${value}"]`)
    if (input) input.checked = true
  }

  show(state, failure) {
    this.cardTarget.dataset.state = state
    this.cardTarget.setAttribute("aria-busy", state === "loading")
    this.skeletonTarget.setAttribute("aria-hidden", state !== "loading")
    this.loadingTarget.hidden = state !== "loading"
    for (const tab of this.tabTargets) tab.disabled = state !== "ready"
    this.failure?.remove()
    if (state === "error") {
      this.failure = this.errorTarget.content.firstElementChild.cloneNode(true)
      this.failure.querySelector("code").textContent = String(failure)
      this.cardTarget.append(this.failure)
    }
  }
}
