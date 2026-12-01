# Signing in is a fake with no passwords: choosing a partner puts its id in the session.
class SessionsController < ApplicationController
  def new
    @partners = Partner.all
  end

  def create
    partner = Partner.find(params.expect(:partner)) or return head :bad_request

    reset_session
    session[:partner_id] = partner.id
    redirect_to portal_path(locale: partner.locale), status: :see_other
  end

  def destroy
    reset_session
    redirect_to sign_in_path, status: :see_other
  end
end
