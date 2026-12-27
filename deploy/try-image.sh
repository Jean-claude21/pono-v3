#!/usr/bin/env bash
# Starts the image on an empty database, as a host would, and checks what spec 059 asks (C1 to C3).
set -euo pipefail
image=$1
docker network create pono-try >/dev/null
trap 'docker logs pono-app 2>&1 | tail -40; docker rm -f pono-app pono-db >/dev/null 2>&1; docker network rm pono-try >/dev/null' EXIT
docker run -d --name pono-db --network pono-try -e POSTGRES_PASSWORD=postgres postgres:17 >/dev/null
sql() { docker exec -e PGPASSWORD=postgres pono-db psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U postgres -Atc "$1"; }
for _ in $(seq 30); do sql 'select 1' >/dev/null 2>&1 && break; sleep 1; done
sql "create role pono_app login password 'app' nosuperuser nobypassrls" >/dev/null

docker run -d --name pono-app --network pono-try -p 3000:3000 -e PONO_STAGE=staging \
  -e PONO_DEV_SIGN_IN=1 -e PONO_PUBLIC_URL=http://localhost:3000 \
  -e DATABASE_OWNER_URL=postgres://postgres:postgres@pono-db:5432/postgres \
  -e DATABASE_URL=postgres://pono_app:app@pono-db:5432/postgres "$image" >/dev/null
for _ in $(seq 60); do curl -fsS http://localhost:3000/health >/dev/null 2>&1 && break; sleep 1; done

migrated() { [ "$(sql 'select count(*) > 20 from pono_migrations')" = t ]; }
owns_nothing() { [ "$(sql "select count(*) from pg_tables where tableowner = 'pono_app'")" = 0 ]; }
hidden() { curl -fsSI http://localhost:3000/sign-in | grep -qi 'x-robots-tag: noindex'; }
reaches_database() { docker exec pono-app curl -fsS http://127.0.0.1:8787/health/db | grep -q '"ok"'; }
no_local_sign_in() { curl -fsS http://localhost:3000/auth/providers | grep -q '"providers":\[\]'; }
has_tools() { docker exec pono-app sh -c 'git --version && chromium --version && "$PONO_PG_DUMP_PATH" --version'; }
not_root() { [ "$(docker exec pono-app id -u)" != 0 ]; }
stopped() { [ "$(docker inspect -f '{{.State.Running}}' pono-app)" = false ]; }
check() { if "$2"; then echo "ok   $1"; else echo "FAIL $1"; exit 1; fi; }

check 'migrations applied' migrated
check 'the server owns no table' owns_nothing
check 'out of the search engines' hidden
check 'the API reaches its database' reaches_database
check 'no local sign-in in production' no_local_sign_in
check 'git, a browser and pg_dump' has_tools
check 'not root' not_root
# shellcheck disable=SC2016 -- expanded inside the container
docker exec pono-app sh -c 'for p in /proc/[0-9]*; do tr "\0" " " < "$p/cmdline" 2>/dev/null | grep -q "^[^ ]*node .*src/main.ts" && kill -9 "${p#/proc/}"; done; true' || true
for _ in $(seq 20); do stopped && break; sleep 1; done
check 'the API stopped: the image stops too' stopped
