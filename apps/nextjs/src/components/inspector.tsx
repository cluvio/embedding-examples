'use client';

import type { TokenState } from '@cluvio/embed';
import { useEffect, useId, useState, type ReactNode } from 'react';
import type { Translate } from '@/lib/i18n';
import type { SourceExcerpt } from '@/lib/source';
import { Icon } from './icons';

export interface LogEntry {
  id: number;
  at: Date;
  direction: 'in' | 'out' | 'token';
  name: string;
  detail?: unknown;
}

type Tab = 'token' | 'code' | 'events';
const TABS: Tab[] = ['token', 'code', 'events'];

/** Claims worth pointing at: what makes this token this partner's. */
const MARKED_CLAIMS = new Set(['fixed_parameters', 'hidden_reports']);

export function Inspector({
  t,
  localeTag,
  token,
  events,
  sources,
  onRenew,
  onClearEvents,
}: {
  t: Translate;
  localeTag: string;
  token?: TokenState;
  events: LogEntry[];
  sources: { server: SourceExcerpt; browser: SourceExcerpt };
  onRenew: () => void;
  onClearEvents: () => void;
}) {
  const [tab, setTab] = useState<Tab>('token');
  const id = useId();

  function onTabKey(event: React.KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length]!;
    setTab(next);
    document.getElementById(`${id}-${next}-tab`)?.focus();
  }

  return (
    <details className="card inspector" open>
      <summary>
        <div>
          <h2>
            <span className="live-dot" aria-hidden="true" />
            {t('inspector.title')}
          </h2>
          <p>{t('inspector.lede')}</p>
        </div>
        <Icon name="chevronDown" className="chevron" />
      </summary>

      <div className="tabs" role="tablist" aria-label={t('inspector.title')} onKeyDown={onTabKey}>
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`${id}-${name}-tab`}
            aria-controls={`${id}-${name}`}
            aria-selected={tab === name}
            tabIndex={tab === name ? 0 : -1}
            onClick={() => setTab(name)}
          >
            {t(`inspector.tabs.${name}`)}
            {name === 'events' && <span className="tab-count">{events.length}</span>}
          </button>
        ))}
      </div>

      <TabPanel id={id} name="token" active={tab}>
        {token ? <TokenPanel t={t} localeTag={localeTag} token={token} onRenew={onRenew} /> : <p className="empty">…</p>}
      </TabPanel>

      <TabPanel id={id} name="code" active={tab}>
        <div>
          <h3 className="section-title">{t('code.server')}</h3>
          <p className="explain">{t('code.serverHint')}</p>
        </div>
        <CodeBlock source={sources.server} language="ts" />
        <div>
          <h3 className="section-title">{t('code.browser')}</h3>
          <p className="explain">{t('code.browserHint')}</p>
        </div>
        <CodeBlock source={sources.browser} language="tsx" />
      </TabPanel>

      <TabPanel id={id} name="events" active={tab}>
        <div className="events-head">
          <h3 className="section-title">{t('inspector.tabs.events')}</h3>
          <button type="button" className="button button-small button-ghost" onClick={onClearEvents} disabled={!events.length}>
            {t('events.clear')}
          </button>
        </div>
        {events.length ? (
          <ol className="events" aria-live="polite">
            {events.map((entry) => (
              <li key={entry.id} className="event">
                <time dateTime={entry.at.toISOString()}>{entry.at.toLocaleTimeString(localeTag)}</time>
                <span className="direction" data-direction={entry.direction}>
                  {t(`events.${entry.direction}`)}
                </span>
                <strong>{entry.name}</strong>
                {entry.detail !== undefined && (
                  <code>{typeof entry.detail === 'string' ? entry.detail : <JsonValue text={JSON.stringify(entry.detail)} />}</code>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="empty">{t('events.empty')}</p>
        )}
      </TabPanel>
    </details>
  );
}

function TabPanel({ id, name, active, children }: { id: string; name: Tab; active: Tab; children: ReactNode }) {
  return (
    <div className="tab-panel" role="tabpanel" id={`${id}-${name}`} aria-labelledby={`${id}-${name}-tab`} hidden={name !== active}>
      {children}
    </div>
  );
}

function TokenPanel({ t, localeTag, token, onRenew }: { t: Translate; localeTag: string; token: TokenState; onRenew: () => void }) {
  const now = useNow();
  const lifetime = token.renewsAt.getTime() - token.receivedAt.getTime();
  const remaining = Math.max(0, token.renewsAt.getTime() - now);
  const seconds = Math.ceil(remaining / 1000);
  const time = new Intl.DateTimeFormat(localeTag, { timeStyle: 'medium' });
  const ttl = token.claims.iat === undefined ? undefined : token.claims.exp - token.claims.iat;

  return (
    <>
      <div className="renewal">
        <div className="ring" style={{ '--progress': remaining / lifetime } as React.CSSProperties} data-renewing={remaining === 0 || undefined}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle className="ring-track" cx="50" cy="50" r="42" pathLength={100} />
            <circle className="ring-value" cx="50" cy="50" r="42" pathLength={100} />
          </svg>
          <div className="ring-text" role="timer" aria-label={t('token.renewsIn')}>
            <strong>
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
            </strong>
            <small>{t('token.renewsIn')}</small>
          </div>
        </div>
        <dl className="stats">
          <div>
            <dt>{t('token.expires')}</dt>
            <dd>{time.format(token.expiresAt)}</dd>
          </div>
          <div>
            <dt>{t('token.renewals')}</dt>
            <dd data-testid="renewals">{token.renewals}</dd>
          </div>
          {ttl !== undefined && (
            <div>
              <dt>{t('token.lifetime')}</dt>
              <dd>{ttl >= 60 ? t('token.minutes', { n: ttl / 60 }) : `${ttl} s`}</dd>
            </div>
          )}
        </dl>
        <button type="button" className="button button-small renew-button" onClick={onRenew}>
          <Icon name="refresh" />
          {t('token.renewNow')}
        </button>
      </div>

      <p className="explain">{t('token.explain')}</p>

      <div>
        <h3 className="section-title">
          {t('token.payload')} <small>HS256</small>
        </h3>
        <div className="code-block">
          <pre className="json" data-testid="token-payload">
            <JsonClaims claims={token.claims} />
          </pre>
        </div>
      </div>
    </>
  );
}

/** Re-renders every second. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Pretty-printed claims, coloured, with the partner-specific ones marked. */
function JsonClaims({ claims }: { claims: Record<string, unknown> }) {
  const entries = Object.entries(claims);
  return (
    <>
      <span className="j-line">{'{'}</span>
      {entries.map(([key, value], index) => (
        <span key={key} className={MARKED_CLAIMS.has(key) ? 'j-line j-mark' : 'j-line'}>
          {'  '}
          <span className="j-key">&quot;{key}&quot;</span>
          {': '}
          <JsonValue text={JSON.stringify(value, null, 2).replace(/\n/g, '\n  ')} />
          {index < entries.length - 1 ? ',' : ''}
        </span>
      ))}
      <span className="j-line">{'}'}</span>
    </>
  );
}

const JSON_TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b/g;

function JsonValue({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(JSON_TOKEN)) {
    parts.push(text.slice(last, match.index));
    const [whole, string, colon, number] = match;
    const className = string ? (colon ? 'j-key' : 'j-string') : number ? 'j-number' : 'j-literal';
    parts.push(
      <span key={match.index} className={className}>
        {string ?? whole}
      </span>,
      colon ?? '',
    );
    last = match.index + whole.length;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}

function CodeBlock({ source, language }: { source: SourceExcerpt; language: string }) {
  return (
    <div className="code-block">
      <div className="code-file">
        <span>
          {source.file}:{source.firstLine}
        </span>
        <span className="code-lang">{language}</span>
      </div>
      <pre className="code" style={{ '--first-line': source.firstLine - 1 } as React.CSSProperties}>
        <code>
          {source.lines.map((line, index) => (
            <span key={index} className="line">
              {line.map((token, at) =>
                token.kind ? (
                  <span key={at} className={`c-${token.kind}`}>
                    {token.text}
                  </span>
                ) : (
                  token.text
                ),
              )}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}
