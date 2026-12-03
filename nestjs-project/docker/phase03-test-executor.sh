#!/bin/sh
set -eu
test "$(id -u)" = 1000
test "$NODE_ENV" = test
test "$DB_HOST" = db
test "$DB_NAME" = streamtube_test_phase03_preflight_20261129
test "$DB_DATABASE" = "$DB_NAME"
test "$(cat /sys/fs/cgroup/memory.max)" = 2147483648
test "$(cat /sys/fs/cgroup/cpu.max)" = '200000 100000'
printf 'SI0312_EXECUTOR uid=%s memory=%s cpu=%s DB=%s\n' "$(id -u)" "$(cat /sys/fs/cgroup/memory.max)" "$(cat /sys/fs/cgroup/cpu.max)" "$DB_NAME"
# Measurements and ledger admission remain inside the existing integration
# harnesses, before fixture/media I/O. This runner never creates media files.
for path in "$SI0341_STORAGE_PATH" "$SI0341_SCRATCH_PATH" "$SI0341_FIXTURES_PATH" "$SI0341_VM_PATH"; do
  test -d "$path"
  stat -c 'PREFLIGHT path=%n uid=%u device=%d' "$path"
  stat -f -c 'F0 blocks_available=%a block_size=%S' "$path"
done
case "${1:-affected}" in
  affected)
    npm run migration:run
    npm run test:phase03:discover -- --expect src/videos/upload-creation.service.integration-spec.ts --expect src/processing/upload-admission.service.integration-spec.ts --expect src/storage/storage.service.integration-spec.ts
    npm test -- --runInBand --testPathPatterns='videos|processing|storage|database/migrations.integration-spec'
    ;;
  full)
    printf 'SI0312_ENV '; node -p 'JSON.stringify({node:process.version,nodeOptions:process.env.NODE_OPTIONS??null,uvThreadpool:process.env.UV_THREADPOOL_SIZE??null})'
    cat /sys/fs/cgroup/cpu.stat /sys/fs/cgroup/memory.events
    npm run migration:run
    npm run test:phase03:discover -- --expect src/videos/upload-creation.service.integration-spec.ts --expect src/processing/upload-admission.service.integration-spec.ts --expect src/storage/storage.service.integration-spec.ts
    full_ret=0; npm test -- --runInBand || full_ret=$?
    e2e_ret=0; npm run test:e2e -- --runInBand || e2e_ret=$?
    type_ret=0; npx tsc --noEmit || type_ret=$?
    lint_ret=0; npm run lint || lint_ret=$?
    build_ret=0; npm run build || build_ret=$?
    printf 'SI0312_RESULTS full=%s e2e=%s tsc=%s lint=%s build=%s\n' "$full_ret" "$e2e_ret" "$type_ret" "$lint_ret" "$build_ret"
    cat /sys/fs/cgroup/cpu.stat /sys/fs/cgroup/memory.events
    test "$full_ret$e2e_ret$type_ret$lint_ret$build_ret" = 00000
    ;;
  command) shift; exec "$@" ;;
  *) echo 'Expected affected, full or command' >&2; exit 2 ;;
esac