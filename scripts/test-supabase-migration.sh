#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
temp_dir="$(mktemp -d)"
data_dir="$temp_dir/data"
socket_dir="$temp_dir/socket"
port=$((20000 + RANDOM % 20000))

cleanup() {
  pg_ctl -D "$data_dir" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$temp_dir"
}
trap cleanup EXIT

mkdir -p "$socket_dir"
initdb -D "$data_dir" -U postgres --no-locale --encoding=UTF8 --auth-local=trust --auth-host=trust >/dev/null
pg_ctl -D "$data_dir" -o "-F -k $socket_dir -p $port -h ''" -w start >/dev/null

psql_args=(-h "$socket_dir" -p "$port" -U postgres -d postgres -v ON_ERROR_STOP=1)

psql "${psql_args[@]}" -f "$repo_root/scripts/supabase-migration-fixture.sql"
psql "${psql_args[@]}" -f "$repo_root/supabase_setup.sql" >/dev/null
psql "${psql_args[@]}" -f "$repo_root/supabase_setup.sql" >/dev/null
psql "${psql_args[@]}" -f "$repo_root/scripts/supabase-migration-prepare.sql"
psql "${psql_args[@]}" -f "$repo_root/supabase_setup.sql" >/dev/null
psql "${psql_args[@]}" -f "$repo_root/scripts/supabase-migration-assertions.sql"

echo "Supabase vacancy migration regression checks passed."
