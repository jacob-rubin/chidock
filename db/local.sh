#!/bin/sh
set -eu

IMAGE=postgis/postgis:18-3.6
NAME=chidock-db

case "${1:-}" in
  up)
    if ! docker inspect "$NAME" >/dev/null 2>&1; then
      docker run -d --name "$NAME" -p 127.0.0.1:5432:5432 -e POSTGRES_PASSWORD=dev "$IMAGE"
    else
      docker start "$NAME" >/dev/null
    fi
    retries=60
    until docker exec "$NAME" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do
      retries=$((retries - 1))
      if [ "$retries" -eq 0 ]; then
        echo 'Local PostgreSQL did not become ready' >&2
        exit 1
      fi
      sleep 1
    done
    docker exec -i "$NAME" psql -v ON_ERROR_STOP=1 -U postgres <<'SQL'
SELECT 'CREATE DATABASE chidock' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'chidock')\gexec
SELECT 'CREATE ROLE chidock_api LOGIN PASSWORD ''dev''' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'chidock_api')\gexec
SELECT 'CREATE ROLE chidock_refresh LOGIN PASSWORD ''dev''' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'chidock_refresh')\gexec
SQL
    docker exec -i "$NAME" psql -v ON_ERROR_STOP=1 -U postgres -d chidock \
      -v api_user=chidock_api -v refresh_user=chidock_refresh < db/schema.sql
    ;;
  down)
    docker rm -f "$NAME"
    ;;
  psql)
    docker exec -it "$NAME" psql -U postgres -d chidock
    ;;
  *)
    echo "usage: sh db/local.sh up|down|psql" >&2
    exit 2
    ;;
esac
