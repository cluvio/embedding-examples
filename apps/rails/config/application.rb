require_relative "boot"

require "rails"
require "active_model/railtie"
require "action_controller/railtie"
require "action_view/railtie"
require "rails/test_unit/railtie"

Bundler.require(*Rails.groups)

module PartnerHub
  class Application < Rails::Application
    config.load_defaults 8.1

    # English plus the language of every country Kettle & Beancounter has partners in. The locale
    # is the first segment of every page's path (config/routes.rb).
    config.i18n.available_locales = %i[en de fr nl pt]
    config.i18n.default_locale = :en
  end
end
