/**
 * The portal: mounts the dashboard with @cluvio/embed, connects the host controls to it, and shows
 * the token and the events in the inspector. The page's configuration comes from portal.html.
 */
import { CluvioEmbed } from '@cluvio/embed';

const TIMERANGES = ['previous_4_weeks', 'previous_12_weeks', 'previous_6_months', 'previous_12_months'];
const MAX_EVENTS = 50;
/** Claims worth pointing at: what makes this token this partner's. */
const MARKED_CLAIMS = new Set(['fixed_parameters', 'hidden_reports']);

const config = JSON.parse(document.getElementById('portal-config').textContent);
const card = document.querySelector('.embed-card');
const container = card.querySelector('.embed-host');
const skeleton = card.querySelector('.embed-skeleton');
const loading = skeleton.querySelector('p');
const tokenPanel = document.getElementById('inspector-token');
const eventsPanel = document.getElementById('inspector-events');
const eventsEmpty = eventsPanel.querySelector('.empty');
const eventsList = Object.assign(document.createElement('ol'), { className: 'events' });
eventsList.setAttribute('aria-live', 'polite');
const clearButton = eventsPanel.querySelector('.events-head button');
const eventCount = document.querySelector('#inspector-events-tab .tab-count');
const dashboardTabs = document.querySelector('.dashboard-tabs');
/** The tabs always there, by dashboard; the product's is added after a drill-down. */
const tabs = Object.fromEntries(
  ['portal', 'deliveries'].map((dashboard, index) => [dashboard, dashboardTabs.querySelectorAll('[role="tab"]')[index]]),
);

/** @type {CluvioEmbed | undefined} */
let embed;
/** @type {AbortController | undefined} */
let mounting;
let events = [];
/** What the iframe shows: `{ dashboard: 'portal' | 'deliveries' }`, or `{ dashboard: 'product', sku }`. */
let view = { dashboard: 'portal' };
/** The time range and grouping the host controls show, for `open`. */
const controls = { timerange: 'previous_12_weeks', aggregation: 'week' };

/** Asks this app's server for a token signed for one dashboard, for the partner in the session. */
async function fetchToken(dashboard, signal) {
  const csrfToken = document.querySelector('meta[name="csrf-token"]').content;
  const response = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ dashboard }),
    signal,
  });
  if (!response.ok) throw new Error(`Token request failed: ${response.status}`);
  const { token } = await response.json();
  return token;
}

/** The theme the page shows, for the embed: the toggle's choice, else the system's. */
function pageDarkMode() {
  const theme = document.documentElement.dataset.theme;
  return theme ? theme === 'dark' : 'auto';
}

async function start(signal) {
  // #region embed
  const embed = await CluvioEmbed.mount({
    container,
    dashboardsUrl: config.embed.dashboardsUrl,
    ...config.embed.links.portal, // dashboardId, sharingToken
    fetchToken: (signal) => fetchToken('portal', signal), // POST /api/embed-token
    locale: config.localeTag,
    currency: config.currency,
    darkMode: pageDarkMode(),
    parameters: { timerange: 'previous_12_weeks', aggregation: 'week' },
    drillEvents: true, // a drill-down to a dashboard the link doesn't open: tell the page
    title: config.title,
    signal,
  });
  embed.on('parametersChanged', ({ parameters }) => {
    if (parameters.timerange) showTimerange(parameters.timerange);
    if (parameters.aggregation) showAggregation(parameters.aggregation);
  });
  // "What you order" drills into Partner product, which the portal's link does not open: the page
  // opens it, with the product (and location) the drill-down was for.
  embed.on('drillDown', ({ dashboardId, filters }) => {
    if (dashboardId !== config.embed.links.product.dashboardId) return;
    show('product', Object.fromEntries(filters.flatMap(({ variableName, value }) => (value == null ? [] : [[variableName, value]]))));
  });
  // #endregion
  return embed;
}

/**
 * Opens one of the three dashboards in the same iframe, with a token the server signs for that
 * dashboard's link, and the time range and grouping the host controls show.
 */
async function open(embed, dashboard, filters) {
  await embed.navigate({
    ...config.embed.links[dashboard], // dashboardId, sharingToken
    fetchToken: (signal) => fetchToken(dashboard, signal),
    parameters: { ...controls, filters },
  });
  showView(dashboard === 'product' ? { dashboard, sku: String(filters?.kettle_product) } : { dashboard });
}

