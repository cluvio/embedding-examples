class ApplicationController < ActionController::Base
  # The stylesheet relies on CSS nesting, light-dark() and :has().
  allow_browser versions: :modern

  around_action :switch_locale
  helper_method :current_partner

  private
    def switch_locale(&action)
      I18n.with_locale(params[:locale], &action)
    end

    def default_url_options
      { locale: I18n.locale }
    end

    # The partner signed in in this request's session. The session is Rails' encrypted cookie: the
    # browser can neither read nor change whose partner it holds.
    def current_partner
      @current_partner ||= Partner.find(session[:partner_id])
    end
end
