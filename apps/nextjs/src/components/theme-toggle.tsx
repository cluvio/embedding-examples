'use client';

import { useServerInsertedHTML } from 'next/navigation';
import { useRef, useSyncExternalStore } from 'react';
import { Icon } from './icons';

const dark = () => window.matchMedia('(prefers-color-scheme: dark)');

/** Whether the page is dark: the toggle's choice if there is one, else the system's. */
function isDark(): boolean {
  const chosen = document.documentElement.dataset.theme;
  return chosen ? chosen === 'dark' : dark().matches;
}

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  // One MediaQueryList for both: each matchMedia() call returns a new one.
  const media = dark();
  media.addEventListener('change', onChange);
  return () => {
    observer.disconnect();
    media.removeEventListener('change', onChange);
  };
}

/** Sets `<html data-theme>`, which the embed follows too (see portal.tsx). */
export function ThemeToggle({ label }: { label: string }) {
  const on = useSyncExternalStore(subscribe, isDark, () => false);

  function toggle() {
    const theme = on ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('theme', theme);
    } catch {
      // Private mode: the choice lasts for this page only.
    }
  }

  return (
    <button type="button" className="button button-ghost button-icon" aria-pressed={on} aria-label={label} title={label} onClick={toggle}>
      <Icon name={on ? 'sun' : 'moon'} />
    </button>
  );
}

/** Applies a stored theme before the first paint, so a dark choice never flashes light. */
export function ThemeScript() {
  const inserted = useRef(false);
  useServerInsertedHTML(() => {
    if (inserted.current) return null;
    inserted.current = true;
    return (
      <script
        dangerouslySetInnerHTML={{
          __html: `try{const t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t}catch{}`,
        }}
      />
    );
  });
  return null;
}
