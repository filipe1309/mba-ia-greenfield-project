#!/bin/bash
# Runs only in the future disposable image build, never against a host/runtime.
set -euo pipefail
export LC_ALL=C TZ=UTC DEBIAN_FRONTEND=noninteractive
# No exact supplier/version/hash exists in the cached signed research. Require
# reviewed authenticated snapshot evidence; never infer a distro package pin.
: "${PRLIMIT_PACKAGE_PIN:?Exact authenticated prlimit supplier pin required}"
: "${PRLIMIT_DEB_SHA256:?Exact authenticated prlimit DEB SHA256 required}"
[[ "$PRLIMIT_PACKAGE_PIN" =~ ^[a-z0-9][a-z0-9+.-]*=[a-zA-Z0-9.+:~_-]+$ ]]
[[ "$PRLIMIT_DEB_SHA256" =~ ^[0-9a-f]{64}$ ]]
prlimit_package=${PRLIMIT_PACKAGE_PIN%%=*}
test "$(id -u)" = 0
test "$(dpkg --print-architecture)" = arm64
. /etc/os-release
test "$ID" = debian
test "$VERSION_CODENAME" = bookworm
test "$(id -u node)" = 1000
test "$(id -g node)" = 1000

p=/usr/share/streamtube-worker/provenance
mkdir -p "$p/apt" "$p/debs"
test -z "$(find /var/cache/apt/archives -maxdepth 1 -name '*.deb' -print -quit)"
dpkg-query -W -f='${Package}\t${Version}\t${Architecture}\n' | sort > "$p/base-packages.tsv"
printf '%s  %s\n' 506b815cbb32d9b6066b4a2aa524071e071761e7e7f68c3ac74f3061ba852017 \
  /usr/share/keyrings/debian-archive-keyring.gpg | sha256sum -c -
cp /usr/share/keyrings/debian-archive-keyring.gpg "$p/apt/"

