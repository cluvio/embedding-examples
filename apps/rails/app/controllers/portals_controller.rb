class PortalsController < ApplicationController
  before_action { redirect_to sign_in_path unless current_partner }

  def show
    @embed_config = {
      dashboards_url: ENV.fetch("CLUVIO_DASHBOARDS_URL", "https://dashboards.cluvio.com"),
      links: Dashboard.all.to_h { [ it.name, it.link ] }
    }
    @server_source = SourceExcerpt.between("app/controllers/embed_tokens_controller.rb", "# region sign", "# endregion")
    @browser_source = SourceExcerpt.between("app/javascript/controllers/portal_controller.js", "// #region embed", "// #endregion")
  end
end
