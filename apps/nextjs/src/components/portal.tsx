'use client';

import { CluvioEmbed, type Aggregation, type FilterValue, type TokenState } from '@cluvio/embed';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DashboardName, EmbedConfig } from '@/lib/cluvio';
import { createTranslator, type Messages } from '@/lib/i18n';
import type { Partner } from '@/lib/partners';
import type { SourceExcerpt } from '@/lib/source';
import { Icon } from './icons';
import { Inspector, type LogEntry } from './inspector';

const TIMERANGES = ['previous_4_weeks', 'previous_12_weeks', 'previous_6_months', 'previous_12_months'] as const;
const AGGREGATIONS = ['day', 'week', 'month'] as const;
type Timerange = (typeof TIMERANGES)[number];

const MAX_EVENTS = 50;

/** What the iframe shows: one of the tabs, or the product a drill-down opened. */
type View = { dashboard: 'portal' | 'deliveries' } | { dashboard: 'product'; sku: string };

/** Asks this app's server for a token signed for one dashboard, for the partner in the session. */
async function fetchToken(dashboard: DashboardName, signal: AbortSignal): Promise<string> {
  const response = await fetch('/api/embed-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dashboard }),
    signal,
  });
  if (!response.ok) throw new Error(`Token request failed: ${response.status}`);
  const { token } = (await response.json()) as { token: string };
  return token;
}

/** The theme the page shows, for the embed: the toggle's choice, else the system's. */
function pageDarkMode(): boolean | 'auto' {
  const theme = document.documentElement.dataset.theme;
  return theme ? theme === 'dark' : 'auto';
}