/** Like `open`, for a click: a failure leaves the dashboard where it was, and says so in the log. */
function show(dashboard, filters) {
  if (!embed) return;
  open(embed, dashboard, filters).catch((error) => {
    if (!(error instanceof DOMException && error.name === 'AbortError')) log('token', 'error', String(error));
  });
}

/** Marks the tab of what the iframe shows, adding the product's tab while a product is shown. */
function showView(next) {
  view = next;
  for (const [dashboard, tab] of Object.entries(tabs)) tab.setAttribute('aria-selected', String(view.dashboard === dashboard));
  dashboardTabs.querySelector('[role="tab"]:has(code)')?.remove();
  if (view.dashboard !== 'product') return;
  const tab = document.getElementById('product-tab').content.firstElementChild.cloneNode(true);
  tab.querySelector('code').textContent = view.sku;
  dashboardTabs.append(tab);
}

for (const [dashboard, tab] of Object.entries(tabs)) {
  tab.addEventListener('click', () => {
    if (view.dashboard !== dashboard) show(dashboard);
  });
}

function mount() {
  mounting?.abort();
  const controller = new AbortController();
  mounting = controller;
  embed = undefined;
  setStatus('loading');

  start(controller.signal).then(
    (mounted) => {
      embed = mounted;
      showView({ dashboard: 'portal' });
      // The controls stay usable while the first token is on its way; the dashboard opened without
      // any choice made then.
      const chosen = changedControls();
      if (chosen) mounted.changeParameters(chosen);
      showToken(mounted.token);
      log('token', 'initial', mounted.token?.claims);
      mounted.on('token', (state) => {
        showToken(state);
        log('token', state.reason, { renewals: state.renewals, exp: state.claims.exp });
      });
      mounted.on('embedSize', () => setStatus('ready'));
      mounted.on('received', ({ event, params }) => log('in', event, params));
      mounted.on('sent', ({ action, params }) =>
        log(
          'out',
          action,
          params?.sharingSecret ? { ...params, sharingSecret: `${params.sharingSecret.slice(0, 16)}…` } : params,
        ),
      );
      mounted.on('error', ({ error, retryIn }) =>
        log('token', 'error', `${String(error)}${retryIn === undefined ? '' : `; retrying in ${retryIn / 1000}s`}`),
      );
    },
    (error) => {
      if (!controller.signal.aborted) setStatus('error', String(error));
    },
  );
}

/** The embed card's state: `loading` (skeleton), `ready` (after the first embedSize) or `error`. */
function setStatus(status, failure) {
  card.dataset.state = status;
  card.setAttribute('aria-busy', String(status === 'loading'));
  for (const tab of Object.values(tabs)) tab.disabled = status !== 'ready';
  skeleton.setAttribute('aria-hidden', String(status !== 'loading'));
  if (status === 'loading') skeleton.append(loading);
  else loading.remove();

  card.querySelector('.embed-error')?.remove();
  if (status !== 'error') return;
  const alert = document.getElementById('embed-error').content.firstElementChild.cloneNode(true);
  const code = alert.querySelector('code');
  if (failure) code.textContent = failure;
  else code.remove();
  alert.querySelector('button').addEventListener('click', mount);
  card.append(alert);
}

// Host controls → embed, and embed → host controls.

const timerangeControl = document.querySelector('input[name="timerange"]').closest('.segmented');

function showTimerange(value) {
  controls.timerange = value;
  const preset = TIMERANGES.includes(value);
  timerangeControl.querySelector('.segmented-custom')?.remove();
  if (preset) {
    timerangeControl.querySelector(`input[value="${value}"]`).checked = true;
  } else {
    timerangeControl.append(document.getElementById('custom-timerange').content.cloneNode(true));
  }
}

/** What the controls show that differs from what `start` opens the dashboard with. */
function changedControls() {
  const timerange = document.querySelector('input[name="timerange"]:checked')?.value;
  const aggregation = document.querySelector('input[name="aggregation"]:checked')?.value;
  const changed = {};
  if (TIMERANGES.includes(timerange) && timerange !== 'previous_12_weeks') changed.timerange = timerange;
  if (aggregation && aggregation !== 'week') changed.aggregation = aggregation;
  return Object.keys(changed).length ? changed : undefined;
}

function showAggregation(value) {
  controls.aggregation = value;
  const input = document.querySelector(`input[name="aggregation"][value="${CSS.escape(value)}"]`);
  if (input) input.checked = true;
}

