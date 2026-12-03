---
subproject: backend
runner: jest+supertest
scope: phase-03-videos
si: SI-03.13
target_file: nestjs-project/test/videos-upload-sessions.e2e-spec.ts
---

# Upload Control Test Plan

## Active adoption — SI-03.13, 2026-11-30

The approved six-package revision supersedes the archived SI-03.4.5 baseline below. Create requires an explicit trimmed title (1–255 characters), never a filename fallback; status returns that title. Completion, processing, workers and publication are not part of this package. Resume uses the existing part-urls operation to recover initiating sessions before signing; renew repeats part-urls without extending the absolute session deadline.

AppModule opts in with VIDEO_UPLOAD_HTTP_ENABLED=true and an explicit, existing storage capacity mount. Startup measures only that mount's metadata/F0, checks UID and mount identity, and fails closed without it; the API overlay is never a capacity fallback. Tests bootstrap AppModule with the runner's actual storage mount and complete environment. No persistent HTTP server is started.

Abort/expiry retains unresolved reservations. A signed URL's expiry and an empty multipart listing alone do not prove an external PUT has closed: return503 with durable aborting intent until trusted quiescence can be established. Do not fabricate204 or release a claim by advancing a clock. An unsigned, exclusively claimed session can be aborted idempotently after successful abort/list reconciliation, conservatively retaining its reservation.

Negative HTTP tests precede implementation: required title/filename/body validation, JWT-before-probing, owner/binding404, state/expiry409, batch/MD5/geometry400, no completion202 or media-byte route. Positive coverage includes durable201/Location/status, real direct MinIO PUT/list/renew, retained abort uncertainty and unchanged absolute deadline. Throttling uses real guards: create10/min, mutations120/min, reads1200/min by authenticated identity and operation; auth defaults remain10/min.

Historical Last sync stamps below are preserved, not represented as a fresh sync.

## Application Overview

Controle HTTP owner-only para criação durável de draft/sessão, assinatura/listagem de partes, aborto técnico e status. Contrato aprovado em docs/phases/phase-03-videos/phase-03-videos.md; sem bytes de vídeo na API e sem funcionalidade de listagem/publicação.

## Test Scenarios

### 1. Controle de upload e status

**Setup:** Docker, DB descartável verificado com DB_NAME e DB_DATABASE iguais, MinIO/bucket/prefixo exclusivos e cleanup child-first. Bootstrap AppModule com globals reais (JWT, throttle, ValidationPipe, filtros); users/canais/claims JWT próprios criados diretamente em setup para não consumir limite auth. Sem mock de serviços/DB/storage. Fechar app/conexões e restaurar faults/infra após cada cenário; serializar processos externos. Controle de relógio para expiry somente em testes, não bypass de produção. Não usar shared principal DB.

#### 1.1. durable-create-and-observable-recovery

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-11-30T00:44:46Z

**Steps:**

1. POST /videos/upload-sessions com JWT próprio, size decimal válido e filename sanitizado.
   - expect:201 com videoId/sessionId UUID, videoStatus draft, partSize67108864, contagem correta, expiresAt24h e Location de status.
2. GET Location com JWT próprio.
   - expect:200 com uploadSession.id/status e nenhum bucket/key/upload_id/signed URL/tag bruta.
3. Indisponibilizar create MinIO após persistência e repetir com nova criação deliberada; restaurar storage e observar reconcile.
   - expect:201 initiating/IDs duráveis, polling transita uploading e não perde recovery identifiers; novo POST não alega idempotência.
4. POST tamanho>10e9, decimal inválido/filename inválido e conteúdo inesperado.
   - expect:400 no envelope herdado e nenhum draft novo. Limite10e9 aceito no controle, sem gerar arquivo gigante nesta suite.

#### 1.2. parts-sign-list-renew-and-binding

**Covers AC:** #2
**Source:** auto
**Last sync:** 2026-11-30T00:44:46Z

**Steps:**

1. POST part-urls com1..12 partes distintas e MD5 base64 de16bytes; PUT fixture pequena diretamente no storage, GET parts.
   - expect:200 URLs/headers Content-MD5 e list200 com ETag/size decimal, sem bytes pela API.
2. Renovar antes do prazo, consultar status e comparar expiresAt/partNumber.
   - expect:mesmo upload lógico/geometria, TTL PUT900s, prazo absoluto inalterado.
3. Enviar lote13, número repetido/fora da geometria ou MD5 inválido; consultar sessão expired/finalizada e vídeo/session não vinculados.
   - expect:400 DTO,409 estado/prazo,404 vínculo não próprio; sem assinatura válida emitida.

#### 1.3. abort-conflict-and-status

**Covers AC:** #3
**Source:** auto
**Last sync:** 2026-11-30T00:44:46Z

**Steps:**

1. DELETE sessão uploading própria e repetir após confirmar ausência de partes no storage.
   - expect:204 sem body nas duas chamadas, vídeo preservado e status200.
2. DELETE sessão completing/completed e sessão com falha real de storage/cleanup ainda ambíguo.
   - expect:409 conflito ou503; aborting persistido e reconciliação posterior, nunca204 fictício.
3. GET status em draft/processing/ready/failed isolados e com JWT de outro owner/UUID inexistente.
   - expect:200 para owner em todos os estados,404 indistinguível para não owner/inexistente, envelope herdado.

#### 1.4. authentication-before-resource-probing

**Covers AC:** #4
**Source:** auto
**Last sync:** 2026-11-30T00:44:46Z

**Steps:**

1. Sem JWT e com JWT inválido/expirado, chamar create, part-urls, parts, DELETE e status tanto para IDs existentes como inexistentes.
   - expect:401 uniforme antes de ownership/estado; não vazar existência e não criar recursos.
2. Repetir operações vinculadas com JWT de segundo usuário/canal.
   - expect:404 VIDEO_NOT_FOUND, sem revelar status ou parâmetros privados.

#### 1.5. production-throttling-not-benchmark-bypass

**Covers AC:** #5
**Source:** auto
**Last sync:** 2026-11-30T00:44:46Z

**Steps:**

1. Com identidade fresca e configuração real de produção, superar create10/min, mutações120/min e leituras1200/min por operação usando requests de controle pequenos.
   - expect:429 herdado ao exceder cada limite, não503 nem bypass teste.
2. Executar leituras de status10req/s durante60s, mesmo owner/operação, sem desligar guards.
   - expect:sem429 por limite auth10/min; manter JWT/ownership.
3. Usar outra identidade e reaplicar limites; verificar endpoints auth com mesma configuração herdada.
   - expect:tracking por identidade/operação e limite auth10/min preservado; nenhum efeito de trocar apenas IP em identidade bloqueada.
