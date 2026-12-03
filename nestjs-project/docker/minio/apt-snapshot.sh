#!/bin/bash
set -euo pipefail

stage=${1:?builder or runtime required}
test "$(dpkg --print-architecture)" = arm64
mkdir -p /build/apt-provenance
# The pinned base has a Debian keyring, but no CA bundle. Initial HTTP
# acquisition is still authenticated by apt's InRelease/Packages/deb chain.
# TLS is used once the authenticated ca-certificates package is installed.
rm -f /etc/apt/sources.list.d/debian.sources /etc/apt/apt.conf.d/docker-clean
printf '%s\n' 'deb [check-valid-until=no signed-by=/usr/share/keyrings/debian-archive-keyring.gpg] http://snapshot.debian.org/archive/debian/20261129T000000Z bookworm main' > /etc/apt/sources.list
apt-get -o Acquire::Retries=0 -o Acquire::http::Timeout=30 update
gpgv --keyring /usr/share/keyrings/debian-archive-keyring.gpg \
  --output /build/apt-provenance/Release /var/lib/apt/lists/*_InRelease
cp /var/lib/apt/lists/*_InRelease /build/apt-provenance/
cp /usr/share/keyrings/debian-archive-keyring.gpg /build/apt-provenance/
/usr/lib/apt/apt-helper cat-file /var/lib/apt/lists/*_Packages* > /build/apt-provenance/Packages
index_hash=$(awk '/^SHA256:/ {sha=1; next} /^[A-Z]/ {sha=0} sha && $3 == "main/binary-arm64/Packages" {print $1}' /build/apt-provenance/Release)
test -n "$index_hash"
printf '%s  %s\n' "$index_hash" /build/apt-provenance/Packages | sha256sum -c -
sha256sum /build/apt-provenance/debian-archive-keyring.gpg > /build/apt-provenance/keyring-sha256.txt

packages=(curl=7.88.1-10+deb12u15 ca-certificates=20230311+deb12u1 debian-archive-keyring=2023.3+deb12u2)
if [[ "$stage" = builder ]]; then
  packages+=(gcc-12=12.2.0-14+deb12u1 binutils=2.40-2 libc6-dev=2.36-9+deb12u14 make=4.3-4.1 pkgconf=1.8.1-1 xz-utils=5.4.1-1+deb12u1 gnupg=2.2.40-1.1+deb12u2)
elif [[ "$stage" != runtime ]]; then
  echo 'Unknown stage' >&2
  exit 1
fi
DEBIAN_FRONTEND=noninteractive apt-get --no-install-recommends -y install "${packages[@]}"
dpkg-query -W -f='${Package}\t${Version}\t${Architecture}\n' | LC_ALL=C sort > /build/apt-provenance/packages.tsv
sha256sum /var/cache/apt/archives/*.deb | LC_ALL=C sort > /build/apt-provenance/deb-sha256.txt
for archive in /var/cache/apt/archives/*.deb; do
  package=$(dpkg-deb -f "$archive" Package)
  version=$(dpkg-deb -f "$archive" Version)
  expected=$(apt-cache show "$package=$version" | awk '/^SHA256:/ {print $2}' | LC_ALL=C sort -u)
  test -n "$expected"
  printf '%s  %s\n' "$expected" "$archive" | sha256sum -c -
  apt-cache show "$package=$version"
done > /build/apt-provenance/deb-index-records.txt
sha256sum /var/lib/apt/lists/*_InRelease > /build/apt-provenance/inrelease-sha256.txt
printf '%s\n' 'deb [check-valid-until=no signed-by=/usr/share/keyrings/debian-archive-keyring.gpg] https://snapshot.debian.org/archive/debian/20261129T000000Z bookworm main' > /etc/apt/sources.list
rm -f /var/cache/apt/archives/*.deb
rm -rf /var/lib/apt/lists/*
