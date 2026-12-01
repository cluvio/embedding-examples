require "test_helper"

class EmbedTokenTest < ActionDispatch::IntegrationTest
  LANTERN = 10089
  MARIGOLD = 10132
  JUNIPER = 20400
  HEAD_OFFICE = 20000

  test "signs a short-lived token for the partner in the session" do
    sign_in_as LANTERN
    post embed_token_path

    assert_response :ok
    assert_includes response.headers["Cache-Control"], "no-store"
    claims = decode(response.parsed_body["token"])
    assert_equal %w[exp fixed_parameters iat keep_open_after_expiration sharing_token], claims.keys.sort
    assert_equal ENV["CLUVIO_SHARING_TOKEN"], claims["sharing_token"]
    assert_equal({ "kettle_partner" => LANTERN }, claims["fixed_parameters"])
    assert_equal true, claims["keep_open_after_expiration"]
    assert_equal 300, claims["exp"] - claims["iat"]
    assert_in_delta Time.now.to_i, claims["iat"], 5
  end

  test "hides the invoice reports from a partner invoiced centrally" do
    sign_in_as JUNIPER
    post embed_token_path

    assert_equal %w[open-invoices invoices], decode(response.parsed_body["token"])["hidden_reports"]
  end

  test "refuses to sign for a partner invoiced centrally without the invoice reports" do
    with_invoice_reports " , " do
      sign_in_as JUNIPER
      error = assert_raises(KeyError) { post embed_token_path }
      assert_match "CLUVIO_INVOICE_REPORTS is not set", error.message
    end
  end

  test "signs for other partners without the invoice reports" do
    with_invoice_reports "" do
      sign_in_as LANTERN
      post embed_token_path

      assert_response :ok
      assert_not_includes decode(response.parsed_body["token"]).keys, "hidden_reports"
    end
  end

  test "signs for the dashboard asked for, with its own sharing link" do
    sign_in_as LANTERN
    {
      "portal" => "CLUVIO_SHARING_TOKEN",
      "deliveries" => "CLUVIO_DELIVERIES_SHARING_TOKEN",
      "product" => "CLUVIO_PRODUCT_SHARING_TOKEN"
    }.each do |dashboard, variable|
      post embed_token_path, params: { dashboard: }, as: :json

      assert_response :ok
      claims = decode(response.parsed_body["token"])
      assert_equal ENV[variable], claims["sharing_token"], dashboard
      assert_equal({ "kettle_partner" => LANTERN }, claims["fixed_parameters"], dashboard)
    end
  end

  test "signs for the portal without a dashboard in the body" do
    sign_in_as LANTERN
    post embed_token_path, params: {}, as: :json

    assert_response :ok
    assert_equal ENV["CLUVIO_SHARING_TOKEN"], decode(response.parsed_body["token"])["sharing_token"]
  end

  test "refuses a dashboard it does not know" do
    sign_in_as LANTERN
    [ "admin", 1, [ "portal" ], { name: "portal" } ].each do |dashboard|
      post embed_token_path, params: { dashboard: }, as: :json

      assert_response :bad_request, dashboard.inspect
      assert_equal({ "error" => "unknown_dashboard" }, response.parsed_body)
    end
  end

  test "shows a head office every location of its chain, invoices included" do
    sign_in_as HEAD_OFFICE
    %w[portal deliveries product].each do |dashboard|
      post embed_token_path, params: { dashboard: }, as: :json

      claims = decode(response.parsed_body["token"])
      assert_equal({ "kettle_chain" => "Juniper & Rye" }, claims["fixed_parameters"], dashboard)
      assert_not_includes claims.keys, "hidden_reports"
    end
  end

  test "takes the partner from the session, never from the request" do
    sign_in_as LANTERN
    post embed_token_path, params: { partner: MARIGOLD, kettle_partner: MARIGOLD }, as: :json

    assert_equal({ "kettle_partner" => LANTERN }, decode(response.parsed_body["token"])["fixed_parameters"])
  end

  test "is refused without a session" do
    post embed_token_path

    assert_response :unauthorized
    assert_equal({ "error" => "not_signed_in" }, response.parsed_body)
  end

  test "is never signed over GET" do
    sign_in_as LANTERN
    get "/api/embed-token"

    assert_response :method_not_allowed
    assert_equal "POST", response.headers["Allow"]
    assert_empty response.body
  end

  private
    # Verifies the signature too: a token the secret did not sign raises.
    def decode(token)
      JWT.decode(token, ENV["CLUVIO_EMBED_SECRET"], true, algorithm: "HS256").first
    end

    def with_invoice_reports(value)
      previous = ENV["CLUVIO_INVOICE_REPORTS"]
      ENV["CLUVIO_INVOICE_REPORTS"] = value
      yield
    ensure
      ENV["CLUVIO_INVOICE_REPORTS"] = previous
    end
end
