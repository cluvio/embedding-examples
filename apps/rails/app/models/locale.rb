# The languages the Hub speaks: I18n.available_locales, with what the pages need to know about each.
module Locale
  # The BCP 47 tag for formatting, and for the embed's own UI language.
  TAGS = { en: "en-US", de: "de-DE", fr: "fr-FR", nl: "nl-NL", pt: "pt-PT" }.freeze

  # Each language in its own name, for the switcher.
  NAMES = { en: "English", de: "Deutsch", fr: "Français", nl: "Nederlands", pt: "Português" }.freeze

  # The first available language in an `Accept-Language` header, by quality.
  def self.negotiate(accept_language)
    preferences = accept_language.to_s.split(",").filter_map do |entry|
      range, *params = entry.split(";").map(&:strip)
      quality = params.find { it.start_with?("q=") }&.delete_prefix("q=")&.to_f || 1.0
      [ range.split("-").first.downcase.to_sym, quality ] if range.present? && quality.positive?
    end
    languages = preferences.each_with_index.sort_by { |(_, quality), index| [ -quality, index ] }.map { it.first.first }
    languages.find { I18n.available_locales.include?(it) } || I18n.default_locale
  end
end
