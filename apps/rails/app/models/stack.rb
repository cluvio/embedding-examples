# This app and its siblings, the same Hub in other frameworks: config/stacks.json.
class Stack < Data.define(:id, :name, :url)
  CONFIG = JSON.parse(Rails.root.join("config/stacks.json").read)
  ALL = CONFIG["stacks"].map { new(**it.symbolize_keys.slice(*members)) }.freeze

  def self.current = ALL.find { it.id == "rails" }

  def self.others = ALL - [ current ]

  def source_url = "#{CONFIG["repository"]}/tree/main/apps/#{id}"
end
