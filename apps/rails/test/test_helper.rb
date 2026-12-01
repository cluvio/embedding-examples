ENV["RAILS_ENV"] ||= "test"
require_relative "../config/environment"
require "rails/test_help"

ENV.update(
  "CLUVIO_DASHBOARD_ID" => "test-dashboard",
  "CLUVIO_SHARING_TOKEN" => "00000000-0000-4000-8000-000000000000",
  "CLUVIO_DELIVERIES_DASHBOARD_ID" => "test-deliveries",
  "CLUVIO_DELIVERIES_SHARING_TOKEN" => "00000000-0000-4000-8000-000000000001",
  "CLUVIO_PRODUCT_DASHBOARD_ID" => "test-product",
  "CLUVIO_PRODUCT_SHARING_TOKEN" => "00000000-0000-4000-8000-000000000002",
  "CLUVIO_EMBED_SECRET" => "test-embed-secret",
  "CLUVIO_INVOICE_REPORTS" => "open-invoices,invoices",
  "CLUVIO_TOKEN_TTL" => "300"
)

module ActiveSupport
  class TestCase
    parallelize(workers: :number_of_processors)
  end
end

module SignInHelper
  def sign_in_as(partner_id, locale: "en")
    post session_path(locale:), params: { partner: partner_id }
  end
end

ActionDispatch::IntegrationTest.include SignInHelper
