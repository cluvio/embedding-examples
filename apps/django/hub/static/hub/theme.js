/**
 * The theme toggle sets <html data-theme> and keeps the choice in localStorage; the inline script
 * in base.html applies it before the first paint. The embed follows data-theme (see portal.js).
 */
const ICONS = {
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4',
  moon: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z',
};

const button = document.querySelector('[data-theme-toggle]');
const system = window.matchMedia('(prefers-color-scheme: dark)');

/** Whether the page is dark: the toggle's choice if there is one, else the system's. */
function isDark() {
  const chosen = document.documentElement.dataset.theme;
  return chosen ? chosen === 'dark' : system.matches;
}

function render() {
  const dark = isDark();
  button.setAttribute('aria-pressed', String(dark));
  button.querySelector('path').setAttribute('d', dark ? ICONS.sun : ICONS.moon);
}

button.addEventListener('click', () => {
  const theme = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('theme', theme);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  render();
});
system.addEventListener('change', render);
render();
