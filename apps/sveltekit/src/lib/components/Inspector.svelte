<script lang="ts" module>
  export interface LogEntry {
    id: number;
    at: Date;
    direction: 'in' | 'out' | 'token';
    name: string;
    detail?: unknown;
  }
</script>

<script lang="ts">
  import type { TokenState } from '@cluvio/embed';
  import type { Snippet } from 'svelte';
  import { getI18n } from '#lib/i18n.ts';
  import type { SourceExcerpt } from '#lib/server/source.ts';
  import Icon from './Icon.svelte';

  type Tab = 'token' | 'code' | 'events';
  const TABS: Tab[] = ['token', 'code', 'events'];

  /** Claims worth pointing at: what makes this token this partner's. */
  const MARKED_CLAIMS = new Set(['fixed_parameters', 'hidden_reports']);

  const JSON_TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b/g;

  let {
    token,
    events,
    sources,
    onRenew,
    onClearEvents,
  }: {
    token?: TokenState;
    events: LogEntry[];
    sources: { server: SourceExcerpt; browser: SourceExcerpt };
    onRenew: () => void;
    onClearEvents: () => void;
  } = $props();

  const i18n = getI18n();
  const id = $props.id();
  let tab = $state<Tab>('token');

  function onTabKey(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length]!;
    tab = next;
    document.getElementById(`${id}-${next}-tab`)?.focus();
  }

  /** Ticks every second, for the countdown. */
  let now = $state(Date.now());
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });

  interface JsonPart {
    text: string;
    class?: string;
  }

  interface JsonLine {
    /** A partner-specific claim. */
    marked: boolean;
    parts: JsonPart[];
  }

  /** JSON text, coloured: keys, strings, numbers and literals. */
  function jsonParts(text: string): JsonPart[] {
    const parts: JsonPart[] = [];
    let last = 0;
    for (const match of text.matchAll(JSON_TOKEN)) {
      const [whole, string, colon, number] = match;
      parts.push({ text: text.slice(last, match.index) });
      parts.push({
        text: string ?? whole,
        class: string ? (colon ? 'j-key' : 'j-string') : number ? 'j-number' : 'j-literal',
      });
      parts.push({ text: colon ?? '' });
      last = match.index + whole.length;
    }
    parts.push({ text: text.slice(last) });
    return parts;
  }

  /** The claims as pretty-printed JSON lines, coloured, with the partner-specific ones marked. */
  function jsonLines(claims: Record<string, unknown>): JsonLine[] {
    const entries = Object.entries(claims);
    const lines = entries.map(([key, value], index): JsonLine => {
      const text = JSON.stringify(value, null, 2).replace(/\n/g, '\n  ');
      const parts: JsonPart[] = [
        { text: '  ' },
        { text: `"${key}"`, class: 'j-key' },
        { text: ': ' },
        ...jsonParts(text),
        { text: index < entries.length - 1 ? ',' : '' },
      ];
      return { marked: MARKED_CLAIMS.has(key), parts };
    });
    return [{ marked: false, parts: [{ text: '{' }] }, ...lines, { marked: false, parts: [{ text: '}' }] }];
  }
</script>

