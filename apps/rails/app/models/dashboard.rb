# The three dashboards the Hub embeds, each through a sharing link of its own: a token is signed for
# one link, so the page asks for one per dashboard it opens. Neither the id nor the token is secret.
class Dashboard < Data.define(:name, :dashboard_id, :sharing_token)
  # The environment variables' prefix for each: CLUVIO_DASHBOARD_ID, CLUVIO_DELIVERIES_DASHBOARD_ID…
  PREFIXES = { "portal" => "CLUVIO", "deliveries" => "CLUVIO_DELIVERIES", "product" => "CLUVIO_PRODUCT" }.freeze

  def self.all = PREFIXES.keys.map { find(it) }

  # The dashboard called `name`, or nil for any other value.
  def self.find(name)
    prefix = PREFIXES[name] or return
    new(name:, dashboard_id: ENV.fetch("#{prefix}_DASHBOARD_ID"), sharing_token: ENV.fetch("#{prefix}_SHARING_TOKEN"))
  end

  # What the page's script needs to open it.
  def link = { dashboardId: dashboard_id, sharingToken: sharing_token }
end
