#!/bin/bash
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd -P)
docker=/usr/local/bin/docker
export PHASE03_MINIO_DATA_HOST_DIR=${PHASE03_MINIO_DATA_HOST_DIR:-$repo/data/minio}
export PHASE03_WORKER_SCRATCH_HOST_DIR=${PHASE03_WORKER_SCRATCH_HOST_DIR:-$repo/data/scratch}
export PHASE03_TEST_FIXTURES_HOST_DIR=${PHASE03_TEST_FIXTURES_HOST_DIR:-$repo/data/fixtures}
# Refuse another executor/Jest against the shared DB/bucket, not a blind retry.
containers=$("$docker" ps -q --filter label=com.docker.compose.project=nestjs-project)
for container in $containers; do
  processes=$("$docker" top "$container" -eo pid,ppid,args)
  if printf '%s\n' "$processes" | grep -Eq '([/]jest|jest-worker|ts-node.*migration|phase03-test-executor.sh)'; then
    echo 'Shared infrastructure already has a test/migration executor' >&2
    exit 1
  fi
done
# Existing-only preflight, including previous mounts and UID1000 seek proof.
# Inspect competing processes BEFORE even the bounded probe writes.
bash "$repo/nestjs-project/docker/minio/preflight-mounts.sh"
container=$("$docker" compose -f "$repo/nestjs-project/compose.yaml" -f "$repo/nestjs-project/compose.phase03.bind.yaml" -f "$repo/nestjs-project/compose.phase03.test-executor.yaml" --profile phase03-tools run -d -T --no-deps --name streamtube-si0312-executor phase03-test-executor "$@")
# Keep the finite executor until its exit has been inspected, then remove only
# this invocation's container. No server, other workload or volume is stopped.
"$docker" inspect --format 'SI0312_INSPECT cpu={{.HostConfig.NanoCpus}} memory={{.HostConfig.Memory}} user={{.Config.User}} network={{.HostConfig.NetworkMode}}' "$container"
"$docker" logs --follow "$container"
exit_code=$("$docker" wait "$container")
"$docker" inspect --format 'SI0312_EXIT code={{.State.ExitCode}} oom={{.State.OOMKilled}}' "$container"
"$docker" rm "$container"
exit "$exit_code"