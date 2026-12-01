<script lang="ts">
  import { CLUVIO_DASHBOARDS_URL } from '$app/env/public';
  import { CluvioEmbed, type Aggregation, type FilterValue, type TokenState } from '@cluvio/embed';
  import { LINKS, type DashboardName } from '#lib/dashboards.ts';
  import { getI18n } from '#lib/i18n.ts';
  import type { Partner } from '#lib/partners.ts';
  import type { SourceExcerpt } from '#lib/server/source.ts';
  import Avatar from './Avatar.svelte';
  import Icon from './Icon.svelte';
  import Inspector, { type LogEntry } from './Inspector.svelte';
  import PartnerChips from './PartnerChips.svelte';

  const TIMERANGES = ['previous_4_weeks', 'previous_12_weeks', 'previous_6_months', 'previous_12_months'] as const;
  const AGGREGATIONS = ['day', 'week', 'month'] as const;
  type Timerange = (typeof TIMERANGES)[number];

  const MAX_EVENTS = 50;

  /** The dashboards with a tab of their own; Product gets one while a drill-down shows it. */
  const TABS = ['portal', 'deliveries'] as const;

  /** What the iframe shows: one of the tabs, or the product a drill-down opened. */
  type View = { dashboard: 'portal' | 'deliveries' } | { dashboard: 'product'; sku: string };

  let { partner, sources }: { partner: Partner; sources: { server: SourceExcerpt; browser: SourceExcerpt } } = $props();

  const i18n = getI18n();
  let container = $state<HTMLDivElement>();
  let attempt = $state(0);
  let embed = $state.raw<CluvioEmbed>();
  let status = $state<'loading' | 'ready' | 'error'>('loading');
  let failure = $state<string>();
  let token = $state.raw<TokenState>();
  let events = $state.raw<LogEntry[]>([]);
  let timerange = $state<string>('previous_12_weeks');
  let aggregation = $state<Aggregation>('week');
  let view = $state.raw<View>({ dashboard: 'portal' });
  const isCustomRange = $derived(!TIMERANGES.includes(timerange as Timerange));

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

  let logged = 0;

  function log(entry: Omit<LogEntry, 'id' | 'at'>) {
    events = [{ ...entry, id: ++logged, at: new Date() }, ...events].slice(0, MAX_EVENTS);
  }

  async function mount(container: HTMLDivElement, signal: AbortSignal): Promise<CluvioEmbed> {
    // #region embed
    const embed = await CluvioEmbed.mount({
      container,
      dashboardsUrl: CLUVIO_DASHBOARDS_URL,
      ...LINKS.portal, // dashboardId, sharingToken
      fetchToken: (signal) => fetchToken('portal', signal), // POST /api/embed-token
      locale: i18n.tag,
      currency: partner.currency,
      darkMode: pageDarkMode(),
      parameters: { timerange: 'previous_12_weeks', aggregation: 'week' },
      drillEvents: true, // a drill-down to a dashboard the link doesn't open: tell the page
      title: i18n.t('embed.title'),
      signal,
    });
    embed.on('parametersChanged', ({ parameters }) => {
      if (parameters.timerange) timerange = parameters.timerange;
      if (parameters.aggregation) aggregation = parameters.aggregation;
    });
    // "What you order" drills into Partner product, which the portal's link does not open: the
    // page opens it, with the product (and location) the drill-down was for.
    embed.on('drillDown', ({ dashboardId, filters }) => {
      if (dashboardId !== LINKS.product.dashboardId) return;
      show(
        'product',
        Object.fromEntries(
          filters.flatMap(({ variableName, value }) => (value == null ? [] : [[variableName, value]])),
        ),
      );
    });
    // #endregion
    return embed;
  }

  /**
   * Opens one of the three dashboards in the same iframe, with a token the server signs for that
   * dashboard's link, and the time range and grouping the host controls show.
   */
  async function open(embed: CluvioEmbed, dashboard: DashboardName, filters?: Record<string, FilterValue>) {
    await embed.navigate({
      ...LINKS[dashboard], // dashboardId, sharingToken
      fetchToken: (signal) => fetchToken(dashboard, signal),
      parameters: { timerange, aggregation, filters },
    });
    view = dashboard === 'product' ? { dashboard, sku: String(filters?.kettle_product) } : { dashboard };
  }

  /** Like `open`, for a click: a failure leaves the dashboard where it was, and says so in the log. */
  function show(dashboard: DashboardName, filters?: Record<string, FilterValue>) {
    if (!embed) return;
    open(embed, dashboard, filters).catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        log({ direction: 'token', name: 'error', detail: String(error) });
      }
    });
  }

  // The embed lives in `container`; a retry gives it a fresh one. Aborting destroys the embed.
  $effect(() => {
    if (!container) return;
    const controller = new AbortController();
    mount(container, controller.signal).then(
      (mounted) => {
        embed = mounted;
        view = { dashboard: 'portal' };
        // The controls stay usable while the first token is on its way; the dashboard opened
        // without any choice made then.
        const chosen = {
          ...(timerange !== 'previous_12_weeks' && TIMERANGES.includes(timerange as Timerange) && { timerange }),
          ...(aggregation !== 'week' && { aggregation }),
        };
        if (Object.keys(chosen).length) mounted.changeParameters(chosen);
        token = mounted.token;
        log({ direction: 'token', name: 'initial', detail: mounted.token?.claims });
        mounted.on('token', (state) => {
          token = state;
          log({ direction: 'token', name: state.reason, detail: { renewals: state.renewals, exp: state.claims.exp } });
        });
        mounted.on('embedSize', () => (status = 'ready'));
        mounted.on('received', ({ event, params }) => log({ direction: 'in', name: event, detail: params }));
        mounted.on('sent', ({ action, params }) =>
          log({
            direction: 'out',
            name: action,
            detail:
              params && 'sharingSecret' in params && params.sharingSecret
                ? { ...params, sharingSecret: `${params.sharingSecret.slice(0, 16)}…` }
                : params,
          }),
        );
        mounted.on('error', ({ error, retryIn }) =>
          log({
            direction: 'token',
            name: 'error',
            detail: `${String(error)}${retryIn === undefined ? '' : `; retrying in ${retryIn / 1000}s`}`,
          }),
        );
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        failure = String(error);
        status = 'error';
      },
    );
    return () => {
      controller.abort();
      embed = undefined;
    };
  });

  // The embed follows the page's theme toggle.
  $effect(() => {
    const observer = new MutationObserver(() => {
      const dark = pageDarkMode();
      if (typeof dark === 'boolean') embed?.setDarkMode(dark);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  });

  function changeTimerange(value: Timerange) {
    timerange = value;
    embed?.changeParameters({ timerange: value });
  }

  function changeAggregation(value: Aggregation) {
    aggregation = value;
    embed?.changeParameters({ aggregation: value });
  }

  function retry() {
    status = 'loading';
    attempt += 1;
  }
</script>

<div class="portal-head">
  <div class="portal-title">
    <Avatar {partner} large />
    <div>
      <h1>{i18n.t('portal.greeting', { name: partner.name })}</h1>
      <p>{i18n.t('portal.lede')}</p>
      <PartnerChips {partner} />
    </div>
  </div>
  <div class="controls">
    <fieldset class="control">
      <legend>{i18n.t('controls.timerange')}</legend>
      <div class="segmented">
        {#each TIMERANGES as value (value)}
          <label>
            <input
              type="radio"
              name="timerange"
              {value}
              checked={timerange === value}
              onchange={() => changeTimerange(value)}
            />
            <span>{i18n.t(`controls.range.${value}`)}</span>
          </label>
        {/each}
        {#if isCustomRange}
          <label class="segmented-custom">
            <input type="radio" name="timerange" value="custom" checked readonly />
            <span>{i18n.t('controls.range.custom')}</span>
          </label>
        {/if}
      </div>
    </fieldset>
    <fieldset class="control">
      <legend>{i18n.t('controls.aggregation')}</legend>
      <div class="segmented">
        {#each AGGREGATIONS as value (value)}
          <label>
            <input
              type="radio"
              name="aggregation"
              {value}
              checked={aggregation === value}
              onchange={() => changeAggregation(value)}
            />
            <span>{i18n.t(`controls.by.${value}`)}</span>
          </label>
        {/each}
      </div>
    </fieldset>
  </div>
</div>

{#if partner.invoicedCentrally}
  <p class="notice" role="note">
    <Icon name="receipt" />
    <span>{i18n.t('notice.invoicedCentrally', { name: partner.name })}</span>
  </p>
{/if}

{#if partner.chain}
  <p class="notice" role="note">
    <Icon name="info" />
    <span>{i18n.t('notice.headOffice', { name: partner.name, chain: partner.chain })}</span>
  </p>
{/if}

<div class="workspace">
  <div class="embed-column">
    <div class="dashboard-tabs" role="tablist" aria-label={i18n.t('dashboards.label')}>
      {#each TABS as dashboard (dashboard)}
        <button
          type="button"
          role="tab"
          aria-selected={view.dashboard === dashboard}
          aria-controls="dashboard"
          disabled={status !== 'ready'}
          onclick={() => view.dashboard !== dashboard && show(dashboard)}
        >
          {i18n.t(dashboard === 'portal' ? 'dashboards.overview' : 'dashboards.deliveries')}
        </button>
      {/each}
      {#if view.dashboard === 'product'}
        <button type="button" role="tab" aria-selected="true" aria-controls="dashboard">
          {i18n.t('dashboards.product')}
          <code>{view.sku}</code>
        </button>
      {/if}
    </div>
    <!-- Svelte counts `tabpanel` as an interactive role; in ARIA it is a plain container for the tabs. -->
    <!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
    <section
      id="dashboard"
      role="tabpanel"
      class="card embed-card"
      data-state={status}
      aria-label={i18n.t('embed.title')}
      aria-busy={status === 'loading'}
    >
      {#key attempt}
        <div class="embed-host" bind:this={container}></div>
      {/key}
      <div class="embed-skeleton" aria-hidden={status !== 'loading'}>
        <span></span>
        <span></span>
        <span></span>
        <span></span>
        <span></span>
        {#if status === 'loading'}<p>{i18n.t('embed.loading')}</p>{/if}
      </div>
      {#if status === 'error'}
        <div class="embed-error" role="alert">
          <Icon name="alert" />
          <p>{i18n.t('embed.error')}</p>
          {#if failure}<code>{failure}</code>{/if}
          <button type="button" class="button" onclick={retry}>
            <Icon name="refresh" />
            {i18n.t('embed.retry')}
          </button>
        </div>
      {/if}
    </section>
  </div>

  <Inspector
    {token}
    {events}
    {sources}
    onRenew={() => void embed?.renew().catch(() => {})}
    onClearEvents={() => (events = [])}
  />
</div>
