/**
 * The inspector's tab lists: a click or the arrow keys select a tab and show its panel. The
 * dashboard tabs above the embed are portal.js's: they navigate the iframe instead.
 */
for (const list of document.querySelectorAll('.inspector [role="tablist"]')) {
  const tabs = [...list.querySelectorAll('[role="tab"]')];

  const select = (tab) => {
    for (const other of tabs) {
      const selected = other === tab;
      other.setAttribute('aria-selected', String(selected));
      other.tabIndex = selected ? 0 : -1;
      document.getElementById(other.getAttribute('aria-controls')).hidden = !selected;
    }
  };

  list.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) select(tab);
  });

  list.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const current = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
    const next = tabs[(current + step + tabs.length) % tabs.length];
    select(next);
    next.focus();
  });
}
