from collections.abc import Callable
from typing import Any

from django.http import HttpRequest, HttpResponse
from django.utils import translation


class PathLocaleMiddleware:
    """
    Activates the language named by the URL's `<locale>` segment, for the view and its templates.

    Django's LocaleMiddleware reads the language from `i18n_patterns`, which always put a slash
    after it (`/de/`). The Partner Hub's sign-in page is `/de`, so urls.py captures the language
    with a path converter instead, and this activates it.
    """

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        response = self.get_response(request)
        if locale := getattr(request, "LANGUAGE_CODE", None):
            response.headers.setdefault("Content-Language", locale)
            translation.deactivate()
        return response

    def process_view(
        self, request: HttpRequest, view: Callable[..., Any], args: Any, kwargs: dict[str, Any]
    ) -> None:
        if locale := kwargs.get("locale"):
            translation.activate(locale)
            request.LANGUAGE_CODE = locale
