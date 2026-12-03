<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## StreamTube video worker (2026-12-03 source implementation)

**Validation update — 2026-12-03:** the maintainer reports completing the executions and checks manually, including the operational API adjustment, and asks that they be considered done. Results were not saved, and the exact tested SHA was not supplied. Pending-execution statements below are historical checkpoints, superseded by this declaration, not by assistant-observed evidence. Known technical limitations and missing automated harnesses remain unchanged. See the [completion record](../docs/phases/phase-03-videos/progress.md#encerramento-declarado-pelo-responsável--2026-12-03).

The default [compose.yaml](compose.yaml) now declares MinIO, Redis and a separate `video-worker` (2 CPU/2 GiB, concurrency 1). Compose overrides the development image's idle command with `npm run start`, starting the API with video HTTP registration enabled. Installed dependencies, local environment configuration and applied database migrations remain prerequisites; startup does not install dependencies or run migrations automatically. For maintenance or isolated test setup, invoke Compose with `NESTJS_API_COMMAND='tail -f /dev/null'` and explicitly select services without the worker. This operational adjustment has not been executed or runtime-validated.

The production source entrypoint is [src/worker-main.ts](src/worker-main.ts), using [src/processing/lean-media.module.ts](src/processing/lean-media.module.ts) and [docker/worker/Dockerfile.runtime](docker/worker/Dockerfile.runtime). It implements downloading originals directly from S3 to a unique scratch directory, metadata extraction, schema-compatible MP4 plus JPEG and atomic fenced finalization. Upload bytes never pass through the API. Existing stream/download resolvers implement redirects to signed storage URLs with native Range support. These are source observations, not runtime results.

Use the already existing root data/minio and data/scratch directories, writable by container UID 1000, or configure `PHASE03_MINIO_DATA_HOST_DIR` and `PHASE03_WORKER_SCRATCH_HOST_DIR`. Missing host directories are not auto-created. **Do not switch a populated MinIO named volume to a bind without checking its data; this change does not copy, migrate or delete that volume.** MinIO and capacity mounts must point to the same directory. Credentials, region, bucket and public signed-URL endpoint come from the existing local environment; container-internal endpoints use service names.

The runner retains bounded diagnostics/timeouts, abort-and-join and per-file size limits. Output allocation comes from measured free space, not an assumed relationship to input size. Shared writers can still exhaust disk; such attempts fail/retry. Originals, winning artifacts and reservations are not removed. Crash-orphaned attempts may require reconciliation. Existing auth/owner restrictions remain in force.

The advanced disabled worker/proof packaging is preserved separately and is not selected by Compose. No new migration or dependency version was introduced. See [CLAUDE.md](CLAUDE.md) for precise implementation boundaries.

**Validation pending:** all changes were made offline as requested. Added unit/DI/PostgreSQL test sources have not run; image build, FFmpeg 5.1.9 package availability, MinIO interoperability, 10GB upload, full tests, TypeScript and lint are not certified. The future-schema registry suite is preserved as [prototype-test](src/videos/processing-writer-registry.service.prototype-test.ts), guarded by a dedicated opt-in script/config; exact source search found the old integration-spec absent and default/integration regex remain unchanged. Relocation is closed in source only, not executable discovery. Its future schema is not a lean-runtime prerequisite.

Lean validates playback by probe/faststart, not full MP4 decode; JPEG is decoded. Frozen/ambiguous completion with absent HEAD can remain503; the separate success reconciler is not automatically composed. Integrated real-media/browser/10GB harnesses remain pending. Follow the [single validation checklist with Docker commands and existing-data preflight](../docs/plano-execucao-desafio-fase-03.md#checklist-exato-de-validação-pendente--executar-somente-depois), never a populated principal database. No broad prototype activation/advanced packaging is required by the approved minimal revision. Historical383/383+52/52 does not validate current changes; the challenge DoD is not claimed complete.

The generic Nest starter commands below are reference only: run Node/npm inside Docker, never on the host. A bare Compose up now starts the API and worker; infrastructure-only startup must set `NESTJS_API_COMMAND='tail -f /dev/null'` and name db/mailpit/minio/redis/nestjs-api explicitly after preflight. Do not let the API or production worker consume the destructive test environment.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
