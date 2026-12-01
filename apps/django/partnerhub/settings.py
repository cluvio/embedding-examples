"""
Settings for the Partner Hub. Everything that differs between a laptop and production comes from
environment variables (see .env.example); `uv run --env-file .env` loads them locally.
"""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

DEBUG = os.environ.get("DJANGO_DEBUG") == "1"
ALLOWED_HOSTS = [host for host in os.environ.get("DJANGO_ALLOWED_HOSTS", "").split(",") if host]

# Signs the session cookie (and CSRF tokens). Django refuses to start a request without it.
SECRET_KEY = os.environ.get("SESSION_SECRET", "")

INSTALLED_APPS = [
    "whitenoise.runserver_nostatic",
    "django.contrib.staticfiles",
    "hub",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "hub.middleware.PathLocaleMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "partnerhub.urls"
WSGI_APPLICATION = "partnerhub.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.template.context_processors.i18n",
            ],
        },
    },
]

# No database: the partners are a fixed list, and the session lives in a cookie.
DATABASES = {}

# The session holds the partner's id only, in a cookie signed with SECRET_KEY: the browser can
# read it, but cannot change whose partner it is. httpOnly keeps it from page scripts.
SESSION_ENGINE = "django.contrib.sessions.backends.signed_cookies"
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SECURE = not DEBUG
SESSION_COOKIE_AGE = 60 * 60 * 24 * 7
CSRF_COOKIE_SECURE = not DEBUG

# The browser's default policy. Django's own default, same-origin, would send the dashboard no
# referrer at all, and where the browser has no `location.ancestorOrigins` (Firefox), Cluvio reads
# the embedding site from it, for the organization's usage statistics.
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"

# Fly.io terminates TLS and forwards the scheme; secure cookies and CSRF's origin check need it.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# Internationalization: the language is the first path segment (/de/portal).
LANGUAGE_CODE = "en"
LANGUAGES = [
    ("en", "English"),
    ("de", "Deutsch"),
    ("fr", "Français"),
    ("nl", "Nederlands"),
    ("pt", "Português"),
]
LOCALE_PATHS = [BASE_DIR / "locale"]
USE_I18N = True
USE_TZ = True
TIME_ZONE = "UTC"

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}

# Cluvio. The embed secret signs the tokens and never leaves the server.
CLUVIO_DASHBOARDS_URL = os.environ.get("CLUVIO_DASHBOARDS_URL", "https://dashboards.cluvio.com")
CLUVIO_DASHBOARD_ID = os.environ.get("CLUVIO_DASHBOARD_ID", "")
CLUVIO_SHARING_TOKEN = os.environ.get("CLUVIO_SHARING_TOKEN", "")
CLUVIO_DELIVERIES_DASHBOARD_ID = os.environ.get("CLUVIO_DELIVERIES_DASHBOARD_ID", "")
CLUVIO_DELIVERIES_SHARING_TOKEN = os.environ.get("CLUVIO_DELIVERIES_SHARING_TOKEN", "")
CLUVIO_PRODUCT_DASHBOARD_ID = os.environ.get("CLUVIO_PRODUCT_DASHBOARD_ID", "")
CLUVIO_PRODUCT_SHARING_TOKEN = os.environ.get("CLUVIO_PRODUCT_SHARING_TOKEN", "")
CLUVIO_EMBED_SECRET = os.environ.get("CLUVIO_EMBED_SECRET", "")
CLUVIO_INVOICE_REPORTS = [
    report.strip()
    for report in os.environ.get("CLUVIO_INVOICE_REPORTS", "").split(",")
    if report.strip()
]
CLUVIO_TOKEN_TTL = int(os.environ.get("CLUVIO_TOKEN_TTL", "300"))
