#!/usr/bin/env bash
# Generate steve/.env and steve/application-docker.properties with fresh
# secrets. Every value is made locally with openssl and NONE is printed: the
# only output is which files were written.
#
#   ./make-env.sh                      # refuses to overwrite
#   ./make-env.sh --force              # regenerates (invalidates the database)
#
# SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are NOT generated — they are read
# from the environment if set, and left blank otherwise.
set -euo pipefail
cd "$(dirname "$0")"

force=${1:-}
if [[ -f .env && "$force" != "--force" ]]; then
  echo "steve/.env already exists. Use --force to regenerate (this invalidates"
  echo "the existing MariaDB volume, whose password is baked in at first start)."
  exit 1
fi

gen() { openssl rand -base64 24 | tr -d '/+=' | cut -c1-24; }

db_pw=$(gen); db_root=$(gen); web_pw=$(gen); api_val=$(gen)
token=$(openssl rand -hex 32)
web_user=${STEVE_WEB_USER:-spero}

umask 077
cat > .env <<ENV
STEVE_DB_PASSWORD=$db_pw
STEVE_DB_ROOT_PASSWORD=$db_root
STEVE_WEB_USER=$web_user
STEVE_WEB_PASSWORD=$web_pw
STEVE_API_VALUE=$api_val
OCPP_GATEWAY_TOKEN=$token
SUPABASE_URL=${SUPABASE_URL:-}
SUPABASE_SERVICE_ROLE_KEY=${SUPABASE_SERVICE_ROLE_KEY:-}
ENV

sed -e "s|__STEVE_DB_PASSWORD__|$db_pw|" \
    -e "s|__STEVE_WEB_USER__|$web_user|" \
    -e "s|__STEVE_WEB_PASSWORD__|$web_pw|" \
    -e "s|__STEVE_API_VALUE__|$api_val|" \
    application-docker.properties.example > application-docker.properties

echo "wrote steve/.env and steve/application-docker.properties (mode 600)"
echo "the web interface user is '$web_user'; read its password out of .env"
