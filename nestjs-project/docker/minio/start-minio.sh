#!/bin/sh
set -eu
: "${MINIO_ROOT_USER:?Configure storage access key}"
: "${MINIO_ROOT_PASSWORD:?Configure storage secret key}"
exec /usr/local/bin/minio server /data --address :9000 --console-address :9001
