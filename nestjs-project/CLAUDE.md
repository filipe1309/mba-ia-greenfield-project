# CLAUDE.md

## Maintainer-reported validation — 2026-12-03

The maintainer reports completing the executions and checks manually and asks that they be considered done, but did not save results or identify the exact tested SHA. This supersedes pending-execution statements below as a maintainer declaration, not assistant-observed test results or independent DoD certification. No commands, exit codes, test counts or runtime artifacts are reconstructed. Known implementation limitations remain unchanged. See the [completion record](../docs/phases/phase-03-videos/progress.md#encerramento-declarado-pelo-responsável--2026-12-03).

## Environment Startup Verification

**Default behavior:** starting the environment means starting **only infrastructure services** (database, mail, etc.) — **never** start the NestJS application server unless the user explicitly asks to run/serve the project (e.g., "rode o projeto", "suba o servidor", "run the app").

After starting infrastructure, always confirm the containers are up before proceeding:

```bash
docker compose ps   # requested infrastructure services must be running/ready
```

Then verify each infrastructure service is actually ready to accept connections — not just running:

- **PostgreSQL:** `docker compose exec db pg_isready -U streamtube` — expect `accepting connections`

Only start the NestJS dev server (`npm run start:dev`) when the user **explicitly** asks to run the application — never as part of "start the environment".

## Development Environment

This project runs inside Docker. Always use the container for development:

```bash
# After existing-data/bind preflight, explicitly keep API idle; no worker
NESTJS_API_COMMAND='tail -f /dev/null' docker compose up -d db mailpit minio redis nestjs-api

# Install dependencies (first time only)
docker compose exec nestjs-api npm install

# Run the dev server (watch mode)
docker compose exec nestjs-api npm run start:dev
```

Services:
- `nestjs-api` — NestJS API, port `3000`
- `db` — PostgreSQL 17, port `5432`, database `streamtube`, user/password `streamtube`
- `mailpit` — SMTP/mail UI; `minio` — private S3-compatible storage; `redis` — BullMQ broker
- `video-worker` — opt into execution explicitly; declared by default Compose, not part of infrastructure-only startup above

Before any Compose startup, follow the [existing-data/bind preflight and disposable-DB checklist](../docs/plano-execucao-desafio-fase-03.md#checklist-exato-de-validação-pendente--executar-somente-depois). Compose now defaults the API command to `npm run start`; dependencies, environment and applied migrations must already be prepared. A bare `docker compose up -d` starts both API and worker; do not use it as an infrastructure-only command or alongside destructive shared test suites. Infrastructure-only startup must explicitly set `NESTJS_API_COMMAND='tail -f /dev/null'` as above. Do not launch a second server with `exec` when the default HTTP command is already running. The operational change remains runtime-unverified.

All verification and teardown commands run on the **host machine**:

```bash
# Verify NestJS is running (expect 200 + "Hello World!")
curl http://localhost:3000

# Verify PostgreSQL is ready (runs inside the db container)
docker compose exec db pg_isready -U streamtube

# Check container logs
docker compose logs nestjs-api
docker compose logs db

# Tear down the entire environment
docker compose down
```

## Commands

**Strict rule:** every `npm`, `npx`, `node`, `tsc`, and test command runs **inside the container**, never on the host. Running on the host causes env-var divergence (`DB_HOST` resolves to `localhost` instead of the Compose service), uses a different Node version, and produces results that do not reflect what runs in CI/prod.

### Container-only commands (always prefix with `docker compose exec nestjs-api`)

```bash
npm run start:dev                        # Dev server with hot-reload
npm run build                            # Compile to dist/
npm run start:prod                       # Run compiled build

npm test                                 # Unit tests
npm run test:watch                       # Unit tests in watch mode
npm run test:cov                         # Coverage report
npm run test:e2e                         # End-to-end tests (always with --runInBand)

npx tsc --noEmit                         # Type-check (required before declaring a task done)
npm run lint                             # ESLint with auto-fix
npm run format                           # Prettier formatting
```

### Host-only commands (Docker / connectivity probes)

```bash
docker compose ps
docker compose logs nestjs-api
docker compose exec db pg_isready -U streamtube
curl http://localhost:3000
```

### Test execution

Integration and e2e suites share a single test database. They **must** be run with `--runInBand`:

```bash
docker compose exec nestjs-api npm test -- --runInBand
docker compose exec nestjs-api npm run test:e2e   # already configured
```

Parallel execution causes FK violations, deadlocks, and cross-suite contamination because suites truncate or seed shared tables concurrently.

During active development, run only the tests related to the file being changed (`npm test -- path/to/file.spec.ts`). Before declaring a task done, run the full suite — see the global `CLAUDE.md` → "Definition of Done (Technical)".

## Long-running Processes

Commands that never exit (dev server, watch modes) must be run in background in the Bash tool — otherwise the agent blocks indefinitely waiting for the process to return.

This applies to: `start:dev`, `start:prod`, `test:watch`, and any other persistent process.

## Test Type Selection

Choose the suffix by what the test really does, not by where the code under test lives. The suffix is a contract that drives Jest config (`testRegex`, parallelism), CI steps, and reader expectations.

| Suffix                  | Purpose                                                              | DB / external I/O | Location                     |
|-------------------------|----------------------------------------------------------------------|-------------------|------------------------------|
| `*.spec.ts`             | **Unit** — pure logic, all collaborators mocked                      | Forbidden         | Next to the source file      |
| `*.integration-spec.ts` | **Integration** — exercises real DB, real repositories, real modules | Required          | Next to the source file      |
| `*.e2e-spec.ts`         | **End-to-end** — full HTTP cycle via `supertest`                     | Required          | `nestjs-project/test/`       |

A test that constructs a `TypeOrmModule.forRoot`, opens a connection, or hits the `db` service **must** be `*.integration-spec.ts`, never `*.spec.ts`. A test that boots the full Nest application and makes HTTP calls **must** be `*.e2e-spec.ts`.

Conventions for **how to write** each kind of test (mocking patterns, AAA structure, override strategies for global guards, etc.) live in `.claude/rules/nestjs-testing.md` and load when you edit a test file.

## Jest Configuration

These settings are required in `package.json` (jest config) and `test/jest-e2e.json` for the project's tests to work correctly:

- `setupFiles: ["dotenv/config"]` — without this, `.env` is not loaded inside the Jest process. `DB_HOST`, `JWT_SECRET`, etc. fall back to undefined or to the host's `localhost`, breaking container-to-container DNS.
- `testRegex: '.*\\.(spec|integration-spec)\\.ts$'` — covers both unit (`*.spec.ts`) and integration (`*.integration-spec.ts`) suffixes.

Do not add new test-file suffixes; if a new test type is needed, update the regex deliberately.

Explicit user-authorized exception (2026-12-03): only the future-schema
processing registry suite uses `.prototype-test.ts`, outside the unchanged
default/integration regex. Its dedicated script `test:prototype:processing-registry`
and [config](test/jest-prototype-processing-registry.cjs) require
`ALLOW_PROCESSING_REGISTRY_PROTOTYPE=1`, `NODE_ENV=test` and identical
`DB_NAME`/`DB_DATABASE` starting with `streamtube_test_`. Never set these in the
script itself. This is not a pattern for excluding production tests. The suite
requires a future CLI-generated, reviewed and applied migration for
`processing_binding` (including constraints and restored private ORM mapping);
it must fail, not skip or synchronize, on the current lean schema.

## Environment File Conventions

`.env` is parsed by both Docker Compose and `dotenv` — values containing shell-special characters (`<`, `>`, `|`, `&`, spaces) **must be quoted** or rewritten:

```dotenv
# Wrong — the unquoted angle brackets are shell redirection syntax and break parsing
MAIL_FROM=StreamTube <noreply@streamtube.local>

# Right — quote the value
MAIL_FROM="StreamTube <noreply@streamtube.local>"
```

Whenever possible, prefer storing only the bare address in `.env` and composing display names in code (e.g., in `mail.config.ts`) so the file stays shell-safe.

## Build Assets

`tsc` (and therefore `nest build`) only emits compiled `.ts` files to `dist/`. Any non-TypeScript runtime asset — Handlebars templates (`.hbs`), JSON fixtures, static config files, etc. — must be declared in `nest-cli.json` under `compilerOptions.assets` (with `watchAssets: true` for dev). Without that, the file exists in `src/` but is missing in `dist/` and runtime fails only after build.

## Architecture

NestJS with standard module structure. Source lives in `src/`, compiled output in `dist/`.

- Each domain feature gets its own module (e.g., `UsersModule`, `VideosModule`) registered in `AppModule`
- Controllers handle HTTP routing; Services hold business logic; both are scoped to their module

## Videos — minimal challenge implementation (source, 2026-12-03)

- Base Compose enables the existing authenticated videos HTTP module when the API is explicitly started; the API image still defaults to `tail`, not an HTTP server. Upload sessions create drafts, sign direct-to-MinIO multipart parts (up to 10,000,000,000 bytes), and completion persists processing/outbox atomically.
- Private owner endpoints live in [src/videos/videos.controller.ts](src/videos/videos.controller.ts) and [src/videos/video-read.controller.ts](src/videos/video-read.controller.ts): upload creation, part URLs/list, completion, abort, status and GET/HEAD stream/download/thumbnail redirects. Storage serves bytes and native Range responses; the API does not buffer video bodies.
- Compose starts a separate `video-worker` from [docker/worker/Dockerfile.runtime](docker/worker/Dockerfile.runtime). [src/worker-main.ts](src/worker-main.ts) supplies `LeanMediaModule` to the standalone Nest context, outbox relay and BullMQ consumer. Concurrency is 1; service limits are 2 CPU/2 GiB/128 PIDs. No API auth/mail module is booted in the worker.
- [src/processing/lean-media-processor.ts](src/processing/lean-media-processor.ts) streams the identity-checked original into a unique existing-scratch child directory, hashes it incrementally, extracts metadata, normalizes MP4/H.264/yuv420p only because the current database playback contract requires it, generates/decodes a JPEG and uploads both artifacts serially. Supported inputs remain the codecs/containers accepted by the existing media parser; arbitrary codecs/HDR are not promised.
- Existing bounded FFmpeg runner uses shell=false, restricted local input protocols, timeouts, bounded stdout/stderr, TERM/KILL and child `close` joining. Debian `util-linux` provides `prlimit` for its per-file size ceiling. This is not a total filesystem quota or a CRF-derived output-size guarantee.
- Disk admission measures actual scratch/storage free bytes, subtracts input/headroom and derives an output budget with conservative space for local/remote copies. ENOSPC, cap hits and transient transfer failures fail/retry through the existing execution store. Finalization shares the existing exact generation/fence/attempt/payload/live-lease transaction; uncertain commit is never reclassified as media failure. Original objects and reservations are never deleted/released by this pipeline. Orphan attempt objects/multipart uploads after crashes may need later operator reconciliation.
- Base mounts use already existing root data/minio and data/scratch directories (or explicit `PHASE03_*_HOST_DIR`), with `create_host_path:false`; no automatic migration from a populated named volume. Inspect existing storage before changing deployment mounts. API and worker capacity paths must refer to the same filesystem used by MinIO. Configure credentials/public endpoint in the existing local environment; internal service hosts are `db`, `redis`, `minio`.
- Worker startup creates only a positively absent private bucket, never changes an existing policy. Apply the existing migrations separately; no schema synchronization or automatic migration runs in the worker.
- Advanced registry/proof prototypes are preserved but not imported by the production module. The never-migrated `processing_binding` property is no longer ORM mapped; no existing column/data or historical migration was dropped. Its [future-schema suite](src/videos/processing-writer-registry.service.prototype-test.ts) is preserved behind the explicit prototype script/config above, not default/integration discovery, and is not evidence that the default schema supports that path.
- Documentary source check (2026-12-03): exact file search found no old registry integration-spec; relocation blocker is closed in source only. Default/integration regex are unchanged; executable discovery and all tests remain pending. Only legacy advanced packaging is disabled, not the Compose lean worker.
- Lean playback validation probes metadata/faststart; it does not fully decode the MP4. JPEG is decoded. Completion frozen before an uncertain send with absent HEAD may remain503; its separate success reconciler is not automatically registered. Integrated real-media/browser/10GB harnesses are still pending. These limits must not be reported as tested or as comprehensive crash recovery.
- Offline implementation only: added tests were authored but not executed; Docker image/package closure, real media/MinIO interoperability, 10GB, complete suites, typecheck and lint remain unvalidated. Context7 returned current docs rather than exact Nest 11.1.16/AWS 3.1180.0/BullMQ 6.7.10 versions. No dependency upgrade was made. Do not mark the challenge or DoD complete on editor diagnostics alone.

## Code Conventions

- **TypeScript:** `nodenext` module resolution, `ES2023` target, `strictNullChecks` on, `noImplicitAny` off
- **Decorators:** `emitDecoratorMetadata` + `experimentalDecorators` enabled — required for NestJS DI
- **Prettier:** single quotes, trailing commas everywhere
- **ESLint:** `no-explicit-any` allowed; `no-floating-promises` and `no-unsafe-argument` are warnings

## REST Conventions

This is a RESTful API. All endpoints must follow standard REST conventions — correct HTTP methods, proper status codes, plural resource nouns, and consistent URL structure. Details are enforced via rules on controller files.
