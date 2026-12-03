# Build context: nestjs-project/docker/worker ONLY. Source recipe, not a ready worker.
# No floating frontend image or newer BuildKit-only instructions are required.
FROM --platform=linux/arm64 node:25.6.0-slim@sha256:06c8c982e598590c074998abf000c67ffb20c17faa675e4b4cff5666b08c4ab0

SHELL ["/bin/bash", "-euo", "pipefail", "-c"]
USER 0:0
ARG PRLIMIT_PACKAGE_PIN
ARG PRLIMIT_DEB_SHA256
COPY apt-snapshot.sh retain-provenance.sh start-disabled.sh /usr/local/lib/streamtube-worker/
RUN bash /usr/local/lib/streamtube-worker/apt-snapshot.sh

LABEL org.opencontainers.image.title="StreamTube worker media packaging (disabled)" \
      org.opencontainers.image.description="Unqualified SI15 media packaging; no application or admission composition" \
      org.opencontainers.image.base.name="node:25.6.0-slim@sha256:06c8c982e598590c074998abf000c67ffb20c17faa675e4b4cff5666b08c4ab0"

# Caps/read-only mounts/network isolation belong to a future qualified launcher,
# not ENV or Dockerfile metadata. Never advertise these as effective cgroup caps.
WORKDIR /home/node
USER 1000:1000
ENTRYPOINT ["/bin/sh", "/usr/local/lib/streamtube-worker/start-disabled.sh"]