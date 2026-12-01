/**
 * Copies what the four apps share from `shared/` (and `@cluvio/embed`, from npm) into each app, in
 * that app's own format: JSON for Next.js and SvelteKit, gettext catalogues for Django, YAML for
 * Rails. Each app then stands on its own when copied out of this repository.
 *
 *   node tools/sync.ts           write the copies
 *   node tools/sync.ts --check   fail if any copy is out of date (CI)
 *
 * Run `npm install` first: the Django and Rails apps vendor the library's module from node_modules.
 */

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOCALES = ['en', 'de', 'fr', 'nl', 'pt'] as const;
const check = process.argv.includes('--check');

type Messages = { [key: string]: string | Messages };

const shared = (file: string) => path.join(ROOT, 'shared', file);

/** Every output: where it goes, and what it holds. */
async function outputs(): Promise<Map<string, string | Buffer>> {
  const files = new Map<string, string | Buffer>();
  const css = await readFile(shared('styles/hub.css'), 'utf8');
  const favicon = await readFile(shared('brand/favicon.svg'), 'utf8');
  const partners = await readFile(shared('partners.json'), 'utf8');
  const stacks = await readFile(shared('stacks.json'), 'utf8');
  const messages = Object.fromEntries(
    await Promise.all(
      LOCALES.map(async (locale) => [locale, JSON.parse(await readFile(shared(`messages/${locale}.json`), 'utf8')) as Messages]),
    ),
  ) as Record<(typeof LOCALES)[number], Messages>;
  const embed = path.join(ROOT, 'node_modules/@cluvio/embed/dist/index.js');
  const embedModule = existsSync(embed) ? await readFile(embed, 'utf8') : undefined;

  // Next.js
  files.set('apps/nextjs/src/app/hub.css', css);
  files.set('apps/nextjs/src/app/icon.svg', favicon);
  files.set('apps/nextjs/src/data/partners.json', partners);
  files.set('apps/nextjs/src/data/stacks.json', stacks);
  for (const locale of LOCALES) files.set(`apps/nextjs/src/messages/${locale}.json`, json(messages[locale]));

  // SvelteKit
  files.set('apps/sveltekit/src/lib/styles/hub.css', css);
  files.set('apps/sveltekit/static/favicon.svg', favicon);
  files.set('apps/sveltekit/src/lib/data/partners.json', partners);
  files.set('apps/sveltekit/src/lib/data/stacks.json', stacks);
  for (const locale of LOCALES) files.set(`apps/sveltekit/src/lib/messages/${locale}.json`, json(messages[locale]));

  // Django: gettext catalogues keyed by the English text, as Django's {% translate %} expects.
  files.set('apps/django/hub/static/hub/hub.css', css);
  files.set('apps/django/hub/static/hub/favicon.svg', favicon);
  files.set('apps/django/hub/partners.json', partners);
  files.set('apps/django/hub/stacks.json', stacks);
  for (const locale of LOCALES.filter((locale) => locale !== 'en')) {
    const catalogue = gettextCatalogue(messages.en, messages[locale]);
    files.set(`apps/django/locale/${locale}/LC_MESSAGES/django.po`, po(locale, catalogue));
    files.set(`apps/django/locale/${locale}/LC_MESSAGES/django.mo`, mo(catalogue));
  }

  // Rails: YAML keyed like the JSON, with %{placeholders}.
  files.set('apps/rails/app/assets/stylesheets/hub.css', css);
  files.set('apps/rails/public/icon.svg', favicon);
  files.set('apps/rails/config/partners.json', partners);
  files.set('apps/rails/config/stacks.json', stacks);
  for (const locale of LOCALES) files.set(`apps/rails/config/locales/${locale}.yml`, yaml(locale, messages[locale]));

  // The index page
  files.set('site/hub.css', css);
  files.set('site/favicon.svg', favicon);
  files.set('site/stacks.json', stacks);

  if (embedModule) {
    files.set('apps/django/hub/static/hub/vendor/cluvio-embed.js', embedModule);
    files.set('apps/rails/vendor/javascript/cluvio-embed.js', embedModule);
  } else if (check) {
    throw new Error('node_modules/@cluvio/embed/dist/index.js is missing: run `npm install` first');
  }

  // Only apps that exist: an app is added by creating its directory.
  for (const file of files.keys()) {
    const app = file.startsWith('apps/') ? file.split('/').slice(0, 2).join('/') : file.split('/')[0]!;
    if (!existsSync(path.join(ROOT, app))) files.delete(file);
  }
  return files;
}

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function flatten(messages: Messages, prefix = ''): [string, string][] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === 'string' ? [[`${prefix}${key}`, value] as [string, string]] : flatten(value, `${prefix}${key}.`),
  );
}

