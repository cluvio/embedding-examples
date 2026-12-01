# A wholesale partner of Kettle & Beancounter. The list is fixed: config/partners.json.
class Partner < Data.define(:id, :name, :kind, :city, :country, :locale, :currency, :since, :invoiced_centrally, :chain)
  # A head office's chain, the dashboards' `kettle_chain` filter value; nil for a single location.
  def initialize(chain: nil, **) = super

  ALL = JSON.parse(Rails.root.join("config/partners.json").read).map do |attributes|
    attributes = attributes.transform_keys { it.underscore.to_sym }
    new(**attributes.merge(since: Date.iso8601(attributes[:since])))
  end.freeze

  def self.all = ALL

  def self.find(id) = ALL.find { it.id == Integer(id, exception: false) }

  # Invoices go to the chain's head office, so the token hides the invoice reports.
  def invoiced_centrally? = invoiced_centrally

  # A head office sees every location of its chain. Its id is the app's own, not a partner's.
  def head_office? = chain.present?

  def initials = name.split.grep(/\A\p{L}/).first(2).map(&:first).join

  # The country's flag emoji, from its two regional indicator symbols.
  def flag = country.upcase.codepoints.map { it + 0x1F1A5 }.pack("U*")
end
