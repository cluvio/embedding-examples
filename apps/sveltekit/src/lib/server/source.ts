import { highlight, type Token } from './highlight.ts';

/*
 * The inspector's Code tab shows the app's own source. Vite inlines these files as strings when it
 * builds the server (`?raw`), so the excerpt is always the code that runs, also on a host that
 * does not deploy the source files.
 */
const FILES = import.meta.glob<string>(
  ['/src/routes/api/embed-token/+server.ts', '/src/lib/components/Portal.svelte'],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

export interface SourceExcerpt {
  /** Relative to the app's root. */
  file: string;
  /** The excerpt's first line number in the file. */
  firstLine: number;
  /** The excerpt's lines, coloured. */
  lines: Token[][];
}

/** The lines between `// #region <name>` and `// #endregion` in one of the files above. */
function region(file: string, name: string): SourceExcerpt {
  const lines = FILES[`/${file}`]?.split('\n') ?? [];
  const start = lines.findIndex((line) => line.trim() === `// #region ${name}`);
  const end = lines.findIndex((line, index) => index > start && line.trim() === '// #endregion');
  if (start === -1 || end === -1) throw new Error(`No region "${name}" in ${file}`);

  const excerpt = lines.slice(start + 1, end);
  const indent = Math.min(...excerpt.filter((line) => line.trim()).map((line) => line.search(/\S/)));
  return { file, firstLine: start + 2, lines: highlight(excerpt.map((line) => line.slice(indent)).join('\n')) };
}

export const SOURCES = {
  server: region('src/routes/api/embed-token/+server.ts', 'sign'),
  browser: region('src/lib/components/Portal.svelte', 'embed'),
};
