import textwrap
from dataclasses import dataclass

from django.conf import settings


@dataclass(frozen=True, slots=True)
class SourceExcerpt:
    file: str  # relative to the project's root
    first_line: int
    code: str

    @property
    def lines(self) -> list[str]:
        return self.code.split("\n")


def read_region(file: str, start: str, end: str) -> SourceExcerpt:
    """
    Reads the lines between the `start` and `end` marker lines of one of the app's own files, so
    what the inspector shows is the code that runs.
    """
    lines = (settings.BASE_DIR / file).read_text(encoding="utf-8").splitlines()
    stripped = [line.strip() for line in lines]
    try:
        first = stripped.index(start) + 1
        last = stripped.index(end, first)
    except ValueError as error:
        raise LookupError(f"No region {start!r} in {file}") from error
    return SourceExcerpt(file, first + 1, textwrap.dedent("\n".join(lines[first:last])).rstrip())
