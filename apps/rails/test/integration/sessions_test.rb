require "test_helper"

class SessionsTest < ActionDispatch::IntegrationTest
  test "/ redirects to the language the browser prefers" do
    get "/", headers: { "Accept-Language" => "es-ES, de;q=0.8, fr-CH;q=0.9, *;q=0.5" }
    assert_redirected_to "/fr"
    assert_response :found
  end

  test "/ falls back to English" do
    get "/", headers: { "Accept-Language" => "es-ES, ja;q=0.8" }
    assert_redirected_to "/en"

    get "/"
    assert_redirected_to "/en"
  end

  test "the sign-in page lists the partners in the page's language" do
    get "/nl"

    assert_response :ok
    assert_select "html[lang=nl]"
    assert_select "button.partner-card", 7
    assert_select "h2", I18n.t("hub.signin.choose", locale: :nl)
  end

  test "signing in lands on the portal in the partner's language" do
    sign_in_as 10089

    assert_response :see_other
    assert_redirected_to "/pt/portal"
    follow_redirect!
    assert_select "h1", /Lantern Coffee House/
    assert_select "button.partner-card", 0
  end

  test "an unknown partner is a bad request" do
    sign_in_as 99999
    assert_response :bad_request
  end

  test "the portal opens on the Overview tab, with every dashboard's link for the page" do
    sign_in_as 10132
    get "/de/portal"

    assert_select ".dashboard-tabs[role=tablist] button[role=tab][aria-controls=dashboard][disabled]", 2
    assert_select ".dashboard-tabs button[aria-selected=true]", I18n.t("hub.dashboards.overview", locale: :de)
    assert_select "section#dashboard.embed-card[role=tabpanel]"
    links = JSON.parse(css_select("main").first["data-portal-links-value"])
    assert_equal %w[portal deliveries product], links.keys
    assert_equal({ "dashboardId" => "test-product", "sharingToken" => ENV["CLUVIO_PRODUCT_SHARING_TOKEN"] }, links["product"])
    assert_select ".notice", 0
  end

  test "the inspector shows the code that signs and mounts, coloured" do
    sign_in_as 10132
    get "/de/portal"

    assert_select "#inspector-code .line .c-keyword", "def"
    assert_select "#inspector-code .line .c-function", "sign_embed_token"
    assert_select "#inspector-code .line .c-function", "mount"
  end

  test "a head office is told it sees every location of its chain" do
    sign_in_as 20000
    follow_redirect!

    assert_select ".notice[role=note]", /Juniper & Rye/
  end

  test "the portal needs a partner in the session" do
    get "/de/portal"
    assert_redirected_to "/de"
  end

  test "signing out ends the session" do
    sign_in_as 10132
    delete session_path(locale: "de")

    assert_redirected_to "/de"
    get "/de/portal"
    assert_redirected_to "/de"
  end
end
