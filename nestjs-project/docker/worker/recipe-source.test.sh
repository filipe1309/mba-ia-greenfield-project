#!/bin/bash
# Static source contract only. Never builds, installs, launches a worker or media.
set -euo pipefail
cd "$(dirname "$0")"
has() { grep -Fq -- "$2" "$1" || { printf 'Missing contract: %s: %s\n' "$1" "$2" >&2; exit 1; }; }
has Dockerfile 'FROM --platform=linux/arm64 node:25.6.0-slim@sha256:06c8c982e598590c074998abf000c67ffb20c17faa675e4b4cff5666b08c4ab0'
has Dockerfile 'USER 1000:1000'
has Dockerfile 'ENTRYPOINT ["/bin/sh", "/usr/local/lib/streamtube-worker/start-disabled.sh"]'
has apt-snapshot.sh 'ffmpeg=7:5.1.9-0+deb12u1'
has apt-snapshot.sh 'libx264-164=2:0.164.3095+gitbaee400-3'
has apt-snapshot.sh 'ca-certificates=20250419~deb12u2'
has apt-snapshot.sh 'PRLIMIT_PACKAGE_PIN'
has apt-snapshot.sh 'PRLIMIT_DEB_SHA256'
has apt-snapshot.sh 'Exact authenticated prlimit supplier pin required'
has apt-snapshot.sh 'dpkg-query -S /usr/bin/prlimit'
has apt-snapshot.sh 'dpkg-deb --fsys-tarfile'
has retain-provenance.sh '/usr/bin/prlimit'
has apt-snapshot.sh '20261129T000000Z'
has apt-snapshot.sh 'bookworm-security'
has apt-snapshot.sh 'signed-by=/usr/share/keyrings/debian-archive-keyring.gpg'
has apt-snapshot.sh 'gpgv --keyring'
has apt-snapshot.sh 'sha256sum -c -'
has apt-snapshot.sh 'Acquire::AllowInsecureRepositories "false"'
has apt-snapshot.sh 'Acquire::AllowWeakRepositories "false"'
has apt-snapshot.sh 'APT::Get::AllowUnauthenticated "false"'
has apt-snapshot.sh '--download-only'
has apt-snapshot.sh '--no-download'
has apt-snapshot.sh '77737fa4b34f2693e982cc9ee35736816c35a7778fc2d326cc1bbf5b301fe1aa'
has apt-snapshot.sh '8484c032e0481c530f85a48ac1dce3d18d55441fce29c3e20b4b9ef7f51e94be'
has apt-snapshot.sh '7890aeb19a94d73e5d9281afa5ca07005804c1fca4f10791f4f2ce0df741b610'
has apt-snapshot.sh '95475856611f971affe2dfaccc85253d1c6bb2fcb1d67c3147b32021cf304b8e'
has retain-provenance.sh 'source-archives.tsv'
has retain-provenance.sh '--print-uris --only-source source'
has retain-provenance.sh 'copyright'
has retain-provenance.sh 'source:Version'
has start-disabled.sh 'exit 78'
if grep -Eq 'trusted=yes|allow-unauthenticated|AllowUnauthenticated "true"|AllowInsecureRepositories "true"|curl .*\|.*sh|npm |node |exec ' apt-snapshot.sh start-disabled.sh; then
  echo 'Unsafe bootstrap or enabled default entrypoint' >&2
  exit 1
fi
if grep -Eq 'COPY .*\.\.|COPY \. |ADD |VOLUME|EXPOSE|HEALTHCHECK|npm |node dist' Dockerfile; then
  echo 'Packaging stage must not include application, host artifacts or runtime advertising' >&2
  exit 1
fi
echo 'Static recipe contract only; no installed closure or runtime qualification.'