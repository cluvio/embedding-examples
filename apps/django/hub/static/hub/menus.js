/**
 * Menus are <details class="menu">, so they open and close without JavaScript. This closes an open
 * one on Escape and on a click outside it.
 */
function close(event) {
  for (const menu of document.querySelectorAll('details.menu[open]')) {
    if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menu.contains(event.target)) {
      menu.open = false;
    }
  }
}

document.addEventListener('pointerdown', close);
document.addEventListener('keydown', close);
