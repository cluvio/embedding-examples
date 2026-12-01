'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './icons';

/** A disclosure menu that also closes on Escape and on a click outside it. */
export function Menu({
  trigger,
  label,
  compact = false,
  children,
}: {
  trigger: ReactNode;
  label: string;
  compact?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = (event: Event) => {
      const menu = ref.current;
      if (!menu?.open) return;
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menu.contains(event.target as Node)) {
        menu.open = false;
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, []);

  return (
    <details className="menu" ref={ref}>
      <summary className={compact ? 'menu-trigger menu-trigger-compact' : 'menu-trigger'} aria-label={label}>
        {trigger}
        <Icon name="chevronDown" className="chevron" />
      </summary>
      <div className="menu-panel">{children}</div>
    </details>
  );
}