# Remove every inherited repository/config to exclude mobile mirrors and hooks.
# This affects this new image layer only, never the existing MinIO recipe/image.
rm -f /etc/apt/sources.list /etc/apt/sources.list.d/* /etc/apt/apt.conf
rm -f /etc/apt/apt.conf.d/*
rm -rf /var/lib/apt/lists/*
cat > /etc/apt/apt.conf.d/99-worker-snapshot <<'EOF'
Acquire::Retries "0";
Acquire::http::Timeout "30";
Acquire::https::Timeout "30";
Acquire::Languages "none";
Acquire::AllowInsecureRepositories "false";
Acquire::AllowWeakRepositories "false";
Acquire::AllowDowngradeToInsecureRepositories "false";
Acquire::https::Verify-Peer "true";
Acquire::https::Verify-Host "true";
APT::Get::AllowUnauthenticated "false";
APT::Keep-Downloaded-Packages "true";
Binary::apt::APT::Keep-Downloaded-Packages "true";
EOF
sources() {
  local scheme=$1
  local archive suite kind
  : > /etc/apt/sources.list
  for archive in debian debian-security; do
    suite=bookworm
    if [[ "$archive" = debian-security ]]; then suite=bookworm-security; fi
    for kind in deb deb-src; do
      printf '%s [check-valid-until=no signed-by=/usr/share/keyrings/debian-archive-keyring.gpg] %s://snapshot.debian.org/archive/%s/20261129T000000Z %s main\n' \
        "$kind" "$scheme" "$archive" "$suite" >> /etc/apt/sources.list
    done
  done
}
sources http
# No CA in base: HTTP bootstraps through signed InRelease -> index -> deb hashes.
# Expiry exception is scoped to these four immutable snapshot entries only.
apt-get update

verify_index() {
  local archive=$1 suite=$2 expected=$3
  local prefix="/var/lib/apt/lists/snapshot.debian.org_archive_${archive}_20261129T000000Z_dists_${suite}"
  local dest="$p/apt/$archive" type index path hash size
  mkdir -p "$dest"
  printf '%s  %s\n' "$expected" "${prefix}_InRelease" | sha256sum -c -
  cp "${prefix}_InRelease" "$dest/InRelease"
  gpgv --keyring "$p/apt/debian-archive-keyring.gpg" --output "$dest/Release" "$dest/InRelease"
  for type in Packages Sources; do
    path=main/binary-arm64/Packages
    index="${prefix}_main_binary-arm64_Packages"
    if [[ "$type" = Sources ]]; then path=main/source/Sources; index="${prefix}_main_source_Sources"; fi
    local matches=("$index"*)
    test "${#matches[@]}" = 1
    /usr/lib/apt/apt-helper cat-file "${matches[0]}" > "$dest/$type"
    hash=$(awk -v path="$path" '/^SHA256:/ {sha=1; next} /^[^ ]/ {sha=0} sha && $3 == path {print $1}' "$dest/Release")
    size=$(awk -v path="$path" '/^SHA256:/ {sha=1; next} /^[^ ]/ {sha=0} sha && $3 == path {print $2}' "$dest/Release")
    [[ "$hash" =~ ^[0-9a-f]{64}$ ]]
    [[ "$size" =~ ^[0-9]+$ ]]
    test "$(wc -c < "$dest/$type" | tr -d ' ')" = "$size"
    printf '%s  %s\n' "$hash" "$dest/$type" | sha256sum -c -
  done
}
verify_index debian bookworm 77737fa4b34f2693e982cc9ee35736816c35a7778fc2d326cc1bbf5b301fe1aa
verify_index debian-security bookworm-security 8484c032e0481c530f85a48ac1dce3d18d55441fce29c3e20b4b9ef7f51e94be

roots=(ffmpeg=7:5.1.9-0+deb12u1 libx264-164=2:0.164.3095+gitbaee400-3 ca-certificates=20250419~deb12u2)
roots+=("$PRLIMIT_PACKAGE_PIN")
printf '%s\n' "${roots[@]}" > "$p/roots.txt"
apt-get --simulate --no-install-recommends --no-remove install "${roots[@]}" > "$p/apt-simulation.txt"
# The researched base requires additions only. Drift must be reviewed, not upgraded.
if grep -Eq '^(Remv |Inst [^ ]+ \[)' "$p/apt-simulation.txt"; then
  echo 'Unexpected base removal/upgrade; refusing packaging' >&2; exit 1
fi
apt-get --download-only --reinstall --no-install-recommends --no-remove -y install "${roots[@]}"
archives=(/var/cache/apt/archives/*.deb)
test -f "${archives[0]}"
prlimit_verified=0
for deb in "${archives[@]}"; do
  package=$(dpkg-deb -f "$deb" Package)
  version=$(dpkg-deb -f "$deb" Version)
  arch=$(dpkg-deb -f "$deb" Architecture)
  [[ "$arch" = arm64 || "$arch" = all ]]
  record="$p/debs/${package}_${arch}.record"
  apt-cache show "$package:$arch=$version" > "$record"
  expected=$(awk '/^SHA256:/ {print $2}' "$record" | sort -u)
  [[ "$expected" =~ ^[0-9a-f]{64}$ ]]
  printf '%s  %s\n' "$expected" "$deb" | sha256sum -c -
  if [[ "$package" = "$prlimit_package" ]]; then
    test "$package=$version" = "$PRLIMIT_PACKAGE_PIN"
    test "$arch" = arm64
    printf '%s  %s\n' "$PRLIMIT_DEB_SHA256" "$deb" | sha256sum -c -
    dpkg-deb --fsys-tarfile "$deb" | tar -tf - > "$p/prlimit-package-files.txt"
    grep -Fxq './usr/bin/prlimit' "$p/prlimit-package-files.txt"
    prlimit_verified=1
  fi
  if [[ "$package" = ffmpeg ]]; then
    printf '%s  %s\n' 7890aeb19a94d73e5d9281afa5ca07005804c1fca4f10791f4f2ce0df741b610 "$deb" | sha256sum -c -
  elif [[ "$package" = libx264-164 ]]; then
    printf '%s  %s\n' 95475856611f971affe2dfaccc85253d1c6bb2fcb1d67c3147b32021cf304b8e "$deb" | sha256sum -c -
  fi
  printf '%s\t%s\t%s\t%s\t%s\n' "$package" "$version" "$arch" "$expected" "$(basename "$deb")" >> "$p/deb-sha256.tsv"
done
test "$prlimit_verified" = 1
# Install only the archives just authenticated, with no network fallback.
apt-get --no-download --reinstall --no-install-recommends --no-remove -y install "${roots[@]}"
for root in "${roots[@]}"; do
  test "$(dpkg-query -W -f='${Version}' "${root%%=*}")" = "${root#*=}"
done
test -x /usr/bin/prlimit
test ! -L /usr/bin/prlimit
test "$(dpkg-query -S /usr/bin/prlimit)" = "$prlimit_package: /usr/bin/prlimit"
printf '%s\t%s\n' "$PRLIMIT_PACKAGE_PIN" "$PRLIMIT_DEB_SHA256" > "$p/prlimit-supplier.tsv"
for library in libavcodec59 libavdevice59 libavfilter8 libavformat59 libavutil57 libpostproc56 libswresample4 libswscale6; do
  test "$(dpkg-query -W -f='${Version}' "$library")" = 7:5.1.9-0+deb12u1
done
test "$(dpkg-query -W -f='${Version}' libsdl2-2.0-0)" = 2.26.5+dfsg-1
sources https
cp /etc/apt/sources.list "$p/apt/sources.list"
cp /etc/apt/apt.conf.d/99-worker-snapshot "$p/apt/apt.conf"
bash /usr/local/lib/streamtube-worker/retain-provenance.sh
# Keep provenance/notices/source archives, not duplicate binary download cache.
rm -f /var/cache/apt/archives/*.deb
rm -rf /var/lib/apt/lists/*