import json

import jwt
from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase, override_settings
from django.urls import reverse

from .highlight import Token, highlight

SECRET = "test-embed-secret-that-is-long-enough-for-hs256"


# The session cookie is signed with SESSION_SECRET, so the tests run with the app's environment:
# `uv run --env-file .env manage.py test`. The Cluvio settings are the tests' own.
# Every dashboard's link, so that each test can tell which one a token was signed for.
LINKS = override_settings(
    CLUVIO_DASHBOARD_ID="portal-id",
    CLUVIO_SHARING_TOKEN="test-sharing-token",
    CLUVIO_DELIVERIES_DASHBOARD_ID="deliveries-id",
    CLUVIO_DELIVERIES_SHARING_TOKEN="deliveries-sharing-token",
    CLUVIO_PRODUCT_DASHBOARD_ID="product-id",
    CLUVIO_PRODUCT_SHARING_TOKEN="product-sharing-token",
)


@LINKS
@override_settings(
    CLUVIO_EMBED_SECRET=SECRET,
    CLUVIO_INVOICE_REPORTS=["report-a", "report-b"],
    CLUVIO_TOKEN_TTL=120,
)
class EmbedTokenTests(SimpleTestCase):
    url = reverse("embed-token")

    def sign_in(self, partner_id: int) -> None:
        self.client.post(reverse("session", kwargs={"locale": "en"}), {"partner": partner_id})

    def token_claims(self, **kwargs) -> dict:
        response = self.client.post(self.url, **kwargs)
        self.assertEqual(response.status_code, 200)
        self.assertIn("no-store", response["Cache-Control"])
        return jwt.decode(response.json()["token"], SECRET, algorithms=["HS256"])

    def test_signs_exactly_the_claims_for_the_session_partner(self):
        self.sign_in(10089)
        claims = self.token_claims()
        self.assertEqual(
            set(claims),
            {"sharing_token", "keep_open_after_expiration", "fixed_parameters", "iat", "exp"},
        )
        self.assertEqual(claims["sharing_token"], "test-sharing-token")
        self.assertIs(claims["keep_open_after_expiration"], True)
        self.assertEqual(claims["fixed_parameters"], {"kettle_partner": 10089})
        self.assertEqual(claims["exp"] - claims["iat"], 120)

    def test_hides_invoice_reports_from_a_partner_invoiced_centrally(self):
        self.sign_in(20400)
        self.assertEqual(self.token_claims()["hidden_reports"], ["report-a", "report-b"])

    @override_settings(CLUVIO_INVOICE_REPORTS=[])
    def test_refuses_to_sign_for_a_partner_invoiced_centrally_without_the_invoice_reports(self):
        self.sign_in(20400)
        with self.assertRaisesMessage(ImproperlyConfigured, "CLUVIO_INVOICE_REPORTS is not set"):
            self.client.post(self.url)

    @override_settings(CLUVIO_INVOICE_REPORTS=[])
    def test_signs_for_other_partners_without_the_invoice_reports(self):
        self.sign_in(10089)
        self.assertNotIn("hidden_reports", self.token_claims())

    def test_takes_the_partner_from_the_session_not_the_request(self):
        self.sign_in(10089)
        claims = self.token_claims(
            data={"partner": 10132, "kettle_partner": 10132},
            QUERY_STRING="partner=10132",
        )
        self.assertEqual(claims["fixed_parameters"], {"kettle_partner": 10089})

    def dashboard_claims(self, dashboard: str) -> dict:
        return self.token_claims(
            data=json.dumps({"dashboard": dashboard}), content_type="application/json"
        )

    def test_signs_for_the_dashboard_the_request_names(self):
        self.sign_in(10089)
        for dashboard, sharing_token in [
            ("portal", "test-sharing-token"),
            ("deliveries", "deliveries-sharing-token"),
            ("product", "product-sharing-token"),
        ]:
            with self.subTest(dashboard=dashboard):
                claims = self.dashboard_claims(dashboard)
                self.assertEqual(claims["sharing_token"], sharing_token)
                self.assertEqual(claims["fixed_parameters"], {"kettle_partner": 10089})

    def test_signs_for_the_portal_without_a_dashboard(self):
        self.sign_in(10089)
        for body in ["", "{}", '{"dashboard": null}', "[]"]:
            with self.subTest(body=body):
                claims = self.token_claims(data=body, content_type="application/json")
                self.assertEqual(claims["sharing_token"], "test-sharing-token")

    def test_refuses_an_unknown_dashboard(self):
        self.sign_in(10089)
        for dashboard in ["admin", "", 1, ["portal"]]:
            with self.subTest(dashboard=dashboard):
                response = self.client.post(
                    self.url,
                    data=json.dumps({"dashboard": dashboard}),
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json(), {"error": "unknown_dashboard"})

    def test_fixes_the_chain_for_a_head_office(self):
        self.sign_in(20000)
        for dashboard in ["portal", "deliveries", "product"]:
            with self.subTest(dashboard=dashboard):
                claims = self.dashboard_claims(dashboard)
                self.assertEqual(claims["fixed_parameters"], {"kettle_chain": "Juniper & Rye"})
                self.assertNotIn("hidden_reports", claims)

    def test_hides_invoice_reports_on_every_dashboard(self):
        self.sign_in(20400)
        for dashboard in ["portal", "deliveries", "product"]:
            with self.subTest(dashboard=dashboard):
                claims = self.dashboard_claims(dashboard)
                self.assertEqual(claims["fixed_parameters"], {"kettle_partner": 20400})
                self.assertEqual(claims["hidden_reports"], ["report-a", "report-b"])

    def test_refuses_without_a_session(self):
        response = self.client.post(self.url)
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json(), {"error": "not_signed_in"})

    def test_refuses_get(self):
        self.sign_in(10089)
        self.assertEqual(self.client.get(self.url).status_code, 405)

    def test_enforces_csrf(self):
        client = self.client_class(enforce_csrf_checks=True)
        self.assertEqual(client.post(self.url).status_code, 403)


