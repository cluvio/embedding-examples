/**
 * Colours the inspector's code excerpts, a few dozen lines of this app's own TypeScript, by
 * pattern: comments, strings, numbers, keywords, literals and the names of called functions.
 * Anything else stays plain text.
 */
export type TokenKind = 'comment' | 'string' | 'number' | 'keyword' | 'literal' | 'function';

export interface Token {
  text: string;
  kind?: TokenKind;
}

const KEYWORDS = new Set(
  'as async await break case catch class const continue default delete do else export extends finally for from function if import in instanceof interface let new of return satisfies switch throw try type typeof var void while yield'.split(
    ' ',
  ),
);
const LITERALS = new Set(['true', 'false', 'null', 'undefined', 'this']);

// comment | string | number | word, and whether a call follows it
const TOKEN =
  /(\/\/.*|\/\*[\s\S]*?\*\/)|('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)|\b(\d+(?:\.\d+)?)\b|([A-Za-z_$][\w$]*)(?=(\s*\()?)/g;

/** The code's lines, each a list of tokens. */
export function highlight(code: string): Token[][] {
  const tokens: Token[] = [];
  let last = 0;
  for (const match of code.matchAll(TOKEN)) {
    const [whole, comment, string, number, word, call] = match;
    const kind: TokenKind | undefined = comment
      ? 'comment'
      : string
        ? 'string'
        : number
          ? 'number'
          : KEYWORDS.has(word!)
            ? 'keyword'
            : LITERALS.has(word!)
              ? 'literal'
              : call !== undefined
                ? 'function'
                : undefined;
    tokens.push({ text: code.slice(last, match.index) }, { text: whole, kind });
    last = match.index + whole.length;
  }
  tokens.push({ text: code.slice(last) });

  // A comment or a template string can span lines; each line gets its own piece of it.
  const lines: Token[][] = [[]];
  for (const token of tokens) {
    token.text.split('\n').forEach((text, index) => {
      if (index) lines.push([]);
      if (text) lines.at(-1)!.push(token.kind ? { text, kind: token.kind } : { text });
    });
  }
  return lines;
}
