#!/bin/bash
set -euo pipefail

test "$(uname -m)" = aarch64
mkdir -p /out/source /out/provenance /build/minio
cp -a /build/apt-provenance /out/provenance/builder-apt
curl --fail --show-error --location --proto '=https' --tlsv1.2 --connect-timeout 30 --max-time 600 \
  https://dl.google.com/go/go1.24.8.linux-arm64.tar.gz -o /build/go.tar.gz
echo '38ac33b4cfa41e8a32132de7a87c6db49277ab5c0de1412512484db1ed77637e  /build/go.tar.gz' | sha256sum -c -
tar -xzf /build/go.tar.gz -C /usr/local
export PATH="$GOROOT/bin:$PATH"
test "$(go version)" = 'go version go1.24.8 linux/arm64'
go version > /out/provenance/go-version.txt
curl --fail --show-error --location --proto '=https' --tlsv1.2 --connect-timeout 30 --max-time 600 \
  https://codeload.github.com/minio/minio/tar.gz/9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a -o /out/source/minio.tar.gz
echo '45521908307306e925c98d629e1c17d78c8b72b6ee242b1bfb1409f7d8ee5841  /out/source/minio.tar.gz' | sha256sum -c -
tar -xzf /out/source/minio.tar.gz --strip-components=1 -C /build/minio
cd /build/minio
printf '%s\n' \
  '673f06144e90bc045f0a20050d2874c52e551be5bfbd70dff6e76b66da0db702  go.mod' \
  '86e062349c7abdce0465561bb409d410a95b00b0969ba05d5fb5f2e3550a5cd4  go.sum' > /out/provenance/module-inputs.sha256
sha256sum -c /out/provenance/module-inputs.sha256
go env > /out/provenance/go-env.txt
go mod download -json > /out/provenance/modules.json
go mod verify
sha256sum -c /out/provenance/module-inputs.sha256
ldflags='-s -w -X github.com/minio/minio/cmd.Version=2025-10-15T17:29:55Z -X github.com/minio/minio/cmd.CopyrightYear=2025 -X github.com/minio/minio/cmd.ReleaseTag=RELEASE.2025-10-15T17-29-55Z -X github.com/minio/minio/cmd.CommitID=9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a -X github.com/minio/minio/cmd.ShortCommitID=9e49d5e7a648 -X github.com/minio/minio/cmd.GOPATH=/build/gopath -X github.com/minio/minio/cmd.GOROOT=/usr/local/go'
printf '%s\n' "$ldflags" > /out/provenance/ldflags.txt
go build -p 2 -mod=readonly -trimpath -buildvcs=false -tags kqueue -ldflags "$ldflags" -o /out/minio .
sha256sum -c /out/provenance/module-inputs.sha256
go version -m /out/minio > /out/provenance/minio-buildinfo.txt
sha256sum /out/minio > /out/provenance/minio.sha256
cp go.mod go.sum LICENSE COMPLIANCE.md /out/source/
/out/minio --version > /out/provenance/minio-version.txt
# No mutable dependency cache is baked into this layer; input manifests remain.
rm -rf /build/gopath /build/go-cache /build/minio /build/go.tar.gz /usr/local/go
