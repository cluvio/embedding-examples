Rails.application.routes.draw do
  # `/` goes to the language the browser prefers.
  root to: redirect(status: 302) { |_params, request| "/#{Locale.negotiate(request.headers["Accept-Language"])}" }

  scope "/:locale", locale: /en|de|fr|nl|pt/ do
    get "/" => "sessions#new", as: :sign_in
    resource :session, only: %i[create destroy]
    resource :portal, only: :show
  end

  post "api/embed-token" => "embed_tokens#create", as: :embed_token
  # A token never travels in a URL that a proxy or the browser history could keep.
  match "api/embed-token", via: :all, to: ->(_env) { [ 405, { "allow" => "POST" }, [] ] }

  get "up" => "rails/health#show", as: :rails_health_check
end