@LINKS
# The production storage needs collectstatic's manifest; the page only needs its static URLs.
@override_settings(
    CLUVIO_EMBED_SECRET=SECRET,
    STORAGES={"staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"}},
)
class PortalTests(SimpleTestCase):
    def portal(self, partner_id: int):
        self.client.post(reverse("session", kwargs={"locale": "en"}), {"partner": partner_id})
        return self.client.get("/en/portal")

    def test_gives_the_page_every_dashboards_link(self):
        response = self.portal(10089)
        self.assertEqual(
            response.context["page"]["embed"]["links"],
            {
                "portal": {"dashboardId": "portal-id", "sharingToken": "test-sharing-token"},
                "deliveries": {
                    "dashboardId": "deliveries-id",
                    "sharingToken": "deliveries-sharing-token",
                },
                "product": {"dashboardId": "product-id", "sharingToken": "product-sharing-token"},
            },
        )
        self.assertNotContains(response, SECRET)
        self.assertContains(response, 'role="tablist"', count=2)
        self.assertContains(response, 'id="dashboard" role="tabpanel"')
        self.assertNotContains(response, "sees every Juniper")

    def test_shows_its_signing_code_coloured(self):
        response = self.portal(10089)
        self.assertContains(
            response,
            '<span class="c-keyword">def</span> <span class="c-function">sign_embed_token</span>',
        )
        self.assertContains(response, '<span class="c-function">mount</span>')

    def test_says_a_head_office_sees_its_chain(self):
        self.assertContains(self.portal(20000), "sees every Juniper &amp; Rye location")


class HighlightTests(SimpleTestCase):
    def kinds(self, code: str, language: str) -> list[tuple[str, str]]:
        return [
            (token.text, token.kind)
            for line in highlight(code, language)
            for token in line
            if token.kind
        ]

    def test_colours_python(self):
        code = '@never_cache\ndef sign(partner):  # the partner\n    return f"{partner.id}" if True else 300\n'
        self.assertEqual(
            self.kinds(code, "py"),
            [
                ("@never_cache", "function"),
                ("def", "keyword"),
                ("sign", "function"),
                ("# the partner", "comment"),
                ("return", "keyword"),
                ('f"{partner.id}"', "string"),
                ("if", "keyword"),
                ("True", "literal"),
                ("else", "keyword"),
                ("300", "number"),
            ],
        )

    def test_colours_javascript(self):
        code = "const embed = await mount({ title: 'Hub', autoHeight: true }) // the iframe"
        self.assertEqual(
            self.kinds(code, "js"),
            [
                ("const", "keyword"),
                ("await", "keyword"),
                ("mount", "function"),
                ("'Hub'", "string"),
                ("true", "literal"),
                ("// the iframe", "comment"),
            ],
        )

    def test_keeps_every_character_and_line(self):
        code = '"""A docstring\nover two lines."""\nx = 1\n\ny = "a # not a comment"'
        lines = highlight(code, "py")
        self.assertEqual("\n".join("".join(token.text for token in line) for line in lines), code)
        self.assertEqual(lines[0], [Token('"""A docstring', "string")])
        self.assertEqual(
            [token for token in lines[4] if token.kind], [Token('"a # not a comment"', "string")]
        )


class SessionTests(SimpleTestCase):
    def test_signing_in_goes_to_the_partners_language(self):
        response = self.client.post(reverse("session", kwargs={"locale": "en"}), {"partner": 10089})
        self.assertEqual(response.status_code, 303)
        self.assertEqual(response["Location"], "/pt/portal")

    def test_an_unknown_partner_is_a_bad_request(self):
        response = self.client.post(reverse("session", kwargs={"locale": "en"}), {"partner": 1})
        self.assertEqual(response.status_code, 400)

    def test_the_portal_needs_a_partner(self):
        self.assertRedirects(self.client.get("/de/portal"), "/de", fetch_redirect_response=False)

    def test_root_redirects_to_the_preferred_language(self):
        response = self.client.get("/", headers={"accept-language": "nl-NL,nl;q=0.9"})
        self.assertRedirects(response, "/nl", fetch_redirect_response=False)
