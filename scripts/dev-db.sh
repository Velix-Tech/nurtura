#!/usr/bin/env bash
# Local PostgreSQL 18 cluster for development and tests, kept inside the project (.data/pg).
# Uses Postgres.app binaries if present, otherwise whatever pg_ctl is on PATH.
# It never touches any other Postgres data directory. Docker users can use docker-compose.yml instead.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DATA="$ROOT/.data/pg"
PORT="${NURTURA_DB_PORT:-54329}"
BIN="/Applications/Postgres.app/Contents/Versions/latest/bin"
[ -x "$BIN/pg_ctl" ] || BIN="$(dirname "$(command -v pg_ctl)")"

case "${1:-start}" in
  start)
    if [ ! -f "$DATA/PG_VERSION" ]; then
      mkdir -p "$DATA"
      # Local-only cluster: trust auth on loopback is acceptable for dev; never use this config elsewhere.
      "$BIN/initdb" -D "$DATA" -U nurtura_owner --auth-local=trust --auth-host=trust -E UTF8 --locale=C >/dev/null
    fi
    if ! "$BIN/pg_ctl" -D "$DATA" status >/dev/null 2>&1; then
      "$BIN/pg_ctl" -D "$DATA" -l "$DATA/server.log" -o "-p $PORT -k /tmp -c listen_addresses=localhost" -w start >/dev/null
    fi
    for db in nurtura nurtura_test; do
      "$BIN/psql" -h localhost -p "$PORT" -U nurtura_owner -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$db'" | grep -q 1 \
        || "$BIN/createdb" -h localhost -p "$PORT" -U nurtura_owner "$db"
    done
    echo "PostgreSQL running on localhost:$PORT (databases: nurtura, nurtura_test)"
    ;;
  stop)
    "$BIN/pg_ctl" -D "$DATA" -w stop >/dev/null && echo "PostgreSQL stopped"
    ;;
  *)
    echo "usage: $0 start|stop" >&2; exit 1 ;;
esac
