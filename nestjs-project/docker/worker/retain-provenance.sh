#!/bin/bash
set -euo pipefail
export LC_ALL=C TZ=UTC
p=/usr/share/streamtube-worker/provenance
mkdir -p "$p/notices" "$p/sources" "$p/binaries"
dpkg-query -W -f='${Package}\t${Version}\t${Architecture}\t${source:Package}\t${source:Version}\t${db:Status-Status}\n' | sort > "$p/installed-packages.tsv"
test -z "$(awk -F '\t' '$6 != "installed" {print}' "$p/installed-packages.tsv")"
: > "$p/source-urls.tsv"
while IFS=$'\t' read -r package version arch source source_version state; do
  test -n "$source"
  test -n "$source_version"
  notice="/usr/share/doc/$package/copyright"
  # Inherited binary-package notices may be symlinks. Copy the target content.
  test -s "$notice"
  cp -L "$notice" "$p/notices/$package.copyright"
  encoded=${source_version//:/%3A}
  encoded=${encoded//+/%2B}
  printf '%s\t%s\t%s\t%s\n' "$package" "$source" "$source_version" \
    "https://snapshot.debian.org/package/$source/$encoded/" >> "$p/source-urls.tsv"
done < "$p/installed-packages.tsv"
cp -Lr /usr/share/common-licenses "$p/notices/common-licenses"
# Node is upstream software inherited from the pinned OCI base, NOT a dpkg item.
test -s /usr/local/LICENSE
cp /usr/local/LICENSE "$p/notices/node-LICENSE"
printf '%s\n' \
  'node 25.6.0 linux-arm64 inherited; not rebuilt or executed by this recipe' \
  'https://nodejs.org/dist/v25.6.0/node-v25.6.0-linux-arm64.tar.xz' \
  'https://nodejs.org/dist/v25.6.0/node-v25.6.0.tar.xz' \
  'https://nodejs.org/dist/v25.6.0/SHASUMS256.txt.asc' \
  'https://github.com/nodejs/node/tree/v25.6.0' > "$p/node-origin.txt"

# Retain exact corresponding Debian sources, including inherited dpkg packages.
# If an inherited source version is absent from the pinned Sources index, STOP:
# no mutable mirror, newer source, or claim of a complete source bundle is allowed.
cut -f4,5 "$p/installed-packages.tsv" | sort -u > "$p/source-versions.tsv"
while IFS=$'\t' read -r source version; do
  directory="$p/sources/${source}_${version//:/%3A}"
  mkdir -p "$directory"
  (cd "$directory" && apt-get --print-uris --only-source source "$source=$version") > "$directory/acquisition-uris.txt"
  (cd "$directory" && apt-get --download-only --only-source source "$source=$version")
done < "$p/source-versions.tsv"

# Source digests/URIs come from authenticated Sources; apt verifies downloads.
# Keep the full signed index chain AND fetched bytes; record measured hashes too.
find "$p/sources" -type f -print | sort | while IFS= read -r file; do
  hash=$(sha256sum "$file")
  printf '%s\t%s\n' "${hash%% *}" "${file#"$p/"}"
done > "$p/source-archives.tsv"
test -s "$p/source-archives.tsv"
sha256sum /usr/bin/ffmpeg /usr/bin/ffprobe /usr/bin/prlimit > "$p/binaries/sha256.txt"
cp /var/lib/dpkg/status "$p/dpkg-status"
cp /usr/local/lib/streamtube-worker/*.sh "$p/"
printf '%s\n' \
  'Build-time package provenance only; no codec, media, worker or admission qualification.' \
  'FFmpeg/x264: consult exact Debian copyright notices and bundled corresponding sources.' \
  'The closure has mixed licenses, not a blanket GPL or nonfree/security certification.' \
  'Node/upstream base software is inherited, not covered by Debian source hashes.' \
  'Release/distribution requires legal review, upstream/base source obligations and final image digest.' \
  'No application code/dependencies, readiness, smoke evidence or final image digest in this recipe.' > "$p/NOTICE"
(cd "$p" && find . -type f ! -name SHA256SUMS -print | sort | while IFS= read -r file; do sha256sum "$file"; done) > "$p/SHA256SUMS"
chmod -R a+rX /usr/share/streamtube-worker