/** English text → translation, with `{name}` as Python's `%(name)s`. Sorted, so output is stable. */
function gettextCatalogue(english: Messages, translated: Messages): [string, string][] {
  const target = new Map(flatten(translated));
  const pairs = new Map<string, string>();
  for (const [key, source] of flatten(english)) {
    const translation = target.get(key);
    if (translation === undefined) throw new Error(`Missing translation: ${key}`);
    const msgid = pythonFormat(source);
    const existing = pairs.get(msgid);
    if (existing !== undefined && existing !== pythonFormat(translation)) {
      throw new Error(`"${source}" is translated two ways (${key}); gettext keys by the English text`);
    }
    pairs.set(msgid, pythonFormat(translation));
  }
  return [...pairs].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function pythonFormat(message: string): string {
  return message.replace(/%/g, '%%').replace(/\{(\w+)\}/g, '%($1)s');
}

function poString(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
}

function po(locale: string, catalogue: [string, string][]): string {
  const header = [
    '# Generated by tools/sync.ts from shared/messages; edit those, not this file.',
    'msgid ""',
    'msgstr ""',
    '"Content-Type: text/plain; charset=UTF-8\\n"',
    `"Language: ${locale}\\n"`,
    '',
  ];
  const entries = catalogue.map(([id, str]) => `msgid ${poString(id)}\nmsgstr ${poString(str)}\n`);
  return `${header.join('\n')}\n${entries.join('\n')}`;
}

/** A GNU .mo file: what Django reads at runtime, so the app runs without gettext installed. */
function mo(catalogue: [string, string][]): Buffer {
  const entries: [string, string][] = [['', 'Content-Type: text/plain; charset=UTF-8\n'], ...catalogue];
  const ids = entries.map(([id]) => Buffer.from(id, 'utf8'));
  const strs = entries.map(([, str]) => Buffer.from(str, 'utf8'));
  const headerSize = 28;
  const tableSize = entries.length * 8;
  let offset = headerSize + 2 * tableSize;
  const idTable: number[] = [];
  const strTable: number[] = [];
  for (const id of ids) {
    idTable.push(id.length, offset);
    offset += id.length + 1;
  }
  for (const str of strs) {
    strTable.push(str.length, offset);
    offset += str.length + 1;
  }
  const header = Buffer.alloc(headerSize);
  header.writeUInt32LE(0x950412de, 0);
  header.writeUInt32LE(0, 4); // revision
  header.writeUInt32LE(entries.length, 8);
  header.writeUInt32LE(headerSize, 12);
  header.writeUInt32LE(headerSize + tableSize, 16);
  header.writeUInt32LE(0, 20); // no hash table
  header.writeUInt32LE(offset, 24);
  const table = (values: number[]) => {
    const buffer = Buffer.alloc(values.length * 4);
    values.forEach((value, index) => buffer.writeUInt32LE(value, index * 4));
    return buffer;
  };
  const nul = Buffer.alloc(1);
  return Buffer.concat([header, table(idTable), table(strTable), ...ids.flatMap((id) => [id, nul]), ...strs.flatMap((str) => [str, nul])]);
}

function yaml(locale: string, messages: Messages): string {
  const lines = ['# Generated by tools/sync.ts from shared/messages; edit those, not this file.', `${locale}:`];
  const walk = (node: Messages, depth: number) => {
    for (const [key, value] of Object.entries(node)) {
      const indent = '  '.repeat(depth);
      if (typeof value === 'string') {
        lines.push(`${indent}${key}: ${JSON.stringify(value.replace(/\{(\w+)\}/g, '%{$1}'))}`);
      } else {
        lines.push(`${indent}${key}:`);
        walk(value, depth + 1);
      }
    }
  };
  walk({ hub: messages }, 1);
  return `${lines.join('\n')}\n`;
}

const stale: string[] = [];
for (const [file, content] of await outputs()) {
  const target = path.join(ROOT, file);
  const current = existsSync(target) ? await readFile(target) : undefined;
  const next = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
  if (current?.equals(next)) continue;
  if (check) {
    stale.push(file);
  } else {
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, next);
    console.log(`wrote ${file}`);
  }
}

if (stale.length) {
  console.error(`Out of date (run \`npm run sync\`):\n  ${stale.join('\n  ')}`);
  process.exit(1);
}
