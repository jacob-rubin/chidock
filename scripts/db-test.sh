#!/usr/bin/env bash
set -euo pipefail

# Keep test roles and schema changes away from the development database.
db=$(docker run --rm -d -p 127.0.0.1::5432 -e POSTGRES_PASSWORD=dev postgis/postgis:18-3.6)
trap 'docker stop "$db" >/dev/null' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
binding=$(docker port "$db" 5432/tcp)
if [[ ! "$binding" =~ ^127\.0\.0\.1:([0-9]+)$ ]]; then
  echo 'Expected a private loopback port for PostGIS.' >&2
  exit 1
fi
export TEST_DATABASE_URL="postgres://postgres:dev@127.0.0.1:${BASH_REMATCH[1]}/postgres"
for attempt in {1..60}; do
  if docker exec "$db" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then
    pnpm test:integration
    exit 0
  fi
  sleep 1
done
echo 'PostGIS did not become ready in time.' >&2
exit 1
