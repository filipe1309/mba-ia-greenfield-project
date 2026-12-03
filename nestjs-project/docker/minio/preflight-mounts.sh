#!/bin/bash
set -euo pipefail
# Host-only wrapper: no Node/npm/Go/Python. Does not create or migrate paths.
test "$(uname -s)" = Darwin
repo=$(cd "$(dirname "$0")/../.." && pwd -P)
docker=${DOCKER_BIN:-/usr/local/bin/docker}
names=(PHASE03_MINIO_DATA_HOST_DIR PHASE03_WORKER_SCRATCH_HOST_DIR PHASE03_TEST_FIXTURES_HOST_DIR)
paths=''
for name in "${names[@]}"; do
  path=${!name:?Set every mount source explicitly}
  [[ "$path" = /Users/* && -d "$path" ]] || { echo "$name must be an existing directory under /Users" >&2; exit 1; }
  canonical=$(cd "$path" && pwd -P)
  [[ "$canonical" = "$path" ]] || { echo "$name must be canonical, not a symlink path" >&2; exit 1; }
  while IFS= read -r other; do
    [[ -n "$other" ]] || continue
    [[ "$path" != "$other" && "$path" != "$other/"* && "$other" != "$path/"* ]] || { echo 'Mount sources must be distinct and non-overlapping' >&2; exit 1; }
  done <<< "$paths"
  paths+="$path"$'\n'
  printf 'HOST_SOURCE=%s DEVICE_GROUP=%s UID=%s\n' "$path" "$(stat -f '%d' "$path")" "$(stat -f '%u' "$path")"
  df -Pk "$path"
done
project=${COMPOSE_PROJECT_NAME:-$(basename "$repo")}
existing=$("$docker" compose -f "$repo/compose.yaml" ps -a -q minio)
if [[ -n "$existing" ]]; then
  prior=$("$docker" inspect --format '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Type}}|{{.Source}}{{end}}{{end}}' "$existing")
  if [[ "$prior" = bind\|* && "$prior" != "bind|${PHASE03_MINIO_DATA_HOST_DIR}" ]]; then
    echo 'Refusing to hide a previous MinIO bind mount; explicit operator decision required' >&2
    exit 1
  fi
fi
# Listing existing volumes avoids Docker implicitly creating a missing one.
volumes=$("$docker" volume ls --filter "label=com.docker.compose.project=$project" --filter label=com.docker.compose.volume=minio_data --format '{{.Name}}')
while IFS= read -r volume; do
  [[ -n "$volume" ]] || continue
  if ! "$docker" run --rm --read-only --user 0:0 --mount "type=volume,src=$volume,dst=/inherited,readonly,volume-nocopy" --entrypoint /bin/sh streamtube-minio:phase03-local -c 'entries=$(find /inherited -mindepth 1 -print -quit) || exit 1; test -z "$entries"'; then
    echo 'Refusing to mask populated MinIO named-volume data; no automatic migration performed' >&2
    exit 1
  fi
done <<< "$volumes"
"$docker" compose -f "$repo/compose.yaml" -f "$repo/compose.phase03.bind.yaml" --profile phase03-tools run --rm --no-deps phase03-mount-probe