export function Portal({
  config,
  partner,
  localeTag,
  messages,
  sources,
  heading,
}: {
  config: EmbedConfig;
  partner: Partner;
  localeTag: string;
  messages: Messages;
  sources: { server: SourceExcerpt; browser: SourceExcerpt };
  heading: ReactNode;
}) {
  const t = useMemo(() => createTranslator(messages), [messages]);
  const container = useRef<HTMLDivElement>(null);
  const embedRef = useRef<CluvioEmbed | null>(null);
  const logged = useRef(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [failure, setFailure] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [token, setToken] = useState<TokenState>();
  const [events, setEvents] = useState<LogEntry[]>([]);
  const [timerange, setTimerange] = useState<string>('previous_12_weeks');
  const [aggregation, setAggregation] = useState<Aggregation>('week');
  const [view, setView] = useState<View>({ dashboard: 'portal' });
  // What the controls show, for the mounting effect below, which would see only the first values.
  const controls = useRef({ timerange, aggregation });
  useEffect(() => {
    controls.current = { timerange, aggregation };
  }, [timerange, aggregation]);

  function log(entry: Omit<LogEntry, 'id' | 'at'>) {
    const id = ++logged.current;
    setEvents((previous) => [{ ...entry, id, at: new Date() }, ...previous].slice(0, MAX_EVENTS));
  }

  /**
   * Opens one of the three dashboards in the same iframe, with a token the server signs for that
   * dashboard's link, and the time range and grouping the host controls show.
   */
  async function open(embed: CluvioEmbed, dashboard: DashboardName, filters?: Record<string, FilterValue>) {
    await embed.navigate({
      ...config.links[dashboard], // dashboardId, sharingToken
      fetchToken: (signal) => fetchToken(dashboard, signal),
      parameters: { ...controls.current, filters },
    });
    setView(dashboard === 'product' ? { dashboard, sku: String(filters?.kettle_product) } : { dashboard });
  }

  /** Like `open`, for a click: a failure leaves the dashboard where it was, and says so in the log. */
  function show(dashboard: DashboardName, filters?: Record<string, FilterValue>) {
    const embed = embedRef.current;
    if (!embed) return;
    open(embed, dashboard, filters).catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        log({ direction: 'token', name: 'error', detail: String(error) });
      }
    });
  }

  // For the listener the mounting effect adds, which should not mount the embed again when it changes.
  const onDrillDown = useEffectEvent(show);

  useEffect(() => {
    const controller = new AbortController();

    async function start(signal: AbortSignal) {
      // #region embed
      const embed = await CluvioEmbed.mount({
        container: container.current!,
        dashboardsUrl: config.dashboardsUrl,
        ...config.links.portal, // dashboardId, sharingToken
        fetchToken: (signal) => fetchToken('portal', signal), // POST /api/embed-token
        locale: localeTag,
        currency: partner.currency,
        darkMode: pageDarkMode(),
        parameters: { timerange: 'previous_12_weeks', aggregation: 'week' },
        drillEvents: true, // a drill-down to a dashboard the link doesn't open: tell the page
        title: t('embed.title'),
        signal,
      });
      embed.on('parametersChanged', ({ parameters }) => {
        if (parameters.timerange) setTimerange(parameters.timerange);
        if (parameters.aggregation) setAggregation(parameters.aggregation);
      });
      // "What you order" drills into Partner product, which the portal's link does not open: the
      // page opens it, with the product (and location) the drill-down was for.
      embed.on('drillDown', ({ dashboardId, filters }) => {
        if (dashboardId !== config.links.product.dashboardId) return;
        onDrillDown('product', Object.fromEntries(filters.flatMap(({ variableName, value }) => (value == null ? [] : [[variableName, value]]))));
      });
      // #endregion
      return embed;
    }

    start(controller.signal).then(
      (embed) => {
        embedRef.current = embed;
        setView({ dashboard: 'portal' });
        // The controls stay usable while the first token is on its way; the dashboard opened
        // without any choice made then.
        const { timerange: range, aggregation: by } = controls.current;
        const chosen = {
          ...(range !== 'previous_12_weeks' && TIMERANGES.includes(range as Timerange) && { timerange: range }),
          ...(by !== 'week' && { aggregation: by }),
        };
        if (Object.keys(chosen).length) embed.changeParameters(chosen);
        setToken(embed.token);
        log({ direction: 'token', name: 'initial', detail: embed.token?.claims });
        embed.on('token', (state) => {
          setToken(state);
          log({ direction: 'token', name: state.reason, detail: { renewals: state.renewals, exp: state.claims.exp } });
        });
        embed.on('embedSize', () => setStatus('ready'));
        embed.on('received', ({ event, params }) => log({ direction: 'in', name: event, detail: params }));
        embed.on('sent', ({ action, params }) =>
          log({
            direction: 'out',
            name: action,
            detail:
              params && 'sharingSecret' in params && params.sharingSecret
                ? { ...params, sharingSecret: `${params.sharingSecret.slice(0, 16)}…` }
                : params,
          }),
        );
        embed.on('error', ({ error, retryIn }) =>
          log({ direction: 'token', name: 'error', detail: `${String(error)}${retryIn === undefined ? '' : `; retrying in ${retryIn / 1000}s`}` }),
        );
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setFailure(String(error));
        setStatus('error');
      },
    );

    return () => {
      controller.abort();
      embedRef.current = null;
    };
  }, [config, partner.currency, localeTag, t, attempt]);

  // The embed follows the page's theme toggle.
  useEffect(() => {
    const observer = new MutationObserver(() => {
      const dark = pageDarkMode();
      if (typeof dark === 'boolean') embedRef.current?.setDarkMode(dark);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  function changeTimerange(value: Timerange) {
    setTimerange(value);
    embedRef.current?.changeParameters({ timerange: value });
  }

  function changeAggregation(value: Aggregation) {
    setAggregation(value);
    embedRef.current?.changeParameters({ aggregation: value });
  }

  const isCustomRange = !TIMERANGES.includes(timerange as Timerange);

  return (
    <>
      <div className="portal-head">
        {heading}
        <div className="controls">
          <fieldset className="control">
            <legend>{t('controls.timerange')}</legend>
            <div className="segmented">
              {TIMERANGES.map((value) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="timerange"
                    value={value}
                    checked={timerange === value}
                    onChange={() => changeTimerange(value)}
                  />
                  <span>{t(`controls.range.${value}`)}</span>
                </label>
              ))}
              {isCustomRange && (
                <label className="segmented-custom">
                  <input type="radio" name="timerange" value="custom" checked readOnly />
                  <span>{t('controls.range.custom')}</span>
                </label>
              )}
            </div>
          </fieldset>
          <fieldset className="control">
            <legend>{t('controls.aggregation')}</legend>
            <div className="segmented">
              {AGGREGATIONS.map((value) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="aggregation"
                    value={value}
                    checked={aggregation === value}
                    onChange={() => changeAggregation(value)}
                  />
                  <span>{t(`controls.by.${value}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>

      {partner.invoicedCentrally && (
        <p className="notice" role="note">
          <Icon name="receipt" />
          <span>{t('notice.invoicedCentrally', { name: partner.name })}</span>
        </p>
      )}

      {partner.chain && (
        <p className="notice" role="note">
          <Icon name="info" />
          <span>{t('notice.headOffice', { name: partner.name, chain: partner.chain })}</span>
        </p>
      )}

      <div className="workspace">
        <div className="embed-column">
          <div className="dashboard-tabs" role="tablist" aria-label={t('dashboards.label')}>
            {(['portal', 'deliveries'] as const).map((dashboard) => (
              <button
                key={dashboard}
                type="button"
                role="tab"
                aria-selected={view.dashboard === dashboard}
                aria-controls="dashboard"
                disabled={status !== 'ready'}
                onClick={() => view.dashboard !== dashboard && show(dashboard)}
              >
                {t(dashboard === 'portal' ? 'dashboards.overview' : 'dashboards.deliveries')}
              </button>
            ))}
            {view.dashboard === 'product' && (
              <button type="button" role="tab" aria-selected="true" aria-controls="dashboard">
                {t('dashboards.product')}
                <code>{view.sku}</code>
              </button>
            )}
          </div>
          <section id="dashboard" role="tabpanel" className="card embed-card" data-state={status} aria-label={t('embed.title')} aria-busy={status === 'loading'}>
            <div className="embed-host" ref={container} />
            <div className="embed-skeleton" aria-hidden={status !== 'loading'}>
              <span />
              <span />
              <span />
              <span />
              <span />
              {status === 'loading' && <p>{t('embed.loading')}</p>}
            </div>
            {status === 'error' && (
              <div className="embed-error" role="alert">
                <Icon name="alert" />
                <p>{t('embed.error')}</p>
                {failure && <code>{failure}</code>}
                <button type="button" className="button" onClick={() => {
                    setStatus('loading');
                    setAttempt((n) => n + 1);
                  }}>
                  <Icon name="refresh" />
                  {t('embed.retry')}
                </button>
              </div>
            )}
          </section>
        </div>

        <Inspector
          t={t}
          localeTag={localeTag}
          token={token}
          events={events}
          sources={sources}
          onRenew={() => void embedRef.current?.renew().catch(() => {})}
          onClearEvents={() => setEvents([])}
        />
      </div>
    </>
  );
}
