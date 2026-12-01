import { Controller } from "@hotwired/stimulus"

// Sets <html data-theme>, which the embed follows too (see portal_controller.js). The inline script
// in the layout applies the stored choice before the first paint.
export default class extends Controller {
  static targets = ["moon", "sun"]

  connect() {
    this.system = window.matchMedia("(prefers-color-scheme: dark)")
    this.system.addEventListener("change", this.render)
    this.render()
  }

  disconnect() {
    this.system.removeEventListener("change", this.render)
  }

  toggle() {
    const theme = this.dark ? "light" : "dark"
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem("theme", theme)
    } catch {
      // Private mode: the choice lasts for this page only.
    }
    this.render()
  }

  // The toggle's choice if there is one, else the system's.
  get dark() {
    const chosen = document.documentElement.dataset.theme
    return chosen ? chosen === "dark" : this.system.matches
  }

  // SVG elements ignore `hidden`; their `display` attribute does the same.
  render = () => {
    this.element.setAttribute("aria-pressed", this.dark)
    this.moonTarget.setAttribute("display", this.dark ? "none" : "inline")
    this.sunTarget.setAttribute("display", this.dark ? "inline" : "none")
  }
}