{#snippet panel(name: Tab, content: Snippet)}
  <div class="tab-panel" role="tabpanel" id="{id}-{name}" aria-labelledby="{id}-{name}-tab" hidden={name !== tab}>
    {@render content()}
  </div>
{/snippet}

{#snippet codeBlock(source: SourceExcerpt, language: string)}
  <div class="code-block">
    <div class="code-file">
      <span>{source.file}:{source.firstLine}</span>
      <span class="code-lang">{language}</span>
    </div>
    <pre class="code" style:--first-line={source.firstLine - 1}><code
        >{#each source.lines as line, index (index)}<span class="line"
            >{#each line as token, at (at)}{#if token.kind}<span class="c-{token.kind}">{token.text}</span
                >{:else}{token.text}{/if}{/each}</span
          >{/each}</code
      ></pre>
  </div>
{/snippet}

<details class="card inspector" open>
  <summary>
    <div>
      <h2>
        <span class="live-dot" aria-hidden="true"></span>
        {i18n.t('inspector.title')}
      </h2>
      <p>{i18n.t('inspector.lede')}</p>
    </div>
    <Icon name="chevronDown" class="chevron" />
  </summary>

  <div class="tabs" role="tablist" aria-label={i18n.t('inspector.title')}>
    {#each TABS as name (name)}
      <button
        type="button"
        role="tab"
        id="{id}-{name}-tab"
        aria-controls="{id}-{name}"
        aria-selected={tab === name}
        tabindex={tab === name ? 0 : -1}
        onclick={() => (tab = name)}
        onkeydown={onTabKey}
      >
        {i18n.t(`inspector.tabs.${name}`)}
        {#if name === 'events'}<span class="tab-count">{events.length}</span>{/if}
      </button>
    {/each}
  </div>

  {#snippet tokenPanel()}
    {#if token}
      {@const lifetime = token.renewsAt.getTime() - token.receivedAt.getTime()}
      {@const remaining = Math.max(0, token.renewsAt.getTime() - now)}
      {@const seconds = Math.ceil(remaining / 1000)}
      {@const ttl = token.claims.iat === undefined ? undefined : token.claims.exp - token.claims.iat}
      <div class="renewal">
        <div class="ring" style:--progress={remaining / lifetime} data-renewing={remaining === 0 || undefined}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle class="ring-track" cx="50" cy="50" r="42" pathLength="100" />
            <circle class="ring-value" cx="50" cy="50" r="42" pathLength="100" />
          </svg>
          <div class="ring-text" role="timer" aria-label={i18n.t('token.renewsIn')}>
            <strong>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong>
            <small>{i18n.t('token.renewsIn')}</small>
          </div>
        </div>
        <dl class="stats">
          <div>
            <dt>{i18n.t('token.expires')}</dt>
            <dd>{token.expiresAt.toLocaleTimeString(i18n.tag, { timeStyle: 'medium' })}</dd>
          </div>
          <div>
            <dt>{i18n.t('token.renewals')}</dt>
            <dd data-testid="renewals">{token.renewals}</dd>
          </div>
          {#if ttl !== undefined}
            <div>
              <dt>{i18n.t('token.lifetime')}</dt>
              <dd>{ttl >= 60 ? i18n.t('token.minutes', { n: ttl / 60 }) : `${ttl} s`}</dd>
            </div>
          {/if}
        </dl>
        <button type="button" class="button button-small renew-button" onclick={onRenew}>
          <Icon name="refresh" />
          {i18n.t('token.renewNow')}
        </button>
      </div>

      <p class="explain">{i18n.t('token.explain')}</p>

      <div>
        <h3 class="section-title">{i18n.t('token.payload')} <small>HS256</small></h3>
        <div class="code-block">
          <pre class="json" data-testid="token-payload">{#each jsonLines(token.claims) as line, index (index)}<span
                class={['j-line', line.marked && 'j-mark']}
                >{#each line.parts as part, i (i)}{#if part.class}<span class={part.class}>{part.text}</span
                    >{:else}{part.text}{/if}{/each}</span
              >{/each}</pre>
        </div>
      </div>
    {:else}
      <p class="empty">…</p>
    {/if}
  {/snippet}
  {@render panel('token', tokenPanel)}

  {#snippet codePanel()}
    <div>
      <h3 class="section-title">{i18n.t('code.server')}</h3>
      <p class="explain">{i18n.t('code.serverHint')}</p>
    </div>
    {@render codeBlock(sources.server, 'ts')}
    <div>
      <h3 class="section-title">{i18n.t('code.browser')}</h3>
      <p class="explain">{i18n.t('code.browserHint')}</p>
    </div>
    {@render codeBlock(sources.browser, 'svelte')}
  {/snippet}
  {@render panel('code', codePanel)}

  {#snippet eventsPanel()}
    <div class="events-head">
      <h3 class="section-title">{i18n.t('inspector.tabs.events')}</h3>
      <button type="button" class="button button-small button-ghost" onclick={onClearEvents} disabled={!events.length}>
        {i18n.t('events.clear')}
      </button>
    </div>
    {#if events.length}
      <ol class="events" aria-live="polite">
        {#each events as entry (entry.id)}
          <li class="event">
            <time datetime={entry.at.toISOString()}>{entry.at.toLocaleTimeString(i18n.tag)}</time>
            <span class="direction" data-direction={entry.direction}>{i18n.t(`events.${entry.direction}`)}</span>
            <strong>{entry.name}</strong>
            {#if entry.detail !== undefined}
              <code
                >{#if typeof entry.detail === 'string'}{entry.detail}{:else}{#each jsonParts(JSON.stringify(entry.detail)) as part, at (at)}{#if part.class}<span
                        class={part.class}>{part.text}</span
                      >{:else}{part.text}{/if}{/each}{/if}</code
              >
            {/if}
          </li>
        {/each}
      </ol>
    {:else}
      <p class="empty">{i18n.t('events.empty')}</p>
    {/if}
  {/snippet}
  {@render panel('events', eventsPanel)}
</details>
