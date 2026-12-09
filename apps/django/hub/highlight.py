"""
Colours the inspector's code excerpts, a few dozen lines of this app's own Python and JavaScript,
by pattern: comments, strings, numbers, keywords, literals and the names of called functions.
Anything else stays plain text.
"""

import keyword
import re
from typing import NamedTuple


class Token(NamedTuple):
    text: str
    kind: str = ""  # comment, string, number, keyword, literal, function, or "" for plain text


class Language(NamedTuple):
    pattern: re.Pattern[str]
    keywords: frozenset[str]
    literals: frozenset[str]


# Each pattern: comment | string | number | word, and whether a call follows it.
LANGUAGES = {
    "py": Language(
        re.compile(
            r"""(?P<comment>\#.*)"""
            r"""|(?P<string>[rbfu]{0,2}(?:\"\"\"[\s\S]*?\"\"\"|'''[\s\S]*?'''"""
            r"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'))"""
            r"""|\b(?P<number>\d+(?:\.\d+)?)\b"""
            r"""|(?P<word>@?[A-Za-z_]\w*)(?=(?P<call>\s*\()?)"""
        ),
        frozenset(keyword.kwlist) - {"True", "False", "None"},
        frozenset({"True", "False", "None", "self"}),
    ),
    "js": Language(
        re.compile(
            r"""(?P<comment>//.*|/\*[\s\S]*?\*/)"""
            r"""|(?P<string>'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)"""
            r"""|\b(?P<number>\d+(?:\.\d+)?)\b"""
            r"""|(?P<word>[A-Za-z_$][\w$]*)(?=(?P<call>\s*\()?)"""
        ),
        frozenset(
            [
                "as",
                "async",
                "await",
                "break",
                "case",
                "catch",
                "class",
                "const",
                "continue",
                "default",
                "delete",
                "do",
                "else",
                "export",
                "extends",
                "finally",
                "for",
                "from",
                "function",
                "if",
                "import",
                "in",
                "instanceof",
                "let",
                "new",
                "of",
                "return",
                "switch",
                "throw",
                "try",
                "typeof",
                "var",
                "void",
                "while",
                "yield",
            ]
        ),
        frozenset({"true", "false", "null", "undefined", "this"}),
    ),
}


def highlight(code: str, language: str) -> list[list[Token]]:
    """The code's lines, each a list of tokens."""
    rules = LANGUAGES[language]
    tokens: list[Token] = []
    last = 0
    for match in rules.pattern.finditer(code):
        word = match["word"]
        if match["comment"]:
            kind = "comment"
        elif match["string"]:
            kind = "string"
        elif match["number"]:
            kind = "number"
        elif word in rules.keywords:
            kind = "keyword"
        elif word in rules.literals:
            kind = "literal"
        elif word.startswith("@") or match["call"] is not None:
            kind = "function"  # a decorator, or a call
        else:
            kind = ""
        tokens += [Token(code[last : match.start()]), Token(match[0], kind)]
        last = match.end()
    tokens.append(Token(code[last:]))

    # A docstring or a comment can span lines; each line gets its own piece of it.
    lines: list[list[Token]] = [[]]
    for token in tokens:
        for index, text in enumerate(token.text.split("\n")):
            if index:
                lines.append([])
            if text:
                lines[-1].append(Token(text, token.kind))
    return lines
