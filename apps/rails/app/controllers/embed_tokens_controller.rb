class EmbedTokensController < ApplicationController
  # region sign
  def create
    # The partner comes from the session, never from the request.
    return render json: { error: "not_signed_in" }, status: :unauthorized unless current_partner

    # The request only says which dashboard: {"dashboard": "deliveries"}. Without one, the portal.
    dashboard = Dashboard.find(params[:dashboard] || "portal") or
      return render json: { error: "unknown_dashboard" }, status: :bad_request

    no_store
    render json: { token: sign_embed_token(current_partner, dashboard) }
  end

  private
    # Signs a short-lived sharing secret that opens one dashboard's link for one partner only.
    def sign_embed_token(partner, dashboard)
      now = Time.now.to_i
      payload = {
        sharing_token: dashboard.sharing_token,
        keep_open_after_expiration: true,
        # A head office sees every location of its chain; anyone else, only their own.
        fixed_parameters: partner.head_office? ? { kettle_chain: partner.chain } : { kettle_partner: partner.id },
        hidden_reports: (invoice_reports if partner.invoiced_centrally?),
        iat: now,
        exp: now + ENV.fetch("CLUVIO_TOKEN_TTL", "300").to_i
      }.compact

      JWT.encode(payload, ENV.fetch("CLUVIO_EMBED_SECRET"), "HS256")
    end

    # Signing without them would show the partner the reports the page says are hidden.
    def invoice_reports
      ids = ENV.fetch("CLUVIO_INVOICE_REPORTS", "").split(",").map(&:strip).reject(&:empty?)
      ids.presence or raise KeyError, "CLUVIO_INVOICE_REPORTS is not set; see .env.example"
    end
  # endregion
end
