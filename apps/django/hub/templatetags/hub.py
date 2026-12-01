import json
from pathlib import Path
from typing import Any

from django import template
from django.conf import settings
from django.urls import reverse
from django.utils.html import format_html, format_html_join
from django.utils.safestring import SafeString

register = template.Library()

STACK = "django"
STACKS = json.loads((Path(__file__).parent.parent / "stacks.json").read_text(encoding="utf-8"))

# Line icons on a 24 px grid, drawn with currentColor.
ICONS = {
    "arrowRight": "M5 12h14M13 6l6 6-6 6",
    "chevronDown": "m6 9 6 6 6-6",
    "info": "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 16v-4M12 8h.01",
    "alert": "M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0ZM12 9v4M12 17h.01",
    "globe": "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z",
    "github": "M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4M9 18c-4.51 2-5-2-7-2",
    "moon": "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z",
    "logOut": "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
    "refresh": "M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5",
    "receipt": "M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-1 .7L16 2l-3 2-3-2-3 2-3-2ZM8 8h8M8 12h8M8 16h5",
    "calendar": "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z",
}


@register.simple_tag
def icon(name: str, **attributes: Any) -> SafeString:
    """`{% icon "info" class="partner-go" %}`: an inline SVG line icon."""
    return format_html(
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" '
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"{}><path d="{}"/></svg>',
        format_html_join("", ' {}="{}"', attributes.items()),
        ICONS[name],
    )


@register.filter
def language_name(code: str) -> str:
    """A language's name in that language, as settings.LANGUAGES spells it."""
    return dict(settings.LANGUAGES)[code]


@register.simple_tag(takes_context=True)
def language_links(context: template.Context) -> list[dict[str, str]]:
    """The page the request is on, in every language: the same view with another `<locale>`."""
    match = context["request"].resolver_match
    return [
        {
            "code": code,
            "name": name,
            "url": reverse(match.view_name, kwargs={**match.kwargs, "locale": code}),
        }
        for code, name in settings.LANGUAGES
    ]


@register.simple_tag
def source_url() -> str:
    """This app's directory in the repository."""
    return f"{STACKS['repository']}/tree/main/apps/{STACK}"


@register.inclusion_tag("hub/includes/footer.html")
def footer() -> dict[str, Any]:
    stacks = STACKS["stacks"]
    return {
        "framework": next(stack["name"] for stack in stacks if stack["id"] == STACK),
        "source": source_url(),
        "others": [stack for stack in stacks if stack["id"] != STACK],
    }
