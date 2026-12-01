from django.conf import settings
from django.urls import path, register_converter

from . import views


class LocaleConverter:
    """One of the languages in settings.LANGUAGES: the first segment of every page's path."""

    regex = "|".join(code for code, _ in settings.LANGUAGES)

    def to_python(self, value: str) -> str:
        return value

    def to_url(self, value: str) -> str:
        return value


register_converter(LocaleConverter, "locale")

urlpatterns = [
    path("", views.home, name="home"),
    path("api/embed-token", views.embed_token, name="embed-token"),
    path("<locale:locale>", views.sign_in_page, name="sign-in"),
    path("<locale:locale>/portal", views.portal, name="portal"),
    path("<locale:locale>/session", views.sign_in, name="session"),
    path("<locale:locale>/session/delete", views.sign_out, name="session-delete"),
]
