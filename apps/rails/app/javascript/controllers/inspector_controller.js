import { Controller } from "@hotwired/stimulus"

const MAX_EVENTS = 50

// Claims worth pointing at: what makes this token this partner's.
const MARKED_CLAIMS = new Set(["fixed_parameters", "hidden_reports"])

const JSON_TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b/g

// "Under the hood": the token and its renewals, the code that signs and mounts it, and the messages
// that cross the iframe boundary. The portal controller feeds it.
export default class extends Controller {
  static targets = [
    "tab", "panel", "count",
    "tokenPending", "tokenDetails", "ring", "countdown", "expires", "renewals", "lifetime", "payload",
    "clear", "eventsEmpty",
  ]
  static values = { locale: String, labels: Object }

  connect() {
    // The log and its empty state take turns in the panel.
    this.events = Object.assign(document.createElement("ol"), { className: "events" })
    this.events.setAttribute("aria-live", "polite")
    this.noEvents = this.eventsEmptyTarget
  }

  disconnect() {
    clearInterval(this.timer)
  }

  // Tabs

  select({ currentTarget }) {
    this.activate(this.tabTargets.indexOf(currentTarget))
  }

  nextTab() {
    this.activate(this.selectedTab + 1, { focus: true })
  }

  previousTab() {
    this.activate(this.selectedTab - 1, { focus: true })
  }

  get selectedTab() {
    return this.tabTargets.findIndex((tab) => tab.getAttribute("aria-selected") === "true")
  }

  activate(index, { focus = false } = {}) {
    const selected = (index + this.tabTargets.length) % this.tabTargets.length
    this.tabTargets.forEach((tab, i) => {
      tab.setAttribute("aria-selected", i === selected)
      tab.tabIndex = i === selected ? 0 : -1
    })
    this.panelTargets.forEach((panel, i) => (panel.hidden = i !== selected))
    if (focus) this.tabTargets[selected].focus()
  }

  // Token

  showToken(token) {
    if (this.hasTokenPendingTarget) this.tokenPendingTarget.replaceWith(this.tokenDetailsTarget.content.cloneNode(true))
    this.token = token
    const { claims } = token
    const time = new Intl.DateTimeFormat(this.localeValue, { timeStyle: "medium" })
    this.expiresTarget.textContent = time.format(token.expiresAt)
    this.renewalsTarget.textContent = token.renewals
    this.lifetimeTarget.textContent = formatLifetime(claims.exp - claims.iat, this.labelsValue.minutes)
    this.payloadTarget.replaceChildren(...highlightClaims(claims))
    this.tick()
    clearInterval(this.timer)
    this.timer = setInterval(() => this.tick(), 1000)
  }

  // The ring counts down to the next renewal.
  tick() {
    const { receivedAt, renewsAt } = this.token
    const remaining = Math.max(0, renewsAt - Date.now())
    const seconds = Math.ceil(remaining / 1000)
    this.ringTarget.style.setProperty("--progress", remaining / (renewsAt - receivedAt))
    this.ringTarget.toggleAttribute("data-renewing", remaining === 0)
    this.countdownTarget.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
  }

  // Events

  log(direction, name, detail) {
    const at = new Date()
    const time = Object.assign(document.createElement("time"), {
      dateTime: at.toISOString(),
      textContent: at.toLocaleTimeString(this.localeValue),
    })
    const label = Object.assign(document.createElement("span"), { className: "direction", textContent: this.labelsValue[direction] })
    label.dataset.direction = direction
    const entry = Object.assign(document.createElement("li"), { className: "event" })
    entry.append(time, label, Object.assign(document.createElement("strong"), { textContent: name }))
    if (detail !== undefined) {
      const code = document.createElement("code")
      const span = (className, text) => Object.assign(document.createElement("span"), { className, textContent: text })
      code.append(...(typeof detail === "string" ? [detail] : highlightJson(JSON.stringify(detail), span)))
      entry.append(code)
    }
    this.events.prepend(entry)
    while (this.events.children.length > MAX_EVENTS) this.events.lastElementChild.remove()
    this.showEvents()
  }

  clear() {
    this.events.replaceChildren()
    this.showEvents()
  }

  showEvents() {
    const count = this.events.children.length
    this.countTarget.textContent = count
    this.clearTarget.disabled = count === 0
    if (count && !this.events.isConnected) this.noEvents.replaceWith(this.events)
    else if (!count && this.events.isConnected) this.events.replaceWith(this.noEvents)
  }
}

function formatLifetime(seconds, minutes) {
  return seconds >= 60 ? minutes.replace("%{n}", seconds / 60) : `${seconds} s`
}

// Pretty-printed claims, coloured, with the partner-specific ones marked.
function highlightClaims(claims) {
  const entries = Object.entries(claims)
  const line = (className, ...children) => {
    const span = Object.assign(document.createElement("span"), { className })
    span.append(...children)
    return span
  }
  return [
    line("j-line", "{"),
    ...entries.map(([key, value], index) =>
      line(
        MARKED_CLAIMS.has(key) ? "j-line j-mark" : "j-line",
        "  ",
        line("j-key", `"${key}"`),
        ": ",
        ...highlightJson(JSON.stringify(value, null, 2).replace(/\n/g, "\n  "), line),
        index < entries.length - 1 ? "," : "",
      ),
    ),
    line("j-line", "}"),
  ]
}

function highlightJson(text, span) {
  const parts = []
  let last = 0
  for (const match of text.matchAll(JSON_TOKEN)) {
    const [whole, string, colon, number] = match
    const className = string ? (colon ? "j-key" : "j-string") : number ? "j-number" : "j-literal"
    parts.push(text.slice(last, match.index), span(className, string ?? whole), colon ?? "")
    last = match.index + whole.length
  }
  parts.push(text.slice(last))
  return parts
}