document.querySelector('.controls').addEventListener('change', ({ target }) => {
  if (target.name === 'timerange' && TIMERANGES.includes(target.value)) {
    timerangeControl.querySelector('.segmented-custom')?.remove();
    controls.timerange = target.value;
    embed?.changeParameters({ timerange: target.value });
  } else if (target.name === 'aggregation') {
    controls.aggregation = target.value;
    embed?.changeParameters({ aggregation: target.value });
  }
});

// The embed follows the page's theme toggle.
new MutationObserver(() => {
  const dark = pageDarkMode();
  if (typeof dark === 'boolean') embed?.setDarkMode(dark);
}).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

// Inspector: the token.

/** @type {import('@cluvio/embed').TokenState | undefined} */
let token;

function showToken(state) {
  if (!state) return;
  if (!token) {
    tokenPanel.querySelector('.empty').replaceWith(document.getElementById('token-details').content.cloneNode(true));
    tokenPanel.querySelector('.renew-button').addEventListener('click', () => void embed?.renew().catch(() => {}));
    setInterval(showCountdown, 1000);
  }
  token = state;
  const time = new Intl.DateTimeFormat(config.localeTag, { timeStyle: 'medium' });
  const ttl = state.claims.iat === undefined ? undefined : state.claims.exp - state.claims.iat;
  tokenPanel.querySelector('[data-field="expires"]').textContent = time.format(state.expiresAt);
  tokenPanel.querySelector('[data-testid="renewals"]').textContent = String(state.renewals);
  const lifetime = tokenPanel.querySelector('[data-field="lifetime"]');
  lifetime.parentElement.hidden = ttl === undefined;
  if (ttl !== undefined) {
    lifetime.textContent = ttl >= 60 ? config.messages.minutes.replace('%(n)s', String(ttl / 60)) : `${ttl} s`;
  }
  tokenPanel.querySelector('[data-testid="token-payload"]').replaceChildren(...jsonClaims(state.claims));
  showCountdown();
}

/** The ring counting down to the next renewal. */
function showCountdown() {
  const lifetime = token.renewsAt.getTime() - token.receivedAt.getTime();
  const remaining = Math.max(0, token.renewsAt.getTime() - Date.now());
  const seconds = Math.ceil(remaining / 1000);
  const ring = tokenPanel.querySelector('.ring');
  ring.style.setProperty('--progress', String(remaining / lifetime));
  ring.toggleAttribute('data-renewing', remaining === 0);
  ring.querySelector('strong').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Pretty-printed claims, coloured, with the partner-specific ones marked. */
function jsonClaims(claims) {
  const entries = Object.entries(claims);
  const line = (className, ...children) => element('span', className, ...children);
  return [
    line('j-line', '{'),
    ...entries.map(([key, value], index) =>
      line(
        MARKED_CLAIMS.has(key) ? 'j-line j-mark' : 'j-line',
        '  ',
        element('span', 'j-key', `"${key}"`),
        ': ',
        ...jsonValue(JSON.stringify(value, null, 2).replace(/\n/g, '\n  ')),
        index < entries.length - 1 ? ',' : '',
      ),
    ),
    line('j-line', '}'),
  ];
}

const JSON_TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b/g;

function jsonValue(text) {
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(JSON_TOKEN)) {
    const [whole, string, colon, number] = match;
    const className = string ? (colon ? 'j-key' : 'j-string') : number ? 'j-number' : 'j-literal';
    parts.push(text.slice(last, match.index), element('span', className, string ?? whole), colon ?? '');
    last = match.index + whole.length;
  }
  parts.push(text.slice(last));
  return parts;
}

function element(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

// Inspector: the events log, newest first.

function log(direction, name, detail) {
  events = [{ at: new Date(), direction, name, detail }, ...events].slice(0, MAX_EVENTS);
  showEvents();
}

function showEvents() {
  eventCount.textContent = String(events.length);
  clearButton.disabled = !events.length;
  eventsList.replaceChildren(
    ...events.map(({ at, direction, name, detail }) => {
      const time = element('time', '', at.toLocaleTimeString(config.localeTag));
      time.dateTime = at.toISOString();
      const label = element('span', 'direction', config.messages[direction]);
      label.dataset.direction = direction;
      const entry = element('li', 'event', time, label, element('strong', '', name));
      if (detail !== undefined) {
        entry.append(element('code', '', ...(typeof detail === 'string' ? [detail] : jsonValue(JSON.stringify(detail)))));
      }
      return entry;
    }),
  );
  (events.length ? eventsEmpty : eventsList).replaceWith(events.length ? eventsList : eventsEmpty);
}

clearButton.addEventListener('click', () => {
  events = [];
  showEvents();
});

mount();
