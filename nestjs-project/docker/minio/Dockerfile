FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e AS builder

SHELL ["/bin/bash", "-euxo", "pipefail", "-c"]
COPY apt-snapshot.sh build-minio.sh /build/
RUN bash /build/apt-snapshot.sh builder
ENV GOROOT=/usr/local/go GOPATH=/build/gopath GOCACHE=/build/go-cache \
    GOTOOLCHAIN=local GOOS=linux GOARCH=arm64 CGO_ENABLED=0 GOWORK=off \
    GOPROXY=https://proxy.golang.org GOSUMDB=sum.golang.org \
    GOPRIVATE="" GONOSUMDB="" GONOPROXY="" GOMAXPROCS=2 \
    LC_ALL=C TZ=UTC SOURCE_DATE_EPOCH=1795132800
RUN bash /build/build-minio.sh

FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e
SHELL ["/bin/bash", "-euxo", "pipefail", "-c"]
COPY apt-snapshot.sh /build/apt-snapshot.sh
RUN bash /build/apt-snapshot.sh runtime && \
    groupadd --gid 1000 minio && useradd --uid 1000 --gid 1000 --no-create-home minio && \
    mkdir /data && chown 1000:1000 /data
COPY --from=builder /out/minio /usr/local/bin/minio
COPY --from=builder /out/source/ /usr/share/minio-source/
COPY --from=builder /out/provenance/ /usr/share/minio-provenance/
COPY start-minio.sh /usr/local/bin/start-minio
RUN chmod 0755 /usr/local/bin/start-minio && minio --version
LABEL org.opencontainers.image.source="https://github.com/minio/minio" \
    org.opencontainers.image.revision="9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a" \
    org.opencontainers.image.version="RELEASE.2025-10-15T17-29-55Z-local-source-build" \
    org.opencontainers.image.licenses="AGPL-3.0-or-later"
USER 1000:1000
WORKDIR /data
EXPOSE 9000
ENTRYPOINT ["/usr/local/bin/start-minio"]
