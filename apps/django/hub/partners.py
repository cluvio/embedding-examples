import json
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Literal

from django.utils.functional import Promise
from django.utils.translation import gettext_lazy

KIND_LABELS = {
    "cafe": gettext_lazy("Café"),
    "office": gettext_lazy("Office"),
    "grocer": gettext_lazy("Grocer"),
    "chain": gettext_lazy("Head office"),
}


@dataclass(frozen=True, slots=True)
class Partner:
    """
    A wholesale partner. `id` is the dashboard's `kettle_partner` filter value; a head office has an
    id of this app's own, and its token fixes `kettle_chain` instead.
    """

    id: int
    name: str
    kind: Literal["cafe", "office", "grocer", "chain"]
    city: str
    country: str  # ISO 3166-1 alpha-2
    locale: str  # the language the partner signs in with
    currency: str  # ISO 4217
    since: date
    invoiced_centrally: bool  # invoices go to a head office, so the token hides them
    chain: str | None = None  # a head office's chain, the `kettle_chain` filter value

    @property
    def kind_label(self) -> Promise:
        return KIND_LABELS[self.kind]

    @property
    def initials(self) -> str:
        words = [word for word in self.name.split() if word[0].isalpha()]
        return "".join(word[0] for word in words[:2])

    @property
    def flag(self) -> str:
        """The country's flag emoji, from its two regional indicator symbols."""
        return "".join(chr(0x1F1A5 + ord(char)) for char in self.country.upper())


def _load() -> tuple[Partner, ...]:
    records = json.loads((Path(__file__).parent / "partners.json").read_text(encoding="utf-8"))
    return tuple(
        Partner(
            id=record["id"],
            name=record["name"],
            kind=record["kind"],
            city=record["city"],
            country=record["country"],
            locale=record["locale"],
            currency=record["currency"],
            since=date.fromisoformat(record["since"]),
            invoiced_centrally=record["invoicedCentrally"],
            chain=record.get("chain"),
        )
        for record in records
    )


PARTNERS = _load()


def find_partner(partner_id: object) -> Partner | None:
    """The partner with this id, from a form field (a string) or the session (a number)."""
    return next((partner for partner in PARTNERS if str(partner.id) == str(partner_id)), None)
