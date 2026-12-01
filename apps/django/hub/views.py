import json
from datetime import UTC, datetime, timedelta

import jwt
from django.conf import settings
from django.http import (
    HttpRequest,
    HttpResponse,
    HttpResponseBadRequest,
    HttpResponseRedirect,
    JsonResponse,
)
from django.shortcuts import redirect, render
from django.urls import reverse
from django.utils.translation import get_language_from_request, gettext_lazy
from django.utils.translation import gettext as _
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_POST
from django.views.decorators.vary import vary_on_headers

from .cluvio import DASHBOARDS, embed_config, link, required
from .partners import PARTNERS, Partner, find_partner
from .source import read_region

SESSION_PARTNER = "partner"

# The BCP 47 tag for each language: the embed's UI language and number and date formats.
LOCALE_TAGS = {"en": "en-US", "de": "de-DE", "fr": "fr-FR", "nl": "nl-NL", "pt": "pt-PT"}

TIMERANGES = [
    ("previous_4_weeks", gettext_lazy("4 weeks")),
    ("previous_12_weeks", gettext_lazy("12 weeks")),
    ("previous_6_months", gettext_lazy("6 months")),
    ("previous_12_months", gettext_lazy("12 months")),
]
AGGREGATIONS = [
    ("day", gettext_lazy("Day")),
    ("week", gettext_lazy("Week")),
    ("month", gettext_lazy("Month")),
]


class HttpResponseSeeOther(HttpResponseRedirect):
    """A 303: after a form's POST, the browser follows it with a GET."""

    status_code = 303


def current_partner(request: HttpRequest) -> Partner | None:
    """The partner signed in in this request's session, if any."""
    return find_partner(request.session.get(SESSION_PARTNER))


@vary_on_headers("Accept-Language")
def home(request: HttpRequest) -> HttpResponse:
    """`/` goes to the language the browser prefers."""
    return redirect("sign-in", locale=get_language_from_request(request))


def sign_in_page(request: HttpRequest, locale: str) -> HttpResponse:
    return render(
        request,
        "hub/signin.html",
        {
            "partners": PARTNERS,
            "current": current_partner(request),
            "countries": len({partner.country for partner in PARTNERS}),
        },
    )


@require_POST
def sign_in(request: HttpRequest, locale: str) -> HttpResponse:
    """Signs in as the chosen partner (or switches to it), in the partner's own language."""
    partner = find_partner(request.POST.get("partner"))
    if partner is None:
        return HttpResponseBadRequest("Unknown partner")
    request.session[SESSION_PARTNER] = partner.id
    return HttpResponseSeeOther(reverse("portal", kwargs={"locale": partner.locale}))


@require_POST
def sign_out(request: HttpRequest, locale: str) -> HttpResponse:
    request.session.flush()
    return HttpResponseSeeOther(reverse("sign-in", kwargs={"locale": locale}))


def portal(request: HttpRequest, locale: str) -> HttpResponse:
    partner = current_partner(request)
    if partner is None:
        return redirect("sign-in", locale=locale)

    page = {
        "embed": embed_config(),
        "tokenUrl": reverse("embed-token"),
        "localeTag": LOCALE_TAGS[locale],
        "currency": partner.currency,
        "title": _("Partner portal dashboard"),
        "messages": {
            "in": _("from embed"),
            "out": _("to embed"),
            "token": _("token"),
            "minutes": _("%(n)s min"),
        },
    }
    return render(
        request,
        "hub/portal.html",
        {
            "partner": partner,
            "partners": PARTNERS,
            "page": page,
            "timeranges": TIMERANGES,
            "aggregations": AGGREGATIONS,
            "server_source": read_region("hub/views.py", "# region sign", "# endregion"),
            "browser_source": read_region(
                "hub/static/hub/portal.js", "// #region embed", "// #endregion"
            ),
        },
    )


# region sign
def sign_embed_token(partner: Partner, dashboard: str) -> str:
    """Signs a short-lived sharing secret that opens one dashboard's link for one partner only."""
    claims = {
        "sharing_token": link(dashboard)["sharingToken"],
        "keep_open_after_expiration": True,
        # A head office sees every location of its chain; anyone else, only their own.
        "fixed_parameters": (
            {"kettle_chain": partner.chain} if partner.chain else {"kettle_partner": partner.id}
        ),
    }
    if partner.invoiced_centrally:
        # Signing without them would show the partner the reports the page says are hidden.
        claims["hidden_reports"] = required("CLUVIO_INVOICE_REPORTS")

    now = datetime.now(UTC)
    claims |= {"iat": now, "exp": now + timedelta(seconds=settings.CLUVIO_TOKEN_TTL)}
    return jwt.encode(claims, required("CLUVIO_EMBED_SECRET"), algorithm="HS256")


@never_cache
@require_POST
def embed_token(request: HttpRequest) -> JsonResponse:
    # The partner comes from the session, never from the request.
    partner = current_partner(request)
    if partner is None:
        return JsonResponse({"error": "not_signed_in"}, status=401)

    # The request only says which dashboard: {"dashboard": "deliveries"}. Without one, the portal.
    dashboard = requested_dashboard(request)
    if dashboard is None:
        return JsonResponse({"error": "unknown_dashboard"}, status=400)

    return JsonResponse({"token": sign_embed_token(partner, dashboard)})


# endregion


def requested_dashboard(request: HttpRequest) -> str | None:
    """
    The JSON body's `dashboard`: `portal` when there is no body, or no `dashboard` in it, and None
    when it names no dashboard this app embeds.
    """
    try:
        body = json.loads(request.body)
    except ValueError:
        return "portal"
    dashboard = body.get("dashboard") if isinstance(body, dict) else None
    if dashboard is None:
        return "portal"
    return dashboard if isinstance(dashboard, str) and dashboard in DASHBOARDS else None
