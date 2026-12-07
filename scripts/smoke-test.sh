#!/usr/bin/env bash
# Quick check of a running stack through the nginx entrypoint.
# Usage: scripts/smoke-test.sh [base-url]   (default http://localhost:${HTTP_BIND:-80})
# Used by CI (.github/workflows/ci.yml); handy after a deploy too.

set -uo pipefail

BASE="${1:-http://localhost:${HTTP_BIND:-80}}"
FAILED=0

# wait until nginx and the APIs answer (the apis wait for postgres first)
for _ in $(seq 1 60); do
  if curl -fsS -o /dev/null "$BASE/api/health-check" && curl -fsS -o /dev/null "$BASE/public-api/v1/sources"; then
    break
  fi
  sleep 3
done

# check <expected status> <path> [grep pattern for the body]
check() {
  local expected="$1" path="$2" pattern="${3:-}" body status
  body="$(mktemp)"
  status="$(curl -s -o "$body" -w '%{http_code}' "$BASE$path")"
  if [ "$status" != "$expected" ]; then
    echo "FAIL $path: HTTP $status (expected $expected)"
    head -c 300 "$body"
    echo
    FAILED=1
  elif [ -n "$pattern" ] && ! grep -q "$pattern" "$body"; then
    echo "FAIL $path: body does not match '$pattern'"
    head -c 300 "$body"
    echo
    FAILED=1
  else
    echo "ok   $path ($status)"
  fi
  rm -f "$body"
}

check 200 / '<div id="app">'
check 200 /documents/general '<div id="app">'
check 200 /bundle.js
check 200 /pdf.worker.min.mjs
check 200 /health-check
check 200 /api/health-check ok
check 200 /api/general/source-names '^\['
check 200 '/api/general/documents/?page=1&perPage=5&sortBy=date&sortDirection=DESC' '"totalPages"'
check 200 '/api/general/documents/?sortBy=not_a_column&perPage=1000000' '"totalPages"'
check 200 /api/articles/ '^\['
check 200 /public-api/v1/sources '^\['
check 200 '/public-api/v1/documents/?type=x&perPage=1&sortBy=title' '"totalPages"'
check 200 /public-api/docs/ swagger
# writes must never be open without a token (503 without Auth0 config, 401 with it)
for path in /api/upload /api/articles; do
  status="$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE$path")"
  if [ "$status" = 401 ] || [ "$status" = 503 ]; then
    echo "ok   POST $path rejected ($status)"
  else
    echo "FAIL POST $path: HTTP $status (expected 401 or 503)"
    FAILED=1
  fi
done

if [ "$FAILED" = 1 ]; then
  echo "smoke test FAILED"
  exit 1
fi
echo "smoke test passed"
