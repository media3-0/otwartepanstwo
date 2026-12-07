#!/usr/bin/env bash
# One-time upgrade of an existing database (docker/data/db) to the Postgres version used by the compose files.
#
# Postgres data directories are tied to their major version, so an instance created by an older
# image (e.g. postgres:10) will not start under postgres:17. This script:
#   1. stops the stack,
#   2. dumps the database with the OLD postgres image,
#   3. moves the old data directory aside (it is kept as a backup, nothing is deleted),
#   4. restores the dump into a fresh directory with the NEW image,
#   5. compares row counts of every table between old and new.
# Afterwards start the stack as usual (scripts/start.prod.sh -d).
#
# Usage: scripts/upgrade-postgres.sh            (reads POSTGRES_* from .env like the other prod scripts)

set -euo pipefail

# shellcheck source-path=SCRIPTDIR source=_prod-compose.sh
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/_prod-compose.sh"

NEW_VERSION=17
DATA_DIR="$PWD/docker/data/db"
STAMP="$(date +%Y%m%d-%H%M%S)"
WORK_DIR="$PWD/docker/data/pg-upgrade-$STAMP"
OLD_CONTAINER="op-pg-upgrade-old-$STAMP"
NEW_CONTAINER="op-pg-upgrade-new-$STAMP"
NETWORK="op-pg-upgrade-$STAMP"
BACKUP_DIR=""
FINISHED=0

: "${POSTGRES_USER:?set POSTGRES_USER (in .env)}"
: "${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD (in .env)}"
: "${POSTGRES_DB:?set POSTGRES_DB (in .env)}"

if [ ! -f "$DATA_DIR/PG_VERSION" ]; then
  echo "No existing database in $DATA_DIR - nothing to upgrade (a fresh one is created on first start)."
  exit 0
fi

OLD_VERSION="$(tr -d '[:space:]' < "$DATA_DIR/PG_VERSION")"
if [ "$OLD_VERSION" = "$NEW_VERSION" ]; then
  echo "Database in $DATA_DIR is already Postgres $NEW_VERSION - nothing to do."
  exit 0
fi

echo "Upgrading Postgres $OLD_VERSION -> $NEW_VERSION ($DATA_DIR)"

cleanup() {
  docker rm -f "$OLD_CONTAINER" "$NEW_CONTAINER" >/dev/null 2>&1 || true
  docker network rm "$NETWORK" >/dev/null 2>&1 || true
  # any failure after the old directory was moved aside puts it back, so the stack starts as before
  if [ "$FINISHED" != 1 ] && [ -n "$BACKUP_DIR" ] && [ -d "$BACKUP_DIR" ]; then
    echo "Upgrade failed - restoring the old data directory." >&2
    rm -rf "$DATA_DIR" 2>/dev/null || docker run --rm -v "$(dirname "$DATA_DIR"):/d" alpine rm -rf "/d/$(basename "$DATA_DIR")"
    mv "$BACKUP_DIR" "$DATA_DIR"
  fi
}
trap cleanup EXIT

wait_ready() {
  local container="$1"
  for _ in $(seq 1 60); do
    # the official image restarts the server once after first-run init, so require two healthy checks
    if docker exec "$container" pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
      sleep 2
      if docker exec "$container" pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
        return 0
      fi
    fi
    sleep 2
  done
  echo "Postgres in $container did not become ready" >&2
  docker logs --tail 30 "$container" >&2
  exit 1
}

count_rows() {
  local container="$1"
  docker exec -e PGPASSWORD="$POSTGRES_PASSWORD" "$container" psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -c "
    SELECT string_agg(format('%s=%s', relname, n), ' ' ORDER BY relname) FROM (
      SELECT c.relname, (xpath('/row/n/text()',
        query_to_xml(format('SELECT count(*) AS n FROM %I.%I', n.nspname, c.relname), false, true, '')))[1]::text AS n
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind = 'r' AND n.nspname = 'public'
    ) t;"
}

echo "1/5 stopping the stack"
prod_compose stop

mkdir -p "$WORK_DIR"

echo "2/5 dumping (server postgres:$OLD_VERSION, pg_dump from postgres:$NEW_VERSION)"
docker network create "$NETWORK" >/dev/null
docker run -d --name "$OLD_CONTAINER" --network "$NETWORK" \
  -e POSTGRES_USER -e POSTGRES_PASSWORD -e POSTGRES_DB \
  -v "$DATA_DIR:/var/lib/postgresql/data" \
  "postgres:$OLD_VERSION" >/dev/null
wait_ready "$OLD_CONTAINER"
OLD_COUNTS="$(count_rows "$OLD_CONTAINER")"
# dump with the newer client (the recommended way across major versions)
docker run --rm --network "$NETWORK" -e PGPASSWORD="$POSTGRES_PASSWORD" -v "$WORK_DIR:/out" "postgres:$NEW_VERSION" \
  pg_dump -h "$OLD_CONTAINER" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /out/db.dump
docker stop "$OLD_CONTAINER" >/dev/null
echo "    dump: $WORK_DIR/db.dump ($(du -h "$WORK_DIR/db.dump" | cut -f1)), rows: $OLD_COUNTS"

echo "3/5 moving the old data directory aside"
mv "$DATA_DIR" "$PWD/docker/data/db-pg$OLD_VERSION-backup-$STAMP"
BACKUP_DIR="$PWD/docker/data/db-pg$OLD_VERSION-backup-$STAMP"
mkdir -p "$DATA_DIR"
echo "    backup: $BACKUP_DIR"

echo "4/5 restoring into postgres:$NEW_VERSION"
docker run -d --name "$NEW_CONTAINER" \
  -e POSTGRES_USER -e POSTGRES_PASSWORD -e POSTGRES_DB \
  -v "$DATA_DIR:/var/lib/postgresql/data" \
  -v "$WORK_DIR/db.dump:/tmp/db.dump:ro" \
  "postgres:$NEW_VERSION" >/dev/null
wait_ready "$NEW_CONTAINER"
docker exec "$NEW_CONTAINER" pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --exit-on-error /tmp/db.dump
docker exec "$NEW_CONTAINER" psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -q -c "ANALYZE;"

echo "5/5 comparing row counts"
NEW_COUNTS="$(count_rows "$NEW_CONTAINER")"
docker stop "$NEW_CONTAINER" >/dev/null

echo "    old: $OLD_COUNTS"
echo "    new: $NEW_COUNTS"
if [ "$OLD_COUNTS" != "$NEW_COUNTS" ]; then
  echo "Row counts differ - NOT switching over." >&2
  exit 1
fi

FINISHED=1

echo
echo "Done: the database now runs on Postgres $NEW_VERSION."
echo "Start the stack: scripts/start.prod.sh -d"
echo "When everything works, the backup can be removed: $BACKUP_DIR and $WORK_DIR"
