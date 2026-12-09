import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { highlight, type Token } from './highlight';

export interface SourceExcerpt {
  /** Relative to the app's root. */
  file: string;
  /** The excerpt's first line number in the file. */
  firstLine: number;
  /** The excerpt's lines, coloured. */
  lines: Token[][];
}

/**
 * Reads the lines between `// #region <name>` and `// #endregion` from one of the app's own
 * files, so what the inspector shows is the code that runs. The files are deployed through
 * `outputFileTracingIncludes` in next.config.ts, so the build does not trace this read.
 */
export async function readRegion(file: string, name: string): Promise<SourceExcerpt> {
  const lines = (await readFile(path.join(/* turbopackIgnore: true */ process.cwd(), file), 'utf8')).split('\n');
  const start = lines.findIndex((line) => line.trim() === `// #region ${name}`);
  const end = lines.findIndex((line, index) => index > start && line.trim() === '// #endregion');
  if (start === -1 || end === -1) throw new Error(`No region "${name}" in ${file}`);

  const region = lines.slice(start + 1, end);
  const indent = Math.min(...region.filter((line) => line.trim()).map((line) => line.search(/\S/)));
  return { file, firstLine: start + 2, lines: highlight(region.map((line) => line.slice(indent)).join('\n')) };
}
