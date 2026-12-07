# shellcheck shell=bash
# Shared by scripts/*.prod.sh — not meant to be run directly.
# Loads PROJECT_ROOT/.env (if present), then picks the compose files:
# with DOMAIN set, the HTTPS overlay (Caddy + Let's Encrypt) is added on top of the prod stack.

cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

COMPOSE_FILES=(-f docker/docker-compose.prod.yml)

if [ -n "${DOMAIN:-}" ]; then
  COMPOSE_FILES+=(-f docker/docker-compose.https.yml)
  # links in subscription emails follow the domain unless MAIN_URL is set explicitly
  export MAIN_URL="${MAIN_URL:-https://${DOMAIN%%,*}}"
fi

prod_compose() {
  docker compose "${COMPOSE_FILES[@]}" "$@"
}
