---
subproject: backend
runner: jest+supertest
scope: phase-03-videos
si: SI-03.8
target_file: nestjs-project/test/videos-stream.e2e-spec.ts
---

# Private Video Read Test Plan

## Application Overview

Stream/download/thumbnail expõem resolver estável owner-only para representação ready; GET/HEAD307 assinados apontam ao storage com Range nativo. Redirect não é resposta206 e original nunca é exposto.

## Test Scenarios

### 1. GET/HEAD stream, download e thumbnail

**Setup:** Docker/AppModule/globals reais e DB/bucket/prefixo isolados. Outputs pequenos MP4 faststart/JPEG válidos no MinIO com hashes conhecidos, ready semeado somente no DB descartável para testar leitura independente do worker. Dois users/canais/JWT; drafts/processing/failed próprios. HTTP cliente alcança origem pública assinada sem reescrita, nunca enviar JWT API ao storage. Redigir signed URLs em logs, serializar/cleanup e fechar conexões. Suite de processamento separado prova promoção ready real.

#### 1.1. owner-readiness-and-auth

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-11-30T00:44:46Z

**Steps:**

1. GET/HEAD cada uma das três rotas com owner ready.
   - expect:307 Location assinada pelo método correspondente e Cache-Control:no-store, API sem bytes.
2. Repetir para draft/processing/failed, como segundo owner/inexistente e sem JWT/inválido.
   - expect:409 VIDEO_NOT_READY,404 indistinguível VIDEO_NOT_FOUND e401 respectivamente.
3. Verificar limite real leituras1200/min/identidade/operação e carga10req/s dentro do limite.
   - expect:429 só após exceder limite; nenhuma remoção de JWT/ownership ou bypass de benchmark.

#### 1.2. range-at-application-and-storage

**Covers AC:** #2
**Source:** auto
**Last sync:** 2026-11-30T00:44:46Z

**Steps:**

1. GET resolver com Range malformado/múltiplo.
   - expect:400 INVALID_RANGE no envelope herdado, sem redirect.
2. GET resolver com Range único bounded/open-ended/suffix/clamped e seguir redirect para storage com mesmo header, sem JWT.
   - expect:206 Content-Range/Accept-Ranges/tamanho e bytes iguais à fixture conhecida.
3. GET range sintaticamente válido fora do objeto e GET sem Range.
   - expect:416 do storage ou200 integral, nunca API proxy nem interpretar307 como206.

#### 1.3. head-and-destination-disposition

**Covers AC:** #3
**Source:** auto
**Last sync:** 2026-11-30T00:44:46Z

**Steps:**

1. HEAD resolver com Range inclusive malformado; seguir assinatura HEAD própria sem Range ao storage.
   - expect:307 sem body/Range ignorado aplicação, destino HEAD sem body com tamanho correto; signed GET não é reutilizado.
2. GET stream/download/thumbnail e verificar headers no destino e hashes.
   - expect:video/mp4 inline para stream,attachment filename sanitizado para download playback,image/jpeg para thumbnail; nunca original.

#### 1.4. expiry-and-new-request-resolution

**Covers AC:** #4
**Source:** auto
**Last sync:** 2026-11-30T00:44:46Z

**Steps:**

1. Inspecionar prazo300s de assinatura, iniciar request válido e depois observar expiração de novo request usando relógio/fault controlado sem alterar política de produção.
   - expect:request já iniciado não é prometido como interrompido; novo request expirado rejeitado pelo storage.
2. Resolver novamente com JWT próprio válido para novo request/seek.
   - expect:assinatura nova funciona; logout/DB não é alegado revogar URL bearer já emitida antes do prazo.
