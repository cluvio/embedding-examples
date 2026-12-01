import { Controller } from "@hotwired/stimulus"

// Closes a <details> menu on Escape and on a click outside it.
export default class extends Controller {
  close() {
    this.element.open = false
  }

  closeOutside(event) {
    if (!this.element.contains(event.target)) this.close()
  }
}
