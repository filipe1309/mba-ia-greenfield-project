#!/bin/bash
set -euo pipefail
test "$(id -u)" = 1000
for mount in /data /scratch /fixtures; do
  file=$(mktemp "$mount/.phase03-mount-probe.XXXXXX")
  trap 'rm -f "$file"' EXIT
  printf '%s' phase03-probe > "$file"
  dd if=/dev/zero of="$file" bs=1 count=1 seek=4095 conv=notrunc status=none
  test "$(stat -c '%s' "$file")" = 4096
  test "$(dd if="$file" bs=1 count=13 status=none)" = phase03-probe
  printf 'MOUNT=%s UID=%s DEVICE=%s SEEK=OK\n' "$mount" "$(id -u)" "$(stat -c '%d' "$mount")"
  df -PB1 "$mount"
  rm -f "$file"
  trap - EXIT
done
