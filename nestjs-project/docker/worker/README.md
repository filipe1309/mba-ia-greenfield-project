# SI15 — worker media packaging, source only

**Disabled / unbuilt / unverified.** This is a media base recipe, not a deployable
application worker. Build context is this directory only. The recipe never copies
host dependencies, application output, credentials, scratch or fixtures. It does
not run Node, FFmpeg, ffprobe, tests, npm, migrations or media generation. Its
entrypoint always exits78, ignoring arguments/environment, before DB/Redis access.
The existing application worker entrypoint also remains fail-closed. No Compose
service/profile or API image is changed, and MinIO is neither changed nor rebuilt.

## Immutable inputs and authentication

- [Dockerfile](Dockerfile): ARM64 Node25.6.0-slim manifest
  sha256:06c8c982e598590c074998abf000c67ffb20c17faa675e4b4cff5666b08c4ab0.
- [APT recipe](apt-snapshot.sh): Debian snapshot20261129T000000Z,
  bookworm/main and bookworm-security/main, including authenticated source indexes.
  FFmpeg7:5.1.9-0+deb12u1, x2642:0.164.3095+gitbaee400-3 and
  CA20250419~deb12u2 are exact install roots. Cached keyring, both InRelease and
  FFmpeg/x264 DEB hashes are asserted. libav family and SDL versions are checked.
- HTTP bootstrap is necessary for the base without CA; integrity/authenticity
  still require the pinned keyring, valid signatures, signed index hashes and
  DEB hashes. `check-valid-until=no` applies only to immutable snapshot entries.
  Insecure/weak repositories, unauthenticated installation and insecure TLS are
  explicitly disabled. No fallback mirror, unsigned source or mobile upgrade.
- Indexes are decompressed and verified against signed Release SHA256 and length.
  DEBs are downloaded, individually hashed against authenticated metadata and
  cached root hashes **before** installation with network downloads disabled.
  Base upgrades/removals are rejected. HTTPS is selected after CA installation.
  The historical198-package simulation is not an installed closure or a new
  asserted package count; this recipe records a fresh future resolution.

## Mandatory prlimit supplier gate — offline batch2

The runner now requires fixed /usr/bin/prlimit for every FFmpeg file writer,
with explicit byte-valued soft:hard `RLIMIT_FSIZE` before exec, without a shell.
No uncapped fallback exists. Encode/faststart uses the dedicated MP4 ceiling;
primary and fallback thumbnail each use the dedicated JPEG ceiling. This bounds
individual file lengths, NOT aggregate blocks, metadata or hostile same-UID I/O.
Local protocol/filename restrictions, continuous exclusive workspace ownership,
network sandboxing and live admission/fence checks remain mandatory.

**BLOCKED:** cached signed research does not identify the exact binary package,
version and archive SHA256 supplying prlimit in the selected snapshot. No package
pin or hash is invented. Docker build inputs `PRLIMIT_PACKAGE_PIN` (package=version)
and `PRLIMIT_DEB_SHA256` have no defaults; missing inputs stop the recipe before
APT. Supply only after reviewing authenticated selected-snapshot Packages/Sources
and the actual archive. A future build checks the independently supplied hash
against the authenticated index, checks the archive contains the fixed path,
requires ARM64 and exact installed ownership/version, and retains binary hash,
supplier record, closure, corresponding sources and notices. This requirement
is not a claim that a qualified package/build currently exists. Explicit
re-download/reinstall also covers a supplier already present in the base.

`RLIMIT_FSIZE` may terminate a writer or cause a write failure; neither partial
output nor a zero exit bypasses complete decode, duration, identity/hash, layout
and JPEG checks. Closed failure is available to future recoverable-attempt
handling; exact ceiling saturation also fails conservatively even on exit zero.
There is no adaptive re-reservation or new input/output product quota.
The caller supplies justified fixed allocations, not an input-sized default or
CRF23 guarantee. Real cap-hit/faststart/close behavior remains untested.

Context7 util-linux requested2.38.1 served2.38; exact Debian supplier/patch is
unknown. Node requested25.6.0 served25.6.1 and Docker20.10.23 served current.
These are explicit documentation mismatches, not qualification of selected
packages, exec ownership, Docker compatibility or kernel enforcement.

## Retained provenance — generated only during a future successful build

[Retention script](retain-provenance.sh) writes under
/usr/share/streamtube-worker/provenance: base and installed dpkg manifests with
source versions, simulation, root pins, signed InRelease/Release, uncompressed
Packages/Sources, keyring, individual DEB index records/hashes, source URLs and
exact acquisition URIs, fetched corresponding Debian source archives/hashes,
per-package copyright notices, common license texts, Node's inherited LICENSE,
binary hashes, dpkg status and recipe scripts. A SHA256 inventory covers these
files. **None of these generated artifacts exists as build evidence yet.**

Corresponding sources include inherited Debian packages, not just newly installed
media libraries. A missing exact source version or notice fails the build; never
substitute newer sources to make packaging pass. Retaining sources/indexes is
intentionally space-intensive: preflight a disposable build storage budget before
any later build; no automatic cleanup/pruning or claim of a minimal image.

FFmpeg/x264 GPL notices are not a blanket license for their mixed-license closure.
Node/upstream OCI content is inherited, not authenticated by Debian source hashes;
its source/binary/release-signature URLs and LICENSE are identified separately.
Release still requires review of upstream/base corresponding-source obligations,
patents, notices and security maintenance; URLs are not a legal compliance verdict.
No fabricated SBOM, source verification result, image digest or smoke report.

## Future runtime contract — not effective limits in this image

Keep UID/GID1000, read-only root filesystem, explicit existing scratch RW mount,
no privileged mode, dropped capabilities, no-new-privileges, no exposed HTTP port,
2CPU/2GiB/128PIDs, concurrency1, codec threads2/filter threads1, drain60s/grace90s,
TERM→KILL5s and confirmed close before cleanup. Dockerfile USER is not cgroup,
filesystem or network enforcement. Inspect the future launcher/cgroup/mounts.
Use Docker service names for DB/Redis/MinIO. Restrict FFmpeg to fixed local input
paths/protocols and apply network sandboxing: the Debian package includes network
protocols. This image cannot isolate just FFmpeg's network from a future networked
Node worker by itself. Physical admission and attempt/fence binding must precede
I/O; CRF and upload reservations do not bound processing output.

## Deferred checks

[Static source contract](recipe-source.test.sh) was authored before the recipe,
then extended before source-URI retention. It only inspects source text, has no
new Jest suffix/dependency or DB access, and is **not executed**, including shell
syntax validation. It cannot prove APT resolution/signatures, runnable binaries,
Docker compatibility, licensing completeness or worker behavior.

Context7 Docker requested20.10.23 served **current** documentation (no indexed
20.10.23). Digest FROM, numeric USER and exec ENTRYPOINT informed the recipe;
no current-only build flags/frontend features are adopted. Actual daemon/build
compatibility remains unverified. Cached Debian package research is reused, not
represented as a new network fetch or execution.

Still required after runtime is authorized: capacity/preflight, authenticated
build/install and artifact inspection, final image digest, buildconf/codec/filter
matrix, real probe/encode/full decode/faststart/JPEG, fail-closed startup and
effective caps, application/dependency packaging with reviewed lock integrity,
real MEDIA_PROCESSOR/admission/storage composition, affected/full/tsc/lint/build,
independent review and SI acceptance. No readiness or processing claim is made.
