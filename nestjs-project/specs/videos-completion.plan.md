---
subproject: backend
runner: jest+supertest
scope: phase-03-videos
si: SI-03.5.3
target_file: nestjs-project/test/videos-completion.e2e-spec.ts
---

# Completion Test Plan

## Application Overview

Completion de multipart próprio confirma manifesto/HEAD e agenda intenção transacional sem esperar processamento. Replay idêntico informa estado atual, divergente conflita. HTTP não substitui as provas de recovery/fence dos serviços.

## Test Scenarios

### 1. POST /videos/:videoId/upload-sessions/:sessionId/completion

**Setup:** Docker/AppModule/globals reais, DB descartável com ambas variáveis, MinIO/bucket/prefixo/fila isolados, dois users/canais/JWT reais. Fixtures pequenas multipart enviadas diretamente ao storage. Worker sem processamento ativo neste SI, não mockado no AppModule; provar202 enquanto não há resultado ready. Serializar/fechar conexões/cleanup child-first/restaurar faults. Sem DB principal ou bypass throttle.

#### 1.1. asynchronous-completion-with-broker-unavailable

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-11-30T00:44:46Z

**Steps:**

1. POST completion com manifesto ordenado exato de sessão própria e partes reais.
   - expect:202 com videoId/sessionId/status/videoStatus; completed+processing+uma outbox commitados juntos, sem esperar FFmpeg.
2. Em novo recurso válido, tornar Redis indisponível e completar; restaurar Redis e observar publicação.
   - expect:202/intenção persistida mesmo sem broker; posterior dispatcher repara entrega e nenhum trabalho é perdido.

#### 1.2. identical-replay-and-manifest-conflict

**Covers AC:** #2
**Source:** auto
**Last sync:** 2026-11-30T00:44:46Z

**Steps:**

1. Repetir manifesto congelado em completing/completed e ready em fixture DB exclusivamente de teste.
   - expect:202/estado atual, uma intenção/geração e nenhuma execução lógica extra.
2. Trocar ETag/remover/adicionar parte em replay com payload sintaticamente válido.
   - expect:409 UPLOAD_MANIFEST_CONFLICT sem substituir manifesto congelado.

#### 1.3. validation-auth-binding-and-ambiguity

**Covers AC:** #3
**Source:** auto
**Last sync:** 2026-11-30T00:44:46Z

**Steps:**

1. POST body vazio/malformado, duplicatas e ETag excessivo com JWT válido.
   - expect:400 ValidationPipe e envelope herdado; sem commit completed/outbox.
2. POST sem JWT/inválido, como segundo owner, com sessionId de outro vídeo ou UUID inexistente.
   - expect:401 auth ou404 VIDEO_NOT_FOUND conforme identidade, sem leak.
3. POST após prazo e em aborting/aborted.
   - expect:409 UPLOAD_STATE_CONFLICT sem publicar processamento.
4. Produzir resultado real de storage ambíguo via fault no harness e HEAD inconclusivo; restaurar storage/reconciliar.
   - expect:503 STORAGE_UNAVAILABLE/intenção completing durável; nenhuma confirmação por timeout/NoSuchUpload isolado.
5. Superar120/min por identidade/operação com calls pequenas isoladas.
   - expect:429 real preservando configuração das demais rotas.
