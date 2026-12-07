# otwartepanstwo

## env

Some keys are required for app to work properly:

```
POSTGRES_PASSWORD=... # password to be used for postgres DB
POSTGRES_USER=...     # user to be used for postgres DB
POSTGRES_DB=...       # name to be used for postgres DB

AUTH0_DOMAIN=...      # auth0 domain without "https://"
AUTH0_CLIENTID=...    # client id for auth0
AUTH0_REDIRECT=...    # redirect (callback) for auth0

MAILGUN_API_KEY=...   # api key for mailgun
MAILGUN_DOMAIN=...    # domain for mailgun

ADMIN_EMAILS=...      # comma-separated emails with admin access (admin panel, writing articles, image uploads)
```

Optional keys:

```
DOMAIN=...            # public domain; enables HTTPS via Caddy (see "custom domain + HTTPS")
HTTP_BIND=...         # host port for plain HTTP when DOMAIN is empty (default 80)
MAIN_URL=...          # base url for links in subscription emails (default https://$DOMAIN)
AUTH0_REDIRECT=...    # default: <current origin>/callback
MAILGUN_HOST=...      # default api.eu.mailgun.net
MAIL_FROM=...         # default noreply@$MAILGUN_DOMAIN
COURTS_URL=...        # courts link in the header, "off" hides it
```

All keys are listed in `.env.example`. Copy it to `PROJECT_ROOT/.env` — the prod scripts load it automatically (you can also `export` the keys in the shell).

## dev setup

1. `yarn install`
2. `yarn run build:dev` or `./scripts/build.dev.sh`

## dev run

1. `yarn run start:dev` or `./scripts/start.dev.sh`
2. `open http://localhost:8080`

## crawlers

For development, list of active crawlers (comma-separated file names) and the scope can be limited:

```bash
DEV_CRAWLERS="abw.js,cba.js" CRAWLER_MAX_YEARS=1 CRAWLER_MAX_PER_YEAR=3 ./scripts/start.dev.sh
```

In production the fetcher runs once a day at midnight (Europe/Warsaw). The image is
`node:24-bookworm-slim` with `poppler-utils` (pdftotext). Without `MAILGUN_API_KEY`/`MAILGUN_DOMAIN`
crawling still works; subscription emails are skipped with a warning.

Chromium is not installed: the active crawlers use plain HTTP/JSON/HTML. The dormant bulletin and
regional crawlers (`fetcher/src/crawlers-bulletin`, `crawlers-regional`, commented out in
`fetcher/src/index.js`) still use Puppeteer, which is no longer a dependency — re-enabling them needs
`yarn add puppeteer` in `fetcher/` and Chromium in the image (`apt-get install chromium`, then
`PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium`), or a migration off Puppeteer like the other crawlers.

Subscription emails go through the Mailgun HTTP API (plain `fetch`, no SDK). Each user gets one email
listing the subscriptions with new documents; a subscription with both a phrase and a source matches
the phrase within that source, like the search page it was created from.

## prod run
1. setup Docker with Docker Compose v2.24+ on your prod machine
2. `cp .env.example .env` and fill it in
3. run `./scripts/build.prod.sh`
4. run `./scripts/start.prod.sh -d` (drop `-d` to stay attached)
5. after updates, please stop docker (`./scripts/stop.prod.sh`), and run again from step 3.
6. check the running stack: `./scripts/smoke-test.sh http://localhost` (the same check runs in CI)

All services run on Node 24 (`node:24-bookworm-slim`), the database on Postgres 17.
`ADMIN_EMAILS` is enforced by the API as well: only those accounts can write articles and upload images.

### upgrading an existing installation (Postgres 10 → 17)

Installations created before December 2026 keep a Postgres 10 data directory in `docker/data/db`,
which Postgres 17 cannot open. Migrate it once, after pulling the new code:

```bash
./scripts/upgrade-postgres.sh   # stops the stack, dumps, restores into 17, compares row counts
./scripts/build.prod.sh
./scripts/start.prod.sh -d
```

The old directory is kept as `docker/data/db-pg10-backup-<date>` (plus the dump in
`docker/data/pg-upgrade-<date>/`); remove both once everything works. If anything fails the script
puts the old directory back, so the previous version can still be started.

Only the web entrypoint is published on the host (port 80, or 80/443 with HTTPS). Postgres listens on
`127.0.0.1:5432` only; frontend, api and public-api are reachable just through nginx.

## lint

Root `package.json` holds the shared tooling (ESLint 9 flat config in `eslint.config.js`,
Prettier 3, husky + lint-staged pre-commit hook):

```bash
yarn install        # also installs the pre-commit hook
yarn lint           # ESLint over api, public-api, fetcher, frontend/src
yarn format         # Prettier
```

## CI

`.github/workflows/ci.yml` runs on every pull request and push to `master`: it validates the compose
files and the Caddyfile, runs ShellCheck on the scripts and ESLint on the code, builds all images, starts the prod stack and
runs `scripts/smoke-test.sh` against it.

## custom domain + HTTPS

The app runs at the root of any domain (sub-paths like `example.org/otwartepanstwo/` are not supported).

1. Point the domain's DNS (A/AAAA) at the server and open ports 80 and 443.
2. Set `DOMAIN=example.org` in `.env` (several names: `DOMAIN="example.org, www.example.org"`).
3. In the Auth0 application settings add `https://example.org/callback` to *Allowed Callback URLs* and
   `https://example.org` to *Allowed Logout URLs* and *Allowed Web Origins*.
4. Make sure `MAILGUN_DOMAIN` (or `MAIL_FROM`) matches a domain verified in Mailgun.
5. Build and start as above. With `DOMAIN` set, the scripts add `docker/docker-compose.https.yml`:
   Caddy gets a Let's Encrypt certificate, redirects HTTP to HTTPS and proxies to nginx.
   Certificates are stored in `docker/data/caddy/`.

Without `DOMAIN` the stack serves plain HTTP on `HTTP_BIND` — use that when another reverse proxy
(Traefik, Cloudflare, an existing nginx) already terminates TLS, e.g. `HTTP_BIND=127.0.0.1:8080`.

Because the Auth0 callback follows the current origin, the same frontend build works under any domain;
`AUTH0_REDIRECT` and `COURTS_URL` are only needed to override the defaults (both are baked in at build time).
