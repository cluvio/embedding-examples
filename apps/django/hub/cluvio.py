from django.conf import settings
from django.core.exceptions import ImproperlyConfigured

# The three dashboards the Hub embeds, each through a sharing link of its own: a token is signed
# for one link, so the page asks for one per dashboard it opens. The value is each one's settings
# prefix: CLUVIO_DASHBOARD_ID, CLUVIO_DELIVERIES_DASHBOARD_ID…
DASHBOARDS = {
    "portal": "CLUVIO",
    "deliveries": "CLUVIO_DELIVERIES",
    "product": "CLUVIO_PRODUCT",
}


def required(name: str) -> str:
    """A Cluvio setting the app cannot embed without (see settings.py and .env.example)."""
    value = getattr(settings, name)
    if not value:
        raise ImproperlyConfigured(f"{name} is not set; see .env.example")
    return value


def link(dashboard: str) -> dict[str, str]:
    """A dashboard's sharing link: the dashboard it opens and its token. Neither is secret."""
    prefix = DASHBOARDS[dashboard]
    return {
        "dashboardId": required(f"{prefix}_DASHBOARD_ID"),
        "sharingToken": required(f"{prefix}_SHARING_TOKEN"),
    }


def embed_config() -> dict[str, object]:
    """The non-secret half of the configuration: what the page needs to create the iframe."""
    return {
        "dashboardsUrl": settings.CLUVIO_DASHBOARDS_URL,
        "links": {dashboard: link(dashboard) for dashboard in DASHBOARDS},
    }
