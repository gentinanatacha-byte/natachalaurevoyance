source "https://rubygems.org"

# Construction du site par Cloudflare (bundle exec jekyll build).
gem "jekyll", "~> 4.4"

# Bibliothèques sorties de Ruby 3.4 : à déclarer pour que la
# construction fonctionne sur la version de Ruby de Cloudflare.
gem "csv"
gem "base64"
gem "bigdecimal"
gem "logger"

group :jekyll_plugins do
  gem "jekyll-feed"
  gem "jekyll-sitemap"
  gem "jekyll-redirect-from"
end
