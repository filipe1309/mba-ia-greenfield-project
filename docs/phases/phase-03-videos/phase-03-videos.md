---
kind: phase
name: phase-03-videos
test_specs_aware: true
affected_subprojects: [nestjs-project]
revision: "2026-12-03"
state: minimal-source-implemented-validation-pending-not-accepted
sources_mtime:
  docs/phases/phase-03-videos/context.md: "2026-11-30T20:28:17+00:00"
  docs/phases/phase-03-videos/validation.md: "2026-11-30T20:29:54+00:00"
  docs/phases/phase-03-videos/library-refs.md: "2026-11-30T20:27:55+00:00"
  docs/decisions/technical-decisions-phase-03-videos.md: "2026-11-30T20:22:50+00:00"
  docs/decisions/technical-decisions-openapi-docs-nestjs.md: "2026-11-29T20:50:17+00:00"
---

# Phase 03 — Upload e Processamento de Vídeos

## Revisão vigente — mínimo DESAFIO, 2026-12-03

**Precedência:** revisão mínima expressamente aprovada; substitui obrigações futuras conflitantes de TODOS os blocos abaixo, inclusive seis pacotes/overrides/Technical Specifications históricos. Não reescreve execuções nem aceita SIs. Implementação do fluxo principal **pronta em fonte para validação**, não fase finalizada: 1/6 ativos e 5/24 históricos aceitos preservados. `sources_mtime` acima é snapshot histórico, não freshness desta revisão.

**Arquitetura lida:** [Compose](../../../nestjs-project/compose.yaml) seleciona worker separado 2CPU/2GiB/128 PIDs, [Dockerfile.runtime](../../../nestjs-project/docker/worker/Dockerfile.runtime), [bootstrap lean](../../../nestjs-project/src/worker-main.ts) e [LeanMediaModule](../../../nestjs-project/src/processing/lean-media.module.ts). API habilita módulo HTTP quando explicitamente iniciada; permanece tail por padrão. Upload direto ao MinIO, completion/outbox/BullMQ/Redis, processamento MP4/JPEG, finalização fenced no schema existente e leitura privada estão implementados em fonte. Somente protótipos avançados/packaging legado estão desabilitados, não o worker lean.

| Seção contratual | Contrato mínimo vigente / estado |
| --- | --- |
| Data Model | Preservar entidades/canal/título/UUID UNIQUE/estados/constraints/migrations existentes; `processing_binding` não ORM mapeado, migration futura somente para protótipo. |
| API Contracts / Authorization / Errors | Rotas efetivas dos controllers upload e leitura, JWT/owner401/404/409, completion202, redirects307/no-store/GET-HEAD; bytes/Range/download no storage, não na API. Mantidos limites existentes, sem novo endpoint/proxy/UI. |
| Events/Messages | Outbox transacional, payloadv1, relay/consumer separados, geração/fence/attempt/lease e retry existentes; sem exigir registry/proofs/transporte customizado para o caminho lean. |
| Mídia/capacidade | Encode MP4/H264/yuv420p apenas para compatibilidade do schema; probe de playback e JPEG com decode real em fonte. Não exigir decode integral MP4/matriz exaustiva/proveniência artesanal/sandbox adicional/estimador adaptativo. Preflight instantâneo `5O+I+2J+1GiB` em ambos mounts, prlimit por arquivo/monitoramento/falha segura; não quota total nem ledger durável de processamento. |
| Qualidade/aceite | Afetados, full unit/integração, E2E, tsc, lint, build/bootstrap, fixture pequena real, uma transferência válida10e9 sem travar e stream/download reais. Sem três repetições/workloads/limiares sintéticos antigos obrigatórios; browser play/seek simples sem UI nova. |

**Dependency Map:** fundações aceitas → SI-03.13 HTTP + SI-03.14 completion/outbox/worker + SI-03.15 lean mídia + SI-03.16 leitura (fontes presentes, validação pendente) → SI-03.17 evidências/10GB/DoD/documentação. Não reiniciar a fila de implementação em SI-03.13 nem marcar pacotes completed pela existência de código.

**Deliverables/pendências:** nove capacidades do desafio continuam rastreadas aos pacotes abaixo, agora com aceite mínimo desta revisão. O [checklist de validação com comandos](../../plano-execucao-desafio-fase-03.md#checklist-exato-de-validação-pendente--executar-somente-depois) é a fila operacional única. Harnesses reais integrados/browser/10GB ainda faltam; scripts vazios/fixtures artificiais não bastam. Freeze/crash de completion com HEAD ausente permanece retido503 e reconciliador não é automático; não alegar recuperação geral. Originais/reservas/objetos remotos incertos retidos, cleanup avançado posterior.

**Relocação verificada em fonte:** busca exata não encontrou a antiga integration-spec do registry; [prototype-test preservado](../../../nestjs-project/src/videos/processing-writer-registry.service.prototype-test.ts) e config/script opt-in existem, regex padrão/integration inalterados. Blocker de relocação fechado, discovery executável ainda pendente. Nenhum terminal/runtime/teste/Git nesta revisão; baseline383/52 e clean documental anteriores são históricos, sem nova aprovação/freshness.

## Revisão anterior — 2026-11-30, histórico supersedido

**Goal:** entregar integralmente as nove capacidades do [DESAFIO.md](../../../DESAFIO.md), reaproveitando cinco SIs aceitos e criação SI-03.4.2. **Architecture:** API control plane privado sem bytes; MinIO real,outbox transacional/BullMQ/Redis e worker Nest application context separado; um encode MP4/H264/AAC e JPEG validado antes de ready. **Tech Stack:** pins existentes inalterados; FFmpeg/ffprobe Debian7:5.1.9-0+deb12u1 ARM64 selecionado,instalação/runtime SI-03.15 pendentes.

**Precedência:** esta revisão e os [TDs vigentes](../../decisions/technical-decisions-phase-03-videos.md) substituem somente obrigações futuras conflitantes abaixo. SIs03.1–11,seu mapa/deliverables e execution matrix antigos são **baseline histórico arquivado**, não fila cumulativa. Evidências/resultados passados não reescritos. Technical Specifications completas preservadas abaixo com overrides explícitos. Histórico **5/24 aceitos**,execução ativa **1/6 completed SI-03.12** após revisão Looks-good sem blockers; próximo SI-03.13 pending. Não somar contagens ou aceitar antigo SI-03.6/worker por prova de runner.

**OQ-5 selecionada / nova validação documental clean0:** pacote Debian7:5.1.9-0+deb12u1 ARM64,libx264-164=2:0.164.3095+gitbaee400-3,CA20250419~deb12u2,snapshot20261129T000000Z bookworm main+bookworm-security,base Node25.6.0-slim ARM64 manifestsha256:06c8c982e598590c074998abf000c67ffb20c17faa675e4b4cff5666b08c4ab0. [Cache](library-refs.md) registra pesquisa fornecida: APT autenticado,simulação198novos/0upgrades,hash DEB real conferido; Context7 solicitado5.1.9→current complementado por fonte oficial exata Debian. [Validação](validation.md) nova após mtimes reais,preservando clean0 original e dirty1 intermediário. **Não instalado/não executado/smoke não realizado**; SI-03.15 exige closure instalada/digest final worker/capacidades/bootstrap/mídia real. Sem pin documental desconhecido ou exigência de source-build/dois builds próprios.

## Step Implementations — seis pacotes ativos

Cada pacote usa testes afetados por incremento e typecheck/lint relevantes; full obrigatório **no fechamento**, não por SI. Execução contínua já aprovada, sem nova aprovação ordinária. Código/runner/título pertencem ao executor separado; esta revisão modifica somente documentação.

### SI-03.12 — Runner, título obrigatório e baseline

**Description:** reaproveitar fundações e encerrar o bloqueio de executor sem enfraquecer a aplicação.
**Technical actions:**

1. Preparar executor Docker de testes **2CPU/2GiB**, distinto da **API runtime0,5CPU/512MiB**; não modificar Argon2, assertions, timeouts, auth ou caps da API. Confirmar isolamento e serialização de DB/bucket/fila, ambos DB_NAME/DB_DATABASE descartáveis e descoberta não vazia.
2. Acrescentar `title` após trim,1–255 caracteres, obrigatório ao draft, entidade/migration aditiva/serviço de criação/status/DTO/OpenAPI; não inferir filename. Manter constraints ready/metadata/FKs e migrations passadas. Eventual dado existente exige backfill explícito/revisado não destrutivo antes de NOT NULL, sem apagar dados ou reescrever histórico.
3. Reutilizar SI-03.4.2/B01 e verificar baseline afetado/revisão no novo executor; full364/369 anterior não vira sucesso. OQ-5 resolvida documentalmente por pesquisa separada, não instalação especulativa.

**Tests:** persistência/constraints de título, criação/status, admission/fence e DI afetados; HTTP título ausente/branco/excessivo no SI-03.13. Responsáveis de código: entidade/creation/tests existentes e migration nova; runner em Compose/tasks pelo outro agente, não nesta tarefa.
**Dependencies:** fundações históricas aceitas; gate documental clean da revisão.
**Acceptance criteria:** título persistido/retornado e inválidos rejeitados,migração segura,afetados verdes com executor medido e API/custos Argon2/assertions/timeouts intactos. **Status:** completed — revisão Looks-good sem blockers; [evidência aceita](si-03.12-evidence.md):203/203 afetados,único full383/383+E2E52/52,tsc/lint/build0,inspect/cgroup2CPU/2GiB/UID1000,API intacta. Título entidade/criação/store/status/DTO/migration1796068713423/metadata compilada comprovado; endpoint/ValidationPipe/schema exportado com rota **SI-03.13 pending**. Fecha bloqueio histórico de verificação SI-03.4.2 no escopo criação,não outro aceite histórico; nenhum teste reexecutado nesta escrita.

### SI-03.13 — Upload HTTP direto e rascunho

**Description:** fechar criação parcial e expor create/sign/list/renew/abort/status privados.
**Route:** POST /videos/upload-sessions
**Test Specs:** [spec existente de upload](../../../nestjs-project/specs/videos-upload-sessions.plan.md), **baseline arquivado SI-03.4.5**,Last sync2026-11-30T00:44:46Z/mtime00:45:17Z; executor adota/sincroniza título/revisão antes do E2E. Não é spec sincronizado com o plano atual,sem restamp nesta tarefa.
**Technical actions:** reaproveitar StorageModule/admission/UploadCreationService; ligar controllers finos/DTOs/serviços de partes e aborto, ownership e throttling conforme API Contracts. Título obrigatório;64MiB/lote12/concorrência3/MD5 assinado/sessão24h absoluta, sem bytes na API. Aborto/expiry não liberam reserva enquanto writer incerto, preservando quiescência/fence.
**Tests:** unit/integration afetados DB+MinIO reais; E2E create201/Location/draft/título, validação400/401/404/409, sign/list/renew sem extensão24h, abort idempotente e conflitos/cleanup. Adapta SIs históricos03.4.2–5, sem apagar implementação parcial.
**Dependencies:** SI-03.12.
**Acceptance criteria:** fluxo HTTP de upload pequeno íntegro e retomável, criação recuperável, status sem bucket/key/upload_id/URLs assinadas e sem alocação/upload de mídia pela API. **Status:** pending.

### SI-03.14 — Completion, outbox, fila e contexto worker

**Route:** POST /videos/:videoId/upload-sessions/:sessionId/completion
**Test Specs:** [spec existente de completion](../../../nestjs-project/specs/videos-completion.plan.md), **baseline arquivado SI-03.5.3**,Last sync2026-11-30T00:44:46Z/mtime00:45:17Z; adotar/sincronizar contratos desta revisão antes do E2E,sem restamp nesta tarefa.
**Technical actions:** validar ListParts paginado/manifesto congelado/HEAD tamanho-identidade e ACK ambíguo; commit completed+processing+outbox no mesmo manager. Dispatcher com ciclos finitos/IDs determinísticos/payloadv1, intenção durável e retry básico5/backoff5s/jitter0,5 sem reset por replay. Contexto Nest worker separado sem HTTP/consumer na API, concurrency1/2CPU/2GiB, leases/fence/shutdown limitado e validação explícita de payload.
**Tests:** unit/integration PostgreSQL+MinIO+Redis reais, rollback/replay mesmo manifesto/conflito/indisponibilidade de broker, dedup/fence/retry básico, DI worker e E2E202 sem esperar mídia. Adapta03.5.1–3/03.6 e fundação03.7.6, não matriz exaustiva de crashes.
**Dependencies:** SI-03.13.
**Acceptance criteria:** intenção não perdida com Redis indisponível, replay não duplica trabalho lógico, worker inicia separado sob caps e API retorna202 sem FFmpeg síncrono. **Status:** pending.

### SI-03.15 — Mídia empacotada, encode único e JPEG

**Technical actions:** instalar/construir uma vez com pacote FFmpeg/ffprobe Debian7:5.1.9-0+deb12u1 ARM64/base Node digest/snapshot/x264/CA exatos acima e receita autenticada TD-07/cache; reter InRelease/Packages/keyring/hashes DEB/closure instalada completa/fontes-notices e digest final da imagem worker. Inspecionar buildconf/encoders(libx264,aac,mjpeg)/decoders de toda matriz/filtros e executar bootstrap/smoke/integração real sob admission; simulação APT e fonte não satisfazem esses gates. Pacote inclui rede: restringir protocolos/entradas locais e sandbox de rede runtime; nomes internos para conexões worker. Sem source-build FFmpeg/x264 ou dois builds próprios. Worker baixa original por stream/hash,probe validado→**sempre encode** MP4/H2648bit/yuv420p/libx264 veryfast/CRF23/AAC-LC128k stereo ou sem áudio/faststart→decode integral/re-probe→JPEG real→upload imutável/CAS ready. Metadata DB exata,racionais reduzidos/duração>0,orientação/SDR e rejeição HDR/interlaced preservados; sem remux/quota nova.

**Capacity/safety:** manter ledger/admission/quiescência existentes; preflight conservador por dispositivo contabiliza fixture/original/input local/output local-remoto/faststart/multipart/JPEG/serviços/headroom e reservas ainda não materializadas. A reserva upload2I+2MiB **não cobre processamento**. Definir envelope de saída conservador justificado pela mídia/probe/medição antes do claim; sem justificativa/capacidade, não iniciar e revisar orçamento. Monitorar espaço durante I/O; pressão/ENOSPC/EIO cancela TERM→KILL/close antes de cleanup, preservando original/intenção/vencedor/failed recuperável. **Nunca1,5I/O≤I/CRF como limite matemático**; estimador adaptativo/re-reserva sofisticada adiados, não cancelamento ou segurança.

**Tests:** processo/probe/parsing/deadlines/close/capacidade/ENOSPC/fence unit, FFmpeg real pequeno e DB+storage+queue até ready/failed, JPEG/duração/hash/output inválido/rotated/noaudio. Adapta03.7.1–6; package proof substitui build artesanal, remux removido. Cleanup mínimo de parciais pós-close e retry básico obrigatórios; crashmatrix/cleanup avançados03.7.7 adiados.
**Dependencies:** SI-03.14 e OQ-5 resolvida/validation clean.
**Acceptance criteria:** pequeno pipeline ready com bytes/metadados/JPEG válidos e constraints existentes satisfeitas; inválido/falta de capacidade nunca promove ready ou libera writer incerto. **Status:** pending.

### SI-03.16 — Leitura privada, pipeline real e um browser

**Route:** GET /videos/:videoId/stream
**Test Specs:** [spec existente de leitura](../../../nestjs-project/specs/videos-stream.plan.md), **baseline arquivado SI-03.8**,Last sync2026-11-30T00:44:46Z/mtime00:45:17Z; adotar/sincronizar encode único/um browser antes do E2E,sem restamp nesta tarefa.
**Technical actions:** ligar GET/HEAD stream/download/thumbnail privados conforme contratos mantidos; normalized ready download basta, sem segundo caminho original. Exercitar create→PUT→complete→worker→ready→Range/JPEG/download real. Registrar **um browser real/versão/hash/horário/play e seek efetivos**, usando harness descartável sem frontend produto. HTTP direto sozinho não comprova browser.
**Tests:** serviço e integração DB+MinIO, E2E401/404/409/307/HEAD/Range400/206/416/attachment, pipeline real pequeno e uma qualificação browser; sem três browsers obrigatórios. Adapta03.8/03.9.
**Dependencies:** SI-03.15.
**Acceptance criteria:** byte ranges e download íntegros no destino, nenhuma mídia pela API, owner-only e play/seek efetivos registrados; não verificado não é sucesso. **Status:** pending.

### SI-03.17 — Uma transferência real10GB, regressão integral e docs

**Technical actions:** preflight exclusivo de capacidade/mounts/UID/dispositivos/VM/cópias/saída/headroom/serviços; **uma transferência real de vídeo válido exatamente10.000.000.000 bytes**,150 partes, MD5/SHA256/tamanho verificados, pipeline até ready/JPEG/stream/download. Sem três repetições ou workloads extras obrigatórios; padding isolado/arquivo artificial sem vídeo não prova mídia. Medir baseline e API real sob0,5CPU/512MiB durante as janelas completas upload/processamento:10req/s/máximo20inflight,p95≤baseline+100ms e≤300ms,p99≤1s,zero5xx/timeouts inesperados,RSS API≤baseline+100MiB. Registrar CPU/RSS/event-loop/disco/throughput/retries/integridade e cleanup sem segredos.

Executar full unit/integração+E2E no runner2CPU/2GiB e mídia binário pinado, tsc/lint/build/bootstrap reais em Docker, sem alterar auth/assertions/timeouts. Atualizar OpenAPI/README/CLAUDE e rastreabilidade com código/resultados reais; sem frontend. Falha de full/capacidade/integridade/responsividade bloqueia fechamento, não rerun até verde ou dispensa10GB. Sem commits/reset/troca de branch nesta tarefa.
**Tests:** afetados do harness, load opt-in real10GB exclusivo, full obrigatório unit/integração+E2E e verificações DoD. Adapta03.10/03.11.
**Dependencies:** SI-03.16.
**Acceptance criteria:** uma transferência válida completa com limiares/integridade e **DoD integral verde observável**, documentação IA coerente e critérios do desafio rastreados. **Status:** pending.

## Technical Specifications — overrides vigentes (seções completas preservadas abaixo)

| Seção obrigatória | Contrato ativo / override |
| --- | --- |
| Data Model | Preservar Video/UploadSession/Outbox/ResourceReservation e constraints metadata/ready/yuv420p/racionais. `title` varchar255 NOT NULL/CHECK,trim1–255 implementado/aceito SI-03.12 por migration aditiva1796068713423 com backfill explícito legado+UUID; campos privados/FK canal e seis migrations anteriores intactos. |
| API Contracts | Preservar todas as rotas/status/manifestos da especificação abaixo. Create exige `title` string1–255 após trim além de size/filename; GET status retorna `title`. Ausente/branco/excessivo→400 antes de criar draft. Download assina representação normalizada ready; não exigir caminho de original. |
| Authorization Matrix | Matriz abaixo integralmente mantida:401 anônimo,404 não dono/inexistente,409 owner/estado,307 bytes somente ready; sem acesso público/anon ou proxy de bytes. |
| Error Catalog | Catálogo abaixo mantido; validação título400 herdada, RESOURCE_EXHAUSTED/ENOSPC/EIO nunca vira ready. Sem relaxar auth/assertions/timeouts. |
| Events/Messages | Payloadv1/IDs duráveis/outbox transacional/fence/retry5/lease/ACK mantidos. Mídia usa encode único, pacote exato e cancelamento/capacidade mínimos seguros; predicate remux, receita source, estimador adaptativo e crashmatrix avançada antigos arquivados. |
| Execution Matrix | Scripts/discovery existentes preservados; runner2CPU/2GiB comprovado SI-03.12,distinto da API0,5CPU/512MiB. Binário pinado runtime mídia continua gate SI-03.15. Afetados por incremento/full ao fechar,um browser/um load10e9,isolamento Docker serial. Três specs externos são baseline arquivado Last sync00:44:46Z/mtime00:45:17Z,adotar/sincronizar antes dos E2Es13/14/16; não declarar freshness atual. Scripts/specs não editados/restampados nesta revisão. |

## Dependency Map — vigente

Gate documental OQ-5 resolvida/clean → **SI-03.12 completed → SI-03.13 pending → SI-03.14 → SI-03.15 → SI-03.16 → SI-03.17**. Preserve fundações históricas03.1/03.2/03.3/03.3.1/03.4.1 e reaproveite03.4.2; bloqueio de verificação anterior fechado via SI-03.12,não sexto aceite histórico. Sem testes concorrentes em infra compartilhada.

## Deliverables — vigentes e rastreabilidade

| Critério obrigatório do desafio | TD | Pacote ativo / prova |
| --- | --- | --- |
| Formato de pipeline/decisões/contexto/validation clean/refs/SIs/specs/progresso | TD01–12/revisão | OQ-5 resolvida antes de executar; SI-03.17 fecha evidências, sem clean fictício |
| Entidade/migration/canal/título/rascunho/status no DB | TD05/11 | SI-03.12/13/15; persistência/HTTP/transições reais |
| Storage/fila/worker Compose reais | TD01/04/06/07 | Fundamentos preservados + SI-03.14/15; bootstrap/inspeção/pacote exato |
| Upload até10GB sem travar/control plane sem bytes | TD02/03/12 | SI-03.13/17; uma transferência10e9 íntegra e responsividade real |
| Processamento automático/duração/metadados/thumbnail/status ready-failed | TD05/07/08/09 | SI-03.14/15; pipeline real/decode integral/constraints/JPEG |
| URL única/streaming/download | TD10/11 | SI-03.16/17; UUID/DB UNIQUE, Range/HEAD/attachment/bytes e um browser play/seek |
| Testes/tsc/lint/DoD/Git Flow/docs IA/portabilidade | Herança/TD06/12 | SI-03.12/17; full ao fechar, docs reais; não commit direto main nem alterações de branch automáticas |

- [x] SI-03.12 — Runner/título/baseline aceito; [evidência](si-03.12-evidence.md),revisão Looks-good sem blockers. HTTP título/schema de rota segue SI-03.13.
- [ ] SI-03.13 — Upload HTTP.
- [ ] SI-03.14 — Completion/outbox/fila/contexto worker.
- [ ] SI-03.15 — Mídia encode único/JPEG/capacidade segura.
- [ ] SI-03.16 — Leitura/pipeline/um browser.
- [ ] SI-03.17 — Uma transferência10e9/full DoD/docs.

**Adiados explicitamente:** source-build FFmpeg/x264, híbrido/remux, estimador adaptativo, crashmatrix/cleanup avançados, matriz três browsers, três repetições/workloads extras. **Não adiados:** título, auth/owner privado, admission/fence/quiescência, capacidade conservadora/ENOSPC, outbox/retry básico, mídia/metadata/JPEG/ready, transferência10GB real e full DoD final. Evidência anterior permanece histórica, não requalificada.

## Plano anterior — SIs/obrigações conflitantes arquivados pela revisão acima

## Objective

Entregar armazenamento MinIO, upload direto de até 10.000.000.000 bytes com rascunho inicial, processamento assíncrono separado, metadados, thumbnail, URL única, streaming progressivo e download privado, com migrations, testes e evidências reproduzíveis.

**Checkpoint:** especificações aprovadas pelo usuário em2026-11-29, incluindo ajustes de criação recuperável, retries duráveis, reservas stale, metadata, throttling e predicate/browser matrix. SIs abaixo são trabalho pendente, não endpoints, tabelas ou serviços já implementados. Naming canônico preservado; UI, publicação, exclusão funcional, HLS e acesso anônimo fora do escopo.

---

## Step Implementations

### SI-03.1 — Instalar dependências e validar configuração

**Description:** Preparar dependências pinadas e configuração tipada de storage/fila sem ativar processamento na API.

**Technical actions:**

1. Instalar no container @nestjs/bullmq12.0.2, bullmq6.7.10, **ioredis5.11.1** e ambos SDK AWS3.1180.0 com versões exatas e lock (per `phase-03-videos/TD-01/02`); revisão aprovada substitui somente ioredis6.1.0 por5.11.1 para respeitar peerOptional ioredis^5.0.4 do TypeORM0.3.28 e ioredis≥5 do BullMQ, mantendo BullMQ6.7.10/TypeORM0.3.28/Nest herdados. Reconfirmar engines/peers e docs antes da instalação efetiva/regressão/bootstrap; ERESOLVE anterior e dry-run44 added/1 changed sem manifest/lock alterados não provam instalação/runtime. Sem force/legacy-peer-deps/upgrade ORM/downgrade BullMQ.
2. Criar factories storage/queue/media/resources em src/config e ampliar env.validation.ts/Joi com endpoints interno/público, região, bucket, credentials e budgets aprovados (per TD-03/06/12); exemplos sem segredos, hosts internos Compose.
3. Configurar testes isolados e scripts/configs da Execution Matrix abaixo sem mudar comandos herdados; reconfirmar versões no container e exigir descoberta não vazia por suite.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Config factories/Joi | Unit/Integration: entradas inválidas e ausência de defaults perigosos | src/config/phase03-config.spec.ts |
| Env validation herdada | Integration: regressão | src/config/env.validation.integration-spec.ts |

**Dependencies:** none

**Acceptance criteria:**

- Inicialização rejeita bucket/endpoint/credencial obrigatórios ausentes sem expor valores secretos.
- Endpoints interno e público independentes permanecem distintos na configuração carregada.
- Container resolve exatamente as cinco versões selecionadas sem alterar Nest/TypeORM herdados.

---

### SI-03.2 — Construir MinIO e preparar storage/broker Docker

**Description:** Disponibilizar infraestrutura local privada com proveniência e recursos medidos.

**Technical actions:**

1. Criar docker/minio/Dockerfile e receita própria ARM64 com MinIO/Go/base/snapshot/ldflags exatamente do cache; verificar SHA, go.mod/go.sum, sumdb e closure autenticada antes do build (per `phase-03-videos/TD-04`).
2. Fazer dois builds limpos, registrar hashes/digests/closure/fontes/AGPL/COMPLIANCE e bootstrap; falha de pin/origem interrompe SI sem imagem alternativa.
3. Adicionar minio e redis7.4.12 pelo digest aprovado ao compose.yaml, bucket privado/bootstrap, healthchecks, AOF/noeviction/maxmemory96MiB e caps TD-12; não aplicar migrations ao banco principal.
4. Criar override opt-in de bind mounts existente-only sob /Users para data/scratch/fixtures e preflight host/container/UID/device_group/seek; sem autocriar diretórios, migrar dados ou alterar Desktop global (per TD-12).

**Tests:** _(empty — Infra; bootstrap, dois builds e mounts verificados nos critérios)_

**Dependencies:** SI-03.1

**Acceptance criteria:**

- MinIO inicia no ARM64 e bucket nega GET anônimo; Redis confirma AOF/noeviction e memória configurada.
- Ambos builds registram origem, binários e digests comparáveis; divergência não é aceita sem explicação/revisão.
- Override rejeita origem ausente e prova leitura/escrita pelo UID previsto sem ocultar dados herdados.
- Inspeção dos containers confirma caps API512MiB/0,5CPU, Redis256MiB/0,25CPU e MinIO1GiB/1CPU.

---

### SI-03.3 — Persistir vídeo, sessão, outbox e reservas

**Description:** Criar schema durável com constraints e limpeza de testes segura.

**Technical actions:**

1. Criar quatro entities conforme Data Model, incluindo execution_attempts/next_attempt_at, FK RESTRICT, bigint JSON string, CHECKs, índices e campos privados (per `phase-03-videos/TD-05/11/12`).
2. Criar migration nova, sem editar histórico, registrar entities no data source e testar up/down/reapply com synchronize:false exclusivamente em DB descartável.
3. Ampliar limpeza child-first dos helpers afetados e guards de isolamento; preservar usuários/canais principais e corrigir constraints órfãs somente nos testes.
4. Acrescentar consulta tipada por usuário em ChannelsService e providers de persistência, sem criação de canal no domínio videos.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Video/UploadSession | Integration: FK/defaults/UNIQUE/size/privacidade | src/videos/video.entity.integration-spec.ts |
| Outbox/Reservation | Integration: counters/constraints | src/videos/processing-state.integration-spec.ts |
| Migrations | Integration: up/down/reapply | src/database/migrations.integration-spec.ts |
| ChannelsService | Unit + Integration: lookup próprio | src/channels/channels.service.spec.ts; src/channels/channels.service.integration-spec.ts |

**Dependencies:** SI-03.1

**Acceptance criteria:**

- Nova sessão nasce com vídeo draft/generation1, prazo24h e tamanho exato; FK impede canal inexistente/exclusão implícita.
- UNIQUE impede identidade/chave/intenção duplicadas e CHECK rejeita size fora1..10e9.
- Up/down/reapply preserva schema herdado e não deixa enums/índices órfãos.
- Canal retornado corresponde somente ao usuário consultado.

---

### SI-03.3.1 — Reservar crescimento de upload e fixtures

**Description:** Preparar ledger global antes de emitir URLs ou gerar mídia real.

**Technical actions:**

1. Criar fundação ResourceAdmissionService com statfs/UID/device_groups/advisory lock/F/H do TD-12 e vínculo opcional upload_session_id; reservas podem anteceder processamento/FFmpeg.
2. Reservar storage multipart/original conservador2I+2MiB por sessão antes de create/sign, fixture/input/smoke antes de I/O; capacity denial mantém201 initiating/IDs e impede assinatura com503 STORAGE_UNAVAILABLE recuperável, sem quota nova.
3. Rastrear URL PUT máxima emitida/escritores externos: expirar lease/sessão não libera reserva; reter enquanto URL válida ou PUT em voo sem prova de quiescência. Abort/list/ausência de atividade confirmada e arquivos reconciliados antes de release sob lock; falta de prova mantém reserva.
4. Integrar reservation em creation/sign/abort e preflight de fixtures dos SIs seguintes; SI-03.7.3 apenas amplia projeção pós-probe e enforcement dinâmico.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Admission inicial | Unit: claims/margens/expiry/URLs | src/processing/upload-admission.service.spec.ts |
| Admission inicial | Integration: DB/statfs/uploads concorrentes | src/processing/upload-admission.service.integration-spec.ts |

**Dependencies:** SI-03.3, SI-03.2

**Acceptance criteria:**

- Dois uploads concorrentes no mesmo device_group competem pelo mesmo F/H sem over-admission.
- Capacidade insuficiente conserva draft/initiating/IDs e não emite PUT; capacidade restaurada permite retomada.
- Expiry/abort com URL ainda válida/PUT ativo mantém reserva até quiescência comprovada; nenhum reclaim baseado apenas em tempo.
- Fixture/build smoke só inicia I/O após preflight/reserva compatível; arquivos existentes não são subtraídos novamente.

---

### SI-03.4.1 — Implementar adapter S3 de controle

**Description:** Encapsular storage real sem bytes no processo API.

**Technical actions:**

1. Criar StorageModule/StorageService com AWS SDK3.1180.0: create/sign/list paginado/complete/abort/HEAD e assinatura GET/HEAD próprios (per `phase-03-videos/TD-02/03/10`).
2. Separar clientes de endpoint interno e origem pública/path-style/região; ContentMD5/signableHeaders obrigatório, PUT900s e leitura300s, sem hostname rewrite.
3. Configurar CORS efetivo no build MinIO com allowlist/ETag/Range; verificar erro em HTTP200 complete e abort com writes em voo.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| StorageService | Integration: MinIO real, MD5/manifesto/HEAD/abort/CORS | src/storage/storage.service.integration-spec.ts |
| StorageModule | Unit: compilation com config real | src/storage/storage.module.spec.ts |

**Dependencies:** SI-03.1, SI-03.2, SI-03.3.1

**Acceptance criteria:**

- PUT correto aceita parte; MD5 ausente/incorreto e bytes corrompidos não produzem parte válida.
- ListParts percorre paginação e HEAD confirma chave/tamanho após complete.
- Origem permitida recebe headers CORS necessários e origem negada não recebe autorização CORS.
- Assinaturas GET e HEAD distintas funcionam no destino sem trocar host/path/query.

---

### SI-03.4.2 — Criar rascunho e recuperar iniciação

**Description:** Entregar criação durável observável, ownership e status privado.

**Technical actions:**

1. Criar VideosService/UploadCreationService: resolver canal próprio, UUID/chaves servidor com retry de colisão, commit draft+initiating antes do create externo (per `phase-03-videos/TD-05/11`).
2. Implementar lease/CAS de iniciação e recuperação após falha entre create e commit; identificar multipart órfão por chave e limpar duplicados sem afetar upload vigente.
3. Serializar201 com IDs/Location mesmo em initiating e status com uploadSession público limitado, metadata whitelist e URLs estáveis nullable; domain errors conforme Error Catalog.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Creation/ownership | Unit: falhas/CAS/colisão | src/videos/upload-creation.service.spec.ts |
| Creation/status | Integration: DB+MinIO e recovery | src/videos/upload-creation.service.integration-spec.ts |
| VideosModule | Unit: DI | src/videos/videos.module.spec.ts |

**Dependencies:** SI-03.3, SI-03.4.1

**Acceptance criteria:**

- Falha externa pós-commit conserva draft/initiating e retorna IDs recuperáveis; polling observa uploading após recuperação.
- Retry deliberado cria novo recurso, sem alegar idempotência não definida.
- Consulta não proprietária revela o mesmo VIDEO_NOT_FOUND de ID inexistente.
- Status não expõe bucket/key/upload_id/tags brutas ou signed URLs.

---

### SI-03.4.3 — Assinar e retomar partes

**Description:** Controlar geometria e renovação sem estender a sessão.

**Technical actions:**

1. Criar UploadPartsService com binding vídeo/sessão/geração/dono, prazo24h, estado uploading e MD5 base64 estrito (per `phase-03-videos/TD-03/11`).
2. Emitir lotes1..12/números únicos e listar todas as páginas; manter upload_id/partNumber ao renovar, TTL900s limitado pelo estado/prazo de emissão.
3. Validar geometria64MiB/150partes/última779264 no limite sem buffering; reconhecer oversize temporário como cleanup, não quota de transporte.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| UploadPartsService | Unit: limites/prazos/binding | src/videos/upload-parts.service.spec.ts |
| UploadPartsService | Integration: MinIO/DB, renew e list | src/videos/upload-parts.service.integration-spec.ts |

**Dependencies:** SI-03.4.2

**Acceptance criteria:**

- Sign retorna somente partes da geometria declarada e headers MD5 correspondentes.
- Renew mantém sessão/uploadId e expires_at original; sessão expirada ou finalizada não emite URL nova.
- List retorna até150 entradas com size decimal, sem parâmetros privados.

---

### SI-03.4.4 — Abortar sessão e reconciliar uploads expirados

**Description:** Persistir intenção de aborto sem exclusão funcional de vídeos.

**Technical actions:**

1. Criar UploadAbortService com claim/CAS aborting, conflito completing/completed e repeated abort idempotente (per `phase-03-videos/TD-05/11`).
2. Confirmar ausência de partes após abort/PUT em voo antes de204, mantendo intenção em I/O ambíguo.
3. Implementar sweeper/reconcile30s de sessões initiating/completing/aborting/expiradas com lease60/heartbeat15 e I/O fora de transação; nunca encurtar resume24h.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Abort/reconcile | Unit: corrida e expiry | src/videos/upload-abort.service.spec.ts |
| Abort/reconcile | Integration: DB/MinIO/PUT em voo | src/videos/upload-abort.service.integration-spec.ts |

**Dependencies:** SI-03.4.3

**Acceptance criteria:**

- Abort confirmado/repetido não deixa multipart e não apaga vídeo/original vencedor.
- Storage indisponível mantém aborting para recuperação, não confirma cleanup fictício.
- Corrida abort/complete tem um estado coerente vencedor, sem concluir operação incompatível.

---

### SI-03.4.5 — Expor controle de upload e status

**Route:** POST /videos/upload-sessions
**Test Specs:** see `nestjs-project/specs/videos-upload-sessions.plan.md`
**Authorization:** JWT obrigatório e owner-only em todas as rotas deste SI.

**Description:** Conectar criação, sign/list/renew, abort e status ao contrato HTTP aprovado.

**Technical actions:**

1. Criar controllers finos/DTOs de create/part-urls/parts/DELETE/status, delegando serviços SI-03.4.2–4 conforme API Contracts e Authorization Matrix (per `phase-03-videos/TD-03/11`).
2. Registrar VideosModule na API, ValidationPipe/filters herdados e Swagger explícito de schemas/status/errors/Location, sem worker root/import.
3. Aplicar limites reais create10/min, mutações120/min e leituras1200/min por identidade autenticada/operação; preservar auth10/min e401 antes de inspeção, sem bypass de benchmark.

**Tests:** _(empty — controller/DTO via E2E externo em Test Specs)_

**Dependencies:** SI-03.4.4

**Acceptance criteria:**

- POST create válido retorna201 com IDs/Location/status real; inválido retorna400 e não cria draft.
- POST part-urls/GET parts retornam200; lote inválido400, estado/prazo inválido409, dono errado404.
- DELETE sessão confirmada retorna204, conflito409 e cleanup ambíguo503; status próprio retorna200.
- Sem JWT todas essas operações retornam401 antes de consultar existência.
- Excesso por operação retorna429; leituras legítimas10req/s não herdam auth10/min; auth mantém limites anteriores.

---

### SI-03.5.1 — Concluir multipart com intenção atômica

**Description:** Validar objeto e congelar manifesto antes do agendamento durável.

**Technical actions:**

1. Criar UploadCompletionService: todas páginas ListParts, números1..N/size/ETag exatos e manifesto congelado, claims curtos/CAS (per `phase-03-videos/TD-03/05`).
2. Tratar complete ambíguo/HTTP200 com erro/NoSuchUpload mediante HEAD identidade/size; retomar completing sem duplicar geração.
3. Commit completed+processing+outbox no mesmo manager; replay idêntico202/estado real, outro manifesto409; integrar recuperação no sweeper.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Completion | Unit: manifesto/estado/falhas | src/videos/upload-completion.service.spec.ts |
| Completion | Integration: DB+MinIO/rollback/replay | src/videos/upload-completion.service.integration-spec.ts |

**Dependencies:** SI-03.4.4

**Acceptance criteria:**

- Partes completas exatas geram uma intenção e estado processing sem esperar mídia.
- Manifesto extra/ausente/tamanho divergente não promove completed.
- Falha após complete remoto recupera via HEAD; rollback DB não perde intenção de recuperação.
- Replay do manifesto original retorna estado atual sem criar novo trabalho; divergente conflita.

---

### SI-03.5.2 — Publicar outbox e reparar broker

**Description:** Entregar evento versionado com retenção durável independente do Redis.

**Technical actions:**

1. Criar ProcessingQueueModule/OutboxDispatcherService com producer Redis finito, payload v1 validado, jobId sem dois-pontos e publicação fora do lock (per `phase-03-videos/TD-01/05`).
2. Claims SKIP LOCKED/lease60/heartbeat15/reconcile30; reconciliar dispatched não terminal após perda Redis, preservar contador de execução e next_attempt_at.
3. Configurar retenção24h/1000 e7d/10000, backoff5s/jitter0,5 e orçamento5 total persistente; publication_attempts separado, terminal+7d.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Dispatcher | Unit: ciclos/retries/terminal | src/processing/outbox-dispatcher.service.spec.ts |
| Dispatcher | Integration: PostgreSQL/Redis real/perda broker | src/processing/outbox-dispatcher.service.integration-spec.ts |
| QueueModule | Unit: DI/config real | src/processing/processing-queue.module.spec.ts |

**Dependencies:** SI-03.5.1, SI-03.2

**Acceptance criteria:**

- Redis indisponível não perde intenção já commitada nem bloqueia resposta de completion atrás de publicação.
- Perda Redis pós-dispatch reconstrói apenas trabalho não terminal elegível sem reset de execution_attempts.
- Registros terminais não geram job novo; retenção broker não elimina intenção DB recuperável.

---

### SI-03.5.3 — Expor conclusão assíncrona

**Route:** POST /videos/:videoId/upload-sessions/:sessionId/completion
**Test Specs:** see `nestjs-project/specs/videos-completion.plan.md`
**Authorization:** JWT e owner-only.

**Description:** Publicar completion202 e replay coerente sem esperar worker.

**Technical actions:**

1. Criar DTO/controller completion com manifesto1..150/ETag≤256, UUID e delegação ao serviço (per `phase-03-videos/TD-05/11`).
2. Documentar202/400/401/404/409/503/429 em Swagger e aplicar limite mutações120/min por identidade/operação, conforme specs.

**Tests:** _(empty — controller/DTO via E2E externo em Test Specs)_

**Dependencies:** SI-03.5.2, SI-03.4.5

**Acceptance criteria:**

- Completion válido retorna202 com IDs/status sem esperar FFmpeg, inclusive com Redis temporariamente indisponível.
- Replay idêntico em completing/completed/ready retorna202/estado atual; manifesto diferente409 UPLOAD_MANIFEST_CONFLICT.
- Body inválido400, sem JWT401, vídeo/sessão não próprios404, conflito abort/prazo409 e resultado remoto ambíguo503.

---

### SI-03.6 — Preparar runtime separado do worker

**Description:** Inicializar contexto Nest sem servidor HTTP e com shutdown limitado.

**Technical actions:**

1. Criar WorkerModule/worker-main.ts com createApplicationContext, configuração e queue worker Redis maxRetriesPerRequest:null, concurrency1; não importar Auth/Swagger/AppModule (per `phase-03-videos/TD-06`).
2. Criar build/entrypoint worker distinto e serviço Compose non-root/read-only, scratch RW,2CPU/2GiB/128PIDs/grace90s; runtime inicia sem consumir enquanto processamento ainda não registrado. Adicionar profile worker-test com mesmo binário/caps/network e dev dependencies/fontes para runners, não HTTP consumer extra ou versão FFmpeg na API.
3. Implementar lifecycle/drain60s, parar claims, manter heartbeat, orçamento externo de close e cancelamento TERM→KILL5s aguardando close; health/readiness do processo sem endpoint HTTP.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| WorkerModule | Unit: DI/contexto sem HTTP | src/processing/worker.module.spec.ts |
| Lifecycle | Unit: deadlines/drain/close | src/processing/worker-lifecycle.service.spec.ts |

**Dependencies:** SI-03.5.2

**Acceptance criteria:**

- Worker inicia separado e não abre porta HTTP; API não inicia consumer nem executa FFmpeg.
- Inspeção confirma concurrency1/caps/UID/grace; SIGTERM conclui ou cancela dentro90s sem falso ACK.
- Payload inválido é rejeitado pelo serviço mesmo sem ValidationPipe HTTP.

---

### SI-03.7.1 — Construir FFmpeg/ffprobe autenticados

**Description:** Disponibilizar binários ARM64 e capacidades reais no worker final.

**Technical actions:**

1. Criar Dockerfile de mídia multi-stage nativo com base/snapshot/raízes exatos, apt autenticada/closure e Go-independent build C do cache (per `phase-03-videos/TD-07/08`).
2. Verificar FFmpeg9.1 SHA+PGP ligado ao primário FCF986EA15E6E293A5644F10B4322F04D67658D8 e x264 commit/archive/tree/SHA, sem alegar PGP deste último; falhar fechado antes de extrair/compilar.
3. Aplicar flags/prefixos/epoch/compiler2jobs selecionados, empacotar loader/closure/fontes/GPL/notices/SBOM em worker, sem enable-nonfree/network/autodetect.
4. Dois builds limpos e bootstrap final: registrar digests/hashes/buildconf/libx264/aac/mjpeg/decoders/filtros/faststart/ffprobe e smoke real pequeno com orçamento de build separado.

**Tests:** _(empty — Infra; binários, proveniência e smoke reais são gates deste SI)_

**Dependencies:** SI-03.6

**Acceptance criteria:**

- Assinatura FFmpeg válida corresponde ao fingerprint pinado; checksum/assinatura inválidos abortam build.
- Worker final executa ffmpeg/ffprobe9.1 ARM64 e dispõe dos encoders/decoders/filtros exigidos.
- Duas construções documentam hashes/closure/digests e fontes/notices locais; divergência ou falta de loader bloqueia SI.
- Fixture pequena confirma probe/encode/faststart/JPEG no container final sem toolchain do host.

---

### SI-03.7.2 — Validar probe e subprocessos limitados

**Description:** Extrair somente metadados confiáveis com I/O limitado e cancelamento seguro.

**Technical actions:**

1. Criar MediaProcessService com spawn shell:false/args servidor/protocolos locais/filho sem secrets; stdout1MiB/stderr tail64KiB e pipes drenados (per `phase-03-videos/TD-07`).
2. Criar MediaProbeService com30s+uma tentativa60s e parsing unknown para MediaProbeResult interno/VideoMetadata público fechados definidos abaixo; vídeo real não attached_pic, duração finita>0, áudio opcional e racionais válidos.
3. Classificar matriz/HDR/interlaced/invalid sem quota duração/resolução/FPS; TERM→KILL5/close e erros sanitizados, watchdog120/deadline max(600,20D).

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Process runner | Unit: limites/cancelamento/close | src/media/media-process.service.spec.ts |
| Probe | Unit: JSON/racionais/matriz | src/media/media-probe.service.spec.ts |
| Probe/process | Integration: binário real/vídeo curto/corrupto | src/media/media-probe.service.integration-spec.ts |
| MediaModule | Unit: DI | src/media/media.module.spec.ts |

**Dependencies:** SI-03.7.1

**Acceptance criteria:**

- Mídia válida produz duration/geometria/racionais finitos e metadata bounded sem tags arbitrárias.
- Predicate recebe profile/level/fieldOrder/AAC profile/bitrate validados; missing/inconsistente não autoriza remux nem estima recursos como zero.
- Áudio-only/attached_pic/corrupto/HDR/interlaced não recebe sucesso falso.
- Output excessivo/hang/cancelamento termina filho e aguarda close sem pool/processo órfão.

---

### SI-03.7.3 — Reservar recursos por dispositivo

**Description:** Impedir admissions inseguras sem quota nova de mídia ou falsa liberação stale.

**Technical actions:**

1. Ampliar ResourceAdmissionService de SI-03.3.1 com estimador pós-probe/fórmulas O/T/H exatas de context TD-12, mantendo reservas de upload/escritores externos e advisory lock (per `phase-03-videos/TD-12`).
2. Reservar etapas download/probe antes de I/O e ampliar após probe para encode/remux/storage/faststart/JPEG; medir timer1s/progress/stat e extensão antecipada sem divisão por zero/N/A.
3. Implementar lease/fence e stale unresolved: reserva permanece até prova de quiescência/close, reclaim sob lock sem dupla contagem de arquivos existentes.
4. Tratar pressão externa/ENOSPC/EIO/extensão negada: parar admissions/cancelar pós-close/failed recuperável/preservar original/vencedor; sem redução de bitrate ou retries extras.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Estimator/admission | Unit: fórmula/progress/N/A/pressão | src/processing/resource-admission.service.spec.ts |
| Ledger | Integration: DB/statfs/claims concorrentes/stale writer | src/processing/resource-admission.service.integration-spec.ts |

**Dependencies:** SI-03.3.1, SI-03.7.2, SI-03.2

**Acceptance criteria:**

- Admissions concorrentes no mesmo dispositivo nunca duplicam F/H ou descontam bytes existentes duas vezes.
- Lease expirada com writer não quiescente mantém crescimento conservador reservado e impede reclaim inseguro.
- Extensão insuficiente interrompe tentativa sem apagar original/promover ready; nova tentativa exige capacidade comprovada.
- N/A/rajada/arquivo externo é tratado sem reservar zero ou impor quota de input/output.

---

### SI-03.7.4 — Gerar e validar playback híbrido

**Description:** Produzir MP4 normalizado ou remux comprovadamente elegível antes de ready.

**Technical actions:**

1. Criar PlaybackService/predicate conforme Events: profile/level consistente/SDR/progressivo/yuv420p/SAR/orientação/áudio; campo duvidoso normaliza (per `phase-03-videos/TD-08`).
2. Implementar remux/encode libx264 veryfast CRF23, profile High/level calculado, padding mínimo/SAR1:1, cores/proporção/orientação corretas/AAC128k estéreo ou sem áudio; MP4 seekable+faststart, sem teto novo.
3. Decodificar output inteiro inclusive remux, re-probe e persistir metadata playback real somente após validação; integrar progress/extensões/cancelamento ao admission.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Playback predicate | Unit: casos elegíveis/normalização | src/media/playback.service.spec.ts |
| Playback | Integration: FFmpeg/remux/encode/rotated/noaudio/corrupt | src/media/playback.service.integration-spec.ts |

**Dependencies:** SI-03.7.3

**Acceptance criteria:**

- Remux elegível e encode alternativo geram MP4 faststart integralmente decodificável com metadata correta.
- Rotação/SAR/dimensões ímpares/áudio multicanal são normalizados sem dupla rotação/stretch/upscale arbitrário.
- Output truncado ou decode inválido não é considerado apto para ready.

---

### SI-03.7.5 — Gerar JPEG determinístico

**Description:** Produzir thumbnail validada incluindo vídeos curtos e fallback.

**Technical actions:**

1. Criar ThumbnailService: timestamp min(1,D/2), fallback primeiro decodificável,640×360 sem upscale/stretch, orientação/proporção corretas e mjpeg q3 (per `phase-03-videos/TD-09`).
2. Limitar operação inteira incluindo fallback30s/JPEG2MiB e decodificar imagem/dimensões; integrar reservation/cancelamento/close, sem placeholder.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| ThumbnailService | Unit: seek/fallback/deadline | src/media/thumbnail.service.spec.ts |
| ThumbnailService | Integration: JPEG real/curto/rotated | src/media/thumbnail.service.integration-spec.ts |

**Dependencies:** SI-03.7.4

**Acceptance criteria:**

- Vídeos curtos e rotacionados produzem JPEG decodificável≤2MiB dentro do bounding box sem distorção/upscale.
- Seek sem frame usa fallback dentro do deadline total; nenhum frame válido produz falha observável.
- Falha thumbnail nunca resulta em ready ou placeholder falso.

---

### SI-03.7.6 — Processar com fence e retries duráveis

**Description:** Orquestrar fluxo real até ready sem exactly-once fictício.

**Technical actions:**

1. Criar VideoProcessingService/consumer fino: validar payload v1/ref DB, admission antes de claim, incrementar execution_attempts/fence atomicamente, lease60/heartbeat15 (per `phase-03-videos/TD-05/06`).
2. Download streaming original para scratch com SHA256/size, probe/playback/JPEG e upload outputs imutáveis por geração/fence com verificação HEAD; API nunca transporta mídia.
3. CAS ready somente após decode integral/metadados/JPEG/output válido e lease vigente; ACK após resultado durável, descartar stale sem alterar vencedor.
4. Persistir failed recuperável/next_attempt_at/exponential5s/jitter0,5 e terminal após permanente/quinta execução; reconciler/broker repair não reseta orçamento, shutdown cancela e aguarda close.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Processing service | Unit: fence/budget/ACK/transições | src/processing/video-processing.service.spec.ts |
| Processing service | Integration: DB/Redis/MinIO/FFmpeg até ready/failed | src/processing/video-processing.service.integration-spec.ts |

**Dependencies:** SI-03.7.5, SI-03.6, SI-03.5.3

**Acceptance criteria:**

- Fixture válida chega a ready com SHA256 original/duration/metadata/playback/JPEG, e inválida a failed sem bytes expostos.
- Duplicação/lease perdida impede commit tardio; somente fence vencedor define URLs/metadata.
- Cinco execuções totais esgotam intenção mesmo após perda Redis/crash; permanente não retenta.
- Falha transitória anterior permite failed→processing somente com CAS/admission e data elegível.

---

### SI-03.7.7 — Reconciliar crashes e limpar perdedores

**Description:** Recuperar interrupções distribuídas e remover apenas temporários elegíveis.

**Technical actions:**

1. Criar ProcessingReconcilerService30s para processing/failed recuperável/lease expirada, mantendo orçamento durável e exigindo quiescência do writer antes de liberar reservation (per `phase-03-videos/TD-05/12`).
2. Criar cleanup de scratch/outputs perdedores sem lease+24h e outbox terminal+7d, reconsultando referências/fence/leases sob claim antes de remover.
3. Exercitar kill/restart em download/FFmpeg/upload/CAS/ACK e publicação/complete ambiguidades, protegendo original/vencedor e sem deletion funcional.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Reconciler/cleanup | Unit: idade/referência/quiescência | src/processing/processing-reconciler.service.spec.ts |
| Recovery | Integration: crash/Redis loss/late fence/cleanup | src/processing/processing-recovery.integration-spec.ts |

**Dependencies:** SI-03.7.6

**Acceptance criteria:**

- SIGKILL/restart recupera trabalho não terminal sem multiplicar tentativas nem promover resultado antigo.
- Cleanup preserva original/vencedor/lease ativa e elimina apenas perdedor elegível após24h.
- Outbox recuperável permanece além de dispatched_at e só é removida após terminal+7d.
- Reserva stale writer vivo não é liberada por tempo apenas.

---

### SI-03.8 — Resolver stream, download e thumbnail

**Route:** GET /videos/:videoId/stream
**Test Specs:** see `nestjs-project/specs/videos-stream.plan.md`
**Authorization:** JWT/owner-only; bytes somente ready.

**Description:** Expor URL estável e redirects GET/HEAD assinados sem proxy de bytes.

**Technical actions:**

1. Criar VideoReadService e controllers finos GET/HEAD stream/download/thumbnail conforme API Contracts/Authorization Matrix (per `phase-03-videos/TD-10/11`).
2. Validar Range único GET sintaticamente, malformed/multiple400; HEAD ignora Range/assina HEAD próprio,307/no-store/TTL300s.
3. Assinar content types/inline ou attachment sanitizado no destino e usar playback/JPEG vencedor; Swagger e throttling leituras1200/min por identidade/operação.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| ReadService/Range | Unit: parsing/estado/dono/disposição | src/videos/video-read.service.spec.ts |
| ReadService | Integration: DB+MinIO/GET/HEAD/Range | src/videos/video-read.service.integration-spec.ts |

**Dependencies:** SI-03.4.5, SI-03.4.1

**Acceptance criteria:**

- Owner ready recebe307/no-store nas três rotas e GET/HEAD; draft/processing/failed409, não owner404, sem JWT401.
- Range malformed/multiple GET retorna400 INVALID_RANGE; válido segue storage206/416 com bytes corretos; sem Range200.
- HEAD usa assinatura própria e destino sem body; download playback possui attachment sanitizado no destino.
- Expiração exige resolver novamente para novo request, sem promessa de revogar bearer já emitido.

---

### SI-03.9 — Validar interop e reprodução real

**Description:** Comprovar fluxo pequeno integral e compatibilidade browser sem criar UI de vídeos.

**Technical actions:**

1. Preparar harness real em DB/bucket/prefixo/fila exclusivos e fixtures5–30s≤64MiB sob admission, sem mocks para limites externos (per `phase-03-videos/TD-02/03/07/10`).
2. Executar create→PUT MD5→complete202→worker→ready→Range/download/JPEG, CORS/ETag e corrupção/replay/abort/restart; verificar checksum/tamanhos e cleanup.
3. Criar página HTML descartável do harness servida pelo container de teste, sem app frontend, e procedimento manual verificável Safari macOS/Chromium/Firefox (play/seek/remux/encode720p/1080p/rotated/noaudio). Registrar browser/version/hash/timestamps/resultados reais em artefato de qualificação; suite opt-in valida referências/bytes e rejeita matriz incompleta. Sem host Node/npm, nova biblioteca de automação ou promessa universal.
4. Registrar status/headers/bytes/digests/caps/mounts e resultados sem signed URLs/segredos; implementar script/config test:phase03:browser da matriz de execução abaixo. Browser ausente/incompatível bloqueia SI, não skip aprovado ou fallback.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Fluxo multissistema | Integration: real stack | src/processing/video-pipeline.integration-spec.ts |
| Browser/media | Integration: harness browser e mídia real | test/media-browser.integration-spec.ts |

**Dependencies:** SI-03.7.7, SI-03.8

**Acceptance criteria:**

- Fluxo real pequeno termina ready com hashes/metadados/JPEG/Range/download corretos.
- Cada browser qualificado reproduz e faz seek da matriz declarada; não verificado é reportado como bloqueio, não sucesso.
- Integridade/CORS/erro/cleanup e recovery são demonstrados no build selecionado, não somente mocks.

---

### SI-03.10 — Medir transferência real10GB

**Description:** Demonstrar fronteira de upload e performance integral com execução exclusiva.

**Technical actions:**

1. Criar gerador/cliente/harness streaming no container e scripts explícitos opt-in de carga separados da suite rápida; origem fixture existente autorizada, sem arquivo gigante versionado (per `phase-03-videos/TD-12`).
2. Preflight real host/mounts/VM/UID/device_groups/H/serviços/reservas antes de gerar10e9, seguindo fórmulas e extensão; insuficiência bloqueia carga, não dispensa entrega.
3. Transferir mídia válida exatamente10e9/150partes/MD5/SHA256 até ready e workload representativo remux/encode separado; três repetições mesmas caps/rotas10req/s/max20inflight/baseline.
4. Registrar p95≤baseline+100ms E≤300ms/p99≤1s/zero5xx inesperado-timeout/RSSAPI≤baseline+100MiB, CPU/eventloop/disco/throughput/retries/Range/JPEG/download/cleanup.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| Benchmark harness | Unit: métricas/limiares/geração streaming | src/test/phase03-benchmark.spec.ts |
| Carga10GB | Integration opt-in exclusiva fora de npm test | test/load/video-10gb.load-spec.ts |

**Dependencies:** SI-03.9

**Acceptance criteria:**

- Três transferências reais10e9 terminam ready com hashes/tamanho/thumbnail/stream/download comprovados.
- Cada repetição cumpre todos os limiares aprovados nas janelas completas de upload e processamento.
- Workload remux/encode representativo é medido além de fixture MP4 free de fronteira.
- Falha de recursos/limiares mantém entrega bloqueada; não é substituída por fixture pequena ou benchmark parcial.

---

### SI-03.11 — Fechar documentação e regressão integral

**Description:** Entregar rastreabilidade/evidência real sem alegar runtime apenas pela aprovação do plano.

**Technical actions:**

1. Exportar OpenAPI no container e verificar schemas/status/errors de vídeos preservando auth (per `openapi-docs-nestjs/TD-01/02/03`); sem UI/BFF novo.
2. Atualizar README/CLAUDE/backend docs/preflight/progress e matriz requisito→TD→SI→teste/evidência→arquivo real; distinguir código/build/licença/benchmark e limites de suporte.
3. Executar full unit/integration/E2E conforme Execution Matrix (worker-test após mídia existir), tsc --noEmit, lint/build e worker bootstrap finais em isolamento; revisão read-only de segurança/diff/segredos/scope.
4. Preparar resumo para PR dev e commits focados somente quando autorizados, preservando alterações prévias e sem push/merge automático.

**Tests:**

| Artifact | Layer | Test file |
| --- | --- | --- |
| OpenAPI | Integration: contrato gerado e auth preservada | src/videos/videos-openapi.integration-spec.ts |

**Dependencies:** SI-03.10

**Acceptance criteria:**

- OpenAPI exportado descreve rotas/DTOs/status de vídeos sem modificar contrato auth existente.
- Suite completa/typecheck/lint/build/bootstrap finais terminam sem erros e com evidência observável.
- Cada capacidade do desafio tem código e teste/evidência real referenciados, inclusive benchmark obrigatório.
- Diff final não contém secrets, fixtures gigantes, UI fora de escopo ou alterações globais Docker.

---

## Technical Specifications

### Data Model

Nomes novos abaixo são propostas de implementação derivadas dos TD-03/05/11/12; nomes de estados já decididos são preservados. Toda FK para canal referencia o UUID existente em `channels.id`. Sem cascata que apague originais/vídeos implicitamente.

#### Video — tabela proposta `videos`

| Field | Type | Constraints |
| --- | --- | --- |
| id | uuid | PK gerada; identidade estável também usada na URL; UNIQUE/PK e retry de colisão |
| channel_id | uuid | NOT NULL, FK channels.id, RESTRICT |
| title | varchar(255) | Override vigente: obrigatório trim1–255,NOT NULL/CHECK,implementado SI-03.12/migration1796068713423; contrato HTTP/schema de rota pending SI-03.13 |
| status | varchar | NOT NULL, CHECK draft/processing/ready/failed; default draft |
| generation | integer | NOT NULL, positivo, default 1 |
| original_key | text | NOT NULL, UNIQUE, gerada pelo servidor |
| original_size | bigint | NOT NULL, CHECK 1..10000000000; string decimal no JSON |
| original_sha256 | varchar(64) | nullable até worker calcular e persistir SHA-256 streaming |
| duration | double precision | nullable antes do processamento; finita e >0 quando ready |
| metadata | jsonb | nullable; objeto validado, sem stderr bruto, credenciais ou URLs |
| playback_key / thumbnail_key | text | nullable; chaves imutáveis por geração/tentativa |
| playback_size | bigint | nullable; positivo quando ready; não limitar output a tamanho do input |
| failure_code | varchar | nullable; código sanitizado, não stacktrace |
| processing_fence | bigint | monotônico, default 0; somente CAS vigente pode finalizar |
| lease_until | timestamptz | nullable; claim/heartbeat condicionados a geração e fence |
| created_at / updated_at | timestamptz | NOT NULL, timestamps UTC |

**Relations:** Channel tem muitos Video; ownership consultado em ChannelsService, nunca escolhido pelo cliente. **Indexes:** channel_id/status; status/lease_until para reconcile. `ready` exige playback e JPEG íntegros, duração/metadados válidos e fence vigente. Atualização de tamanho/status/output deve ser atômica.

**Metadata proposta:** objeto fechado `{ original, playback }`; cada lado contém `container`, `videoCodec`, `width`, `height`, `displayWidth`, `displayHeight`, `rotation`, `sampleAspectRatio: { numerator, denominator }`, `frameRate: { numerator, denominator }`, `duration` em segundos, `pixelFormat`, `colorSpace`, `colorTransfer`, `colorPrimaries`, `audio` nullable (`codec`, `channels`, `sampleRate`). Números finitos, dimensões/denominadores positivos; strings allowlisted ou nullable quando opcionais. Sem tags livres, URLs ou JSON ffprobe bruto; máximo64KiB serializados. Original descreve mídia recebida, playback a saída validada; campos de vídeo/duração/playback obrigatórios para ready.

**MediaProbeResult interno:** objeto fechado≤64KiB, não resposta HTTP: `metadata` (lado original acima), `videoStreamIndex` inteiro≥0, `audioStreamIndex` inteiro≥0 ou null, `attachedPicture` boolean, `h264Profile` Baseline/Main/High/unsupported/null, `h264Level` inteiro positivo (unidades de décimos) ou null, `fieldOrder` progressive/interlaced/unknown, `videoBitRate` número finito>0 bit/s ou null, `aacProfile` LC/unsupported/null, `hdr` true/false/unknown e `colorEvidenceComplete` boolean. Extrair somente campos allowlisted de ffprobe unknown; bitrate ausente usa8I/D na estimativa, não zero. Level/profile/SDR/field-order incertos impedem remux; falta de metadados essenciais impede ready, não substituição por zero. Detectar HDR/interlaced da evidência real e rejeitar conforme matriz aprovada; unknown não afirma SDR para remux. Informação interna persiste apenas conforme necessidade de tentativa, jamais raw JSON.

**Nullability/enums públicos:** container mp4/mov/matroska/webm; videoCodec h264/hevc/vp8/vp9; pixelFormat identificador ASCII `[a-z0-9_]{1,32}` validado contra formatos reportados pelo binário pinado, playback obrigatoriamente yuv420p. colorSpace bt709/bt470bg/smpte170m/bt2020nc/bt2020c/rgb/null; colorTransfer bt709/smpte170m/iec61966-2-1/linear/smpte2084/arib-std-b67/null; colorPrimaries bt709/bt470bg/smpte170m/bt2020/null (valores HDR conhecidos usados para rejeição, não aceitação). Valores desconhecidos de cor viram null, nunca autorizam remux sem evidência SDR. Width/height/display/duration/pixelFormat/racionais/rotation não-null no lado presente; rotation número finito normalizado[0,360); SAR/frameRate números inteiros seguros/numerador e denominador>0, reduzir fração, sem strings `0/0`/NaN. Audio null significa ausência; se presente codec aac/pcm/opus/vorbis, channels/sampleRate inteiros>0 não-null. `playback` null antes da saída validada, ambos lados presentes em ready. Campos de cor podem continuar null quando ausência de sinalização legítima validada, sem inventar cores; normalização usa política SDR conhecida e registra output efetivamente observado.

#### UploadSession — tabela proposta `video_upload_sessions`

| Field | Type | Constraints |
| --- | --- | --- |
| id | uuid | PK, servidor |
| video_id / generation | uuid / integer | FK videos.id RESTRICT; UNIQUE video_id/generation |
| status | varchar | CHECK initiating/uploading/completing/completed/aborting/aborted/expired |
| upload_id | text | nullable até create confirmado; privado, não ID de autorização |
| expected_size / part_size / part_count | bigint / integer / integer | tamanho igual ao declarado; parte 67108864; contagem ceil(size/part_size) |
| manifest | jsonb | nullable; array ordenado congelado de partNumber/etag; imutável após completing |
| expires_at | timestamptz | created_at +24h absolutas; renovar URL não prolonga |
| lease_token / lease_until | uuid / timestamptz | nullable; serializar complete/abort/reconcile sem I/O sob lock |
| created_at / updated_at | timestamptz | NOT NULL |

**Indexes:** status/expires_at; status/lease_until. Claims curtos e transições CAS: I/O MinIO sempre fora da transação. Recuperar create órfão e complete ambíguo usando chave/identidade/tamanho; não inferir sucesso só por ausência de upload_id.

#### ProcessingOutbox — tabela proposta `video_processing_outbox`

| Field | Type | Constraints |
| --- | --- | --- |
| id | uuid | PK; identidade da intenção durável |
| video_id / generation | uuid / integer | FK videos.id RESTRICT; UNIQUE video_id/generation/event_type |
| event_type / payload_version | varchar / integer | processing-requested / 1 |
| payload | jsonb | IDs/geração/referência imutável; validado na produção e consumo |
| available_at / dispatched_at | timestamptz | dispatched_at nullable, não terminal |
| lease_token / lease_until | uuid / timestamptz | claims SKIP LOCKED; CAS para marcação após publicação |
| publish_attempts | integer | contador; tentativas finitas por ciclo, sem perder intenção |
| terminal_at / created_at | timestamptz | terminal_at nullable; reter até terminal+7d |

**Transaction:** sessão completed + vídeo processing + outbox no mesmo manager TypeORM. **Indexes:** available_at/lease_until/terminal_at. Outbox permanece reconciliável após perda do broker, mesmo com dispatched_at preenchido.

**Orçamento durável de execução:** adicionar `execution_attempts` inteiro default0 e `next_attempt_at` timestamptz. Incrementar atomicamente somente ao adquirir fence para execução real; redispatch/stalled/replay não reinicia contador. Máximo5 execuções totais por intenção/geração, incluindo recuperação após crash. Permanentes ou quinta falha viram terminal; transitórias anteriores ficam failed recuperável com próxima tentativa agendada, retornando a processing por CAS+admission. Falta de admission antes de claim adia sem consumir execução. `terminal_at` somente em ready, permanente ou orçamento esgotado; limpeza terminal+7d não elimina intenção recuperável. Attempts BullMQ não substitui contador persistente.

#### ResourceReservation — tabela proposta `video_resource_reservations`

| Field | Type | Constraints |
| --- | --- | --- |
| id / video_id / generation | uuid / uuid / integer | PK e FK RESTRICT; reserva vinculada ao trabalho |
| upload_session_id | uuid | nullable FK video_upload_sessions.id RESTRICT; vínculo das reservas de upload |
| writer_state / last_signed_put_expires_at | varchar / timestamptz | reserved/active/unresolved/quiescent/released; prazo máximo URL nullable, não prova de close |
| device_group | varchar | identificação lógica do dispositivo físico configurada/validada nos mounts |
| fence / lease_until | bigint / timestamptz | fence vigente; reservas sem lease reconciliadas com arquivos antes de liberar |
| projected_bytes / materialized_bytes | bigint / bigint | não negativos; descontar só crescimento ainda não materializado |
| created_at / updated_at | timestamptz | NOT NULL |

**Admission:** advisory lock transacional por device_group, soma de reservas ativas, comparação com statfs do UID real. Timer 1s/reports reavaliam projeção; reserva falha não implica quota de input nem output truncado. Fórmulas, margens e envelopes são os selecionados no [TD-12 consolidado](context.md). Testar concorrência, crash, ledger stale e alocação externa. Não comparar device IDs numéricos host/Linux como se fossem o mesmo namespace.

**Lease expirada não libera reserva automaticamente:** writer stale ainda pode alocar disco. Incluir reservas expiradas não reconciliadas até provar close/terminação/quiescência e contabilizar arquivos reais. Reclaim/liberação sob lock device_group; fence protege commit, não crescimento físico. Sem dupla reserva insegura; F atual já inclui bytes existentes, sem descontá-los novamente.

### API Contracts

Backend Nest apenas; caminhos e DTOs novos propostos neste checkpoint. Sem BFF novo. Todos os JSON têm tamanho limitado de control plane; nenhuma rota recebe conteúdo de vídeo. IDs de vídeo/sessão são UUIDs; `size` decimal string evita coerção de bigint, convertido com validação antes da persistência. Datas ISO-8601 UTC. DTOs e respostas documentados explicitamente em Swagger, preservando exportação existente.

**Throttling proposto para revisão:** preservar limites auth; leituras/status/resolvers1200/minuto por identidade; mutações120/minuto; create10/minuto. Configuração real da aplicação, não bypass do benchmark; manter JWT/ownership. HTTP429 herdado quando excedidos; carga10req/s usa leituras dentro dos limites. Confirmar APP_GUARD global: limite herdado10/minuto não está restrito a auth controllers.

#### POST /videos/upload-sessions (SI-03.4.5)

**Request headers:** Authorization: Bearer JWT; Content-Type: application/json.
**Request body:** `size`: string decimal 1..10000000000; `filename`: string não vazia, até255 caracteres, sem separadores/control chars; nome não vira object key. Canal resolvido pelo usuário autenticado.
**Response 201:** `videoId`, `sessionId`, `status` (initiating ou uploading), `videoStatus: draft`, `partSize: 67108864`, `partCount`, `expiresAt`, Location para status. Commit define recurso criado, não readiness storage: falha externa mantém initiating recuperável e devolve IDs/201, nunca afirma uploading. Cliente observa status; reconcile conclui iniciação. Falha antes do commit não devolve recurso criado.
**Error responses:** 400 validação/tamanho; 401 auth; 409 canal/estado; 503 infraestrutura indisponível antes de recurso durável,429 limite. Falha de create storage pós-commit retorna201 initiating/IDs, não503 que esconda recurso. Repetir criação deliberadamente cria nova sessão/vídeo; não fingir idempotência sem chave definida.

#### POST /videos/:videoId/upload-sessions/:sessionId/part-urls (SI-03.4.5)

**Request headers:** Authorization: Bearer JWT; Content-Type: application/json.
**Request body:** `parts`: array1..12 de `{ partNumber: integer, contentMD5: string }`; números únicos1..partCount, MD5 base64 estrito de16 bytes.
**Response 200:** `parts`: `{ partNumber, url, expiresAt, headers: { 'Content-MD5': string } }[]`. TTL900s; reautorizar cada emissão/renew, mesma geometria/upload_id. URLs privadas/bearer não entram em logs.
**Error responses:** 400 DTO/partes; 401 auth; 404 não dono/inexistente; 409 estado/prazo; 503 storage.

#### GET /videos/:videoId/upload-sessions/:sessionId/parts (SI-03.4.5)

**Request headers:** Authorization: Bearer JWT.
**Request query parameters:** nenhum; servidor percorre todas as páginas ListParts, resposta máxima150 partes para o limite selecionado.
**Response 200:** `parts`: `{ partNumber, etag, size }[]`; size string decimal. Sem bucket/key/upload_id expostos; sessão uploading dentro24h.
**Error responses:** 401 auth; 404 não dono/inexistente; 409 estado/prazo; 503 storage.

#### POST /videos/:videoId/upload-sessions/:sessionId/completion (SI-03.5.3)

**Request headers:** Authorization: Bearer JWT; Content-Type: application/json.
**Request body:** `parts`: array1..150 de `{ partNumber, etag }`, sem duplicatas, em ordem1..N e ETags opacos não vazios (limite256 caracteres). Conferir manifesto com todas as páginas/tamanhos, congelar antes de completar; HEAD identidade/tamanho antes do commit.
**Response 202:** `videoId`, `sessionId`, `status`, `videoStatus`; nunca esperar FFmpeg. Mesmo manifesto em completing/completed retorna o estado atual sem nova execução lógica; ready também é estado válido no replay.
**Error responses:** 400 DTO; 401 auth; 404 não dono/inexistente; 409 manifesto/partes/estado/prazo/complete-versus-abort; 503 I/O indisponível/resultado ainda ambíguo. Reconcile mantém intenção, sem inferir sucesso de timeout/NoSuchUpload.

#### DELETE /videos/:videoId/upload-sessions/:sessionId (SI-03.4.5)

**Request headers:** Authorization: Bearer JWT.
**Response 204:** aborto confirmado ou já aborted/expired com cleanup confirmado; sem conteúdo. Não é exclusão funcional de vídeo. Estado completed/completing incompatível →409; aborto em curso ou storage indisponível →503, com intenção aborting persistida para reconciler. PUT em voo pode exigir novo abort/list antes de confirmar cleanup.
**Error responses:** 401 auth; 404 não dono/inexistente; 409 estado; 503 storage.

#### GET /videos/:videoId (SI-03.4.5)

**Request headers:** Authorization: Bearer JWT.
**Response 200:** `id`, `status`, `generation`, `size`, `duration` nullable, `metadata` nullable validado, `failureCode` nullable, `createdAt`, `updatedAt`, `uploadSession: { id, status, expiresAt }` nullable, `streamUrl`, `downloadUrl`, `thumbnailUrl` (URLs estáveis, não assinaturas; nullable antes de ready). SessionId de controle não é segredo; upload_id/bucket/key privados. Permite observar initiating sem listagem funcional de vídeos.
**Error responses:** 401 auth; 404 não dono/inexistente.

#### GET/HEAD /videos/:videoId/stream (SI-03.8)

**Request headers:** Authorization: Bearer JWT; Range opcional para GET.
**Response 307:** Location com assinatura GET ou HEAD correspondente por300s; Cache-Control:no-store; sem bytes. GET sem Range →200 no destino; Range único bounded/open-ended/suffix →206/416 conforme storage. HEAD aplicação ignora Range e não tem body. Playback video/mp4/inline no destino.
**Error responses:** 400 Range malformed/múltiplo na aplicação; 401 auth; 404 não dono/inexistente; 409 não ready; 503 signing/storage. URLs bearer não são imediatamente revogadas por logout; resolver novamente para novos requests expirados.

#### GET/HEAD /videos/:videoId/download (SI-03.8)

**Request headers:** Authorization: Bearer JWT; Range opcional para GET.
**Response 307:** mesmo protocolo GET/HEAD/Range do stream, mas Content-Disposition:attachment sanitizado no destino, representação de playback, nunca original. No-store no resolver.
**Error responses:** 400/401/404/409/503 com os mesmos critérios de stream.

#### GET/HEAD /videos/:videoId/thumbnail (SI-03.8)

**Request headers:** Authorization: Bearer JWT; Range opcional para GET.
**Response 307:** assinatura correspondente300s/no-store; image/jpeg no destino; mesmo protocolo HEAD e Range. Nenhum placeholder antes de ready.
**Error responses:** 400/401/404/409/503 conforme resolvers anteriores.

#### Validation Rules

- Auth precede existência/ownership/estado; verificar videoId/sessionId pertencentes entre si e à geração vigente, sem consulta TypeORM com undefined.
- Sessão24h absoluta, parte64MiB, última pelo restante; 150partes no limite, última779264bytes. Tamanho final exato; excesso temporário reconhecido/limpo, não prometido como quota de tráfego.
- MD5 obrigatório assinado via ContentMD5/signableHeaders; ETag não é hash total. SHA-256 streaming do original no worker.
- Whitelist e transformação DTO do projeto, sem testes isolados de decorators; contratos HTTP E2E e storage real. Erros preservam `{ statusCode, error, message }`.

### Authorization Matrix

| Endpoint/operação | Anonymous | Authenticated non-owner | Owner |
| --- | --- | --- | --- |
| Create | 401 | canal resolvido pelo próprio usuário | 201 se canal e DTO válidos |
| Sign/renew/list | 401 | 404 | uploading dentro prazo; senão409 |
| Complete | 401 | 404 | manifesto válido ou replay idêntico; conflitos409 |
| Abort | 401 | 404 | estado compatível/idempotente; conflito409 |
| Status | 401 | 404 | 200 em todos os estados |
| Stream/download/JPEG GET/HEAD | 401 | 404 | 307 somente ready; senão409 |

Fonte: TD-05/10/11. UUID opaco não autoriza; guard global herdado permanece. Serviços detêm business ownership, controllers/consumers delegam. Revogação imediata de signed URL não é prometida.

### Error Catalog

Nomes novos propostos para review; envelope herdado usa **error**, não errorCode. `message` conserva tipo do filtro herdado; validação global não muda contrato de auth.

| error | HTTP | Trigger |
| --- | --- | --- |
| VIDEO_NOT_FOUND | 404 | ID inexistente ou não proprietário, indistinguíveis |
| CHANNEL_NOT_AVAILABLE | 409 | canal próprio não disponível |
| VIDEO_NOT_READY | 409 | resolver em draft/processing/failed |
| UPLOAD_STATE_CONFLICT | 409 | estado/prazo/geração incompatível, corrida abort/complete |
| UPLOAD_MANIFEST_CONFLICT | 409 | replay com outro manifesto ou partes divergentes |
| INVALID_UPLOAD_SIZE | 400 | tamanho fora1..10e9/decimal inválido |
| INVALID_RANGE | 400 | Range GET malformado ou multirange |
| STORAGE_UNAVAILABLE | 503 | storage/signing indisponível ou complete ainda ambíguo |
| erro throttler herdado | 429 | limite por operação excedido |
| MEDIA_UNSUPPORTED | sem HTTP novo | worker rejeita HDR/interlaced ou matriz incompatível; failed |
| MEDIA_INVALID | sem HTTP novo | probe/duração/decode/JPEG inválidos; failed |
| PROCESSING_TIMEOUT | sem HTTP novo | deadline/watchdog/cancelamento; failed recuperável conforme causa |
| RESOURCE_EXHAUSTED | sem HTTP novo | falta reserva/extensão, ENOSPC/EIO; preservar original e intenção |

Auth401 e erro ValidationPipe400 são herdados, não substituídos. Não tratar broker indisponível como perda da intenção já commitada. Erros transitórios retentáveis e permanentes separados; sem catch silencioso ou stacktrace em payload/status.

### Events/Messages

#### video.processing-requested.v1 (SI-03.5.2/03.6/03.7.6)

**Payload:** objeto `{ version: 1, outboxId: uuid, videoId: uuid, generation: integer, originalKey: string }`. Validar explicitamente no consumidor; nenhuma URL/credencial/bytes. JobId determinístico sem `:`: `video-{videoId}-g{generation}`; dedup não substitui fencing.
**Producer:** dispatcher de outbox; commit publishing não segura lock durante Redis. Claim curto SKIP LOCKED/lease60s/heartbeat15s; reconciler30s, ciclos finitos, outbox até terminal+7d.
**Consumer:** worker Nest separado; reconsulta estado/originalKey, adquire fence monotônico e reserva antes de processar; eventos stale não promovem output. API não importa consumer/FFmpeg root.
**Trigger:** completed+processing+outbox atomicamente após manifesto/HEAD confirmados.
**Delivery semantics:** pelo menos uma vez, sem exactly-once; output imutável por geração/fence, ready por CAS após decode integral/metadados/JPEG e upload validado; ACK somente após resultado durável ou descarte stale comprovado.
**Retries:**5 transitórias, exponential5s/jitter0,5; permanente UnrecoverableError. Fila completed24h/1000 e failed7d/10000, independente de outbox. Perda Redis pós-dispatch repara processamento não terminal; registros terminais não geram trabalho novo.
**Shutdown:** concurrency1/drain60s/grace90s, renovar lease no drain; TERM→KILL5s/close antes de limpar; SIGKILL recuperado por fence/lease. Não esperar worker.close indefinidamente além da grace.

#### Infraestrutura, processamento e evidência vinculados aos eventos

- Build recipes e pins aprovados em [library-refs.md](library-refs.md); FFmpeg PGP/apt autenticada e fontes fixas, dois builds limpos e closure real devem ser provados no SI, não inferidos desta especificação.
- Media: matriz/SDR progressivo/8bit420/AAC-LC, remux somente sem transformação de orientação/SAR/áudio; conservadoramente normalizar se predicate não comprovar compatibilidade. Libx264 veryfast/CRF23, AAC128k/stereo; sem quota duração/resolução/FPS. Testar Safari/Chrome/Firefox via fixtures/browser quando aplicável, sem nova UI.
- Predicate remux proposto: H.264 Baseline/Main/High (não High10/422/444), yuv420p8bit, SDR progressivo, SAR1:1, rotação0, dimensões pares, level explícito consistente com geometria/FPS/bitrate segundo H.264; áudio ausente ou AAC-LC≤2canais. Campo ausente/duvidoso exige normalização. Normalizar preservando orientação/proporção SDR, padding mínimo para dimensões ímpares, SAR1:1/yuv420p, profile High/level calculado compatível, AAC-LC estéreo; sem teto fixo de entrada. Browser matrix: Safari macOS/Chromium/Firefox correntes com versões registradas e fixtures720p/1080p, curtas/rotacionadas/sem áudio, remux/encode. Não prometer suporte universal fora da matriz provada; falha de compatibilidade reabre specs sem quota/downgrade silencioso.
- Thumbnail min(1,D/2), fallback primeiro decodificável,640×360 sem upscale,q3,30s incluindo fallback,≤2MiB; decode saída inteira inclusive remux antes de ready.
- Probe30s+60s/stdout1MiB/stderr64KiB; child spawn sem shell/rede/segredos; watchdog120s e deadline max(600s,20D). Log sanitizado com IDs/fence e sem signed URL.
- Admission por dispositivo: fórmulas exatas e re-reserva do TD-12 em [context.md](context.md); caps API512MiB/0,5CPU, Redis256MiB/0,25CPU/maxmemory96MiB/noeviction+AOF, MinIO1GiB/1CPU, worker2GiB/2CPU/128PIDs. Não confundir caps com reservas ou limites CRF.
- Desenvolvimento: fixtures5–30s/até64MiB selecionadas para testes, não quota API. Compose base com infra real; override local opt-in `PHASE03_MINIO_DATA_HOST_DIR`→/data, `PHASE03_WORKER_SCRATCH_HOST_DIR`→/scratch e `PHASE03_TEST_FIXTURES_HOST_DIR`→/fixtures. Origens exclusivas sob /Users, sem mudanças Docker Desktop globais, sem migração/exclusão silenciosa. Medir permissões e capacidade em ambos os lados.
- Benchmark final obrigatório: mídia válida10e9 transferida realmente, MD5 por parte/SHA256, processamento/JPEG/Range/download/cleanup; três repetições10req/s/20inflight,p95≤baseline+100ms e≤300ms,p99≤1s,zero5xx/timeouts inesperados,RSS API≤baseline+100MiB. Padding MP4 válido só fronteira, workload representativo separado. Não gerar grande fixture antes de admission global provada.

#### Execution Matrix — descoberta e runtime obrigatórios

Nomes de scripts/configs a criar nos SIs indicados, não scripts existentes alegados. Preservar npm test/test:e2e herdados. Integração usa sufixo real `.integration-spec.ts` do manifesto (guia histórico com `.integration.spec.ts` não corresponde à config atual). Nenhuma suite aceita `--passWithNoTests`, skip de infra como aprovação ou zero testes.

| Suite | Script no container | Config/discovery | Container/pré-requisitos | SI dono |
| --- | --- | --- | --- | --- |
| Full source unit+integration | npm test -- --runInBand | package.json: rootDir src; regex `(spec\|integration-spec).ts` | nestjs-api até mídia entrar; worker-test após SI-03.7.1, mesmo source+dev deps e FFmpeg pinado, DB/MinIO/Redis/Mailpit isolados | SI-03.1/06/11 |
| Integração mídia/pipeline afetada | npm run test:phase03:media | test/jest-phase03-media.json: rootDir `..`, roots src, regex `src/(media\|processing)/.*\.integration-spec\.ts$`; ts-jest/dotenv iguais herdados | worker-test, binários/caps/reservas e infra exclusiva | SI-03.1/07.2–7.7 |
| Full HTTP E2E | npm run test:e2e -- --runInBand | test/jest-e2e.json: rootDir test, regex `.e2e-spec.ts$` herdado | worker-test após mídia/infra completa; bootstrap real AppModule/globals, sem consumer na API | SI-03.4.5/5.3/8/11 |
| Browser qualification | npm run test:phase03:browser | test/jest-phase03-browser.json: rootDir `..`, roots test; regex `media-browser\.integration-spec\.ts$`; ts-jest; valida playback/seek evidence artifact por browser/version/hash e bytes reais | worker-test + página harness descartável; execução manual nos três browsers reais, Safari macOS pode ficar no host, nenhum host Node/npm/instalação silenciosa; browser ausente bloqueia | SI-03.9 |
| Heavy load opt-in | npm run test:phase03:load | test/jest-phase03-load.json: rootDir `..`, roots test/load; regex `video-10gb\.load-spec\.ts$`; ts-jest; runInBand e opt-in explícito PHASE03_RUN_10GB=1 | cliente worker-test/fixtures mount + API/worker reais separados/caps idênticos; execução exclusiva/admission prévia/DB bucket queue descartáveis | SI-03.10 |

Cada script novo executa Jest com config indicada e `--runInBand`; suites mídia/browser/load fora de descoberta padrão quando sob test/, enquanto as colocadas em src entram integralmente em npm test no worker-test. `--listTests` deve incluir cada caminho da tabela de Tests de seu SI antes de rodar; script de verificação compara lista esperada e falha se ausente. Artefato manual de browser não vale sem versão/fixture hash/tempo/play/seek e evidência real associada; suite não fabrica prova visual. Configs finais e scripts devem ser incluídos em tsc/lint/compilation conforme seu tipo.

---

## Dependency Map

Ordem topológica canônica: a ordem numérica dos SIs acima. Ramos independentes são apenas informação de dependência, não autorização para execução paralela.

SI-03.1 (root)
├── SI-03.2 → SI-03.4.1 (também SI-03.1 + SI-03.3.1)
├── SI-03.3
│   └── SI-03.3.1 (também SI-03.2; precede SI-03.4.1)
└── SI-03.4.2 (SI-03.3 + SI-03.4.1)
  └── SI-03.4.3 → SI-03.4.4
    ├── SI-03.4.5
    └── SI-03.5.1 → SI-03.5.2 (também SI-03.2)
      ├── SI-03.5.3 (também SI-03.4.5)
      └── SI-03.6 → SI-03.7.1 → SI-03.7.2
                └── SI-03.7.3 (também SI-03.3.1 + SI-03.2)
          └── SI-03.7.4 → SI-03.7.5
            └── SI-03.7.6 (também SI-03.6 + SI-03.5.3)
              └── SI-03.7.7
SI-03.8 (SI-03.4.5 + SI-03.4.1; ready sintético no DB isolado, sem antecipar worker)
SI-03.9 (SI-03.7.7 + SI-03.8)
└── SI-03.10 → SI-03.11

---

## Deliverables

- [ ] SI-03.1 — Dependências e configuração
- [ ] SI-03.2 — MinIO/broker/builds/mounts
- [ ] SI-03.3 — Persistência/migrations/isolation
- [ ] SI-03.3.1 — Admission inicial/uploads/fixtures/writer quiescence
- [ ] SI-03.4.1 — Adapter S3
- [ ] SI-03.4.2 — Draft/criação recuperável/status
- [ ] SI-03.4.3 — Partes/renew
- [ ] SI-03.4.4 — Abort/reconcile
- [ ] SI-03.4.5 — HTTP controle/ownership/throttling
- [ ] SI-03.5.1 — Complete atômico
- [ ] SI-03.5.2 — Outbox/broker repair
- [ ] SI-03.5.3 — HTTP completion
- [ ] SI-03.6 — Runtime worker/lifecycle
- [ ] SI-03.7.1 — Build FFmpeg/PGP/closure
- [ ] SI-03.7.2 — Probe/subprocessos
- [ ] SI-03.7.3 — Resource admission/ledger
- [ ] SI-03.7.4 — Playback/remux/encode
- [ ] SI-03.7.5 — JPEG
- [ ] SI-03.7.6 — Processor/fence/retries
- [ ] SI-03.7.7 — Crash recovery/cleanup
- [ ] SI-03.8 — Stream/HEAD/Range/download
- [ ] SI-03.9 — Interop/browser matrix
- [ ] SI-03.10 — Benchmark real10e9/3reps
- [ ] SI-03.11 — DoD/OpenAPI/docs/revisão

**Full test suites:** executar somente no Docker e serializar DB/bucket/queue compartilhados; confirmar DB descartável e definir ambos DB_NAME/DB_DATABASE antes das suites destrutivas. Scripts npm relativos a nestjs-project no container, nunca host.

- [ ] Unit/integration: `npm test -- --runInBand` (Docker worker-test na entrega, conforme Execution Matrix).
- [ ] E2E: `npm run test:e2e -- --runInBand` (Docker worker-test na entrega, bootstrap API/globals reais).
- [ ] Typecheck: `npx tsc --noEmit` (Docker nestjs-api).
- [ ] Lint: `npm run lint` (Docker nestjs-api), revisar diff do --fix.
- [ ] Build: `npm run build` (Docker nestjs-api) + build/bootstrap worker final.
- [ ] Suites reais MinIO/Redis/FFmpeg, scripts test:phase03:media/browser/load conforme Execution Matrix, descoberta não vazia; não mascarar skip como aprovação.
- [ ] Dois builds limpos/fontes/licenças/digests/closure autenticada e evidências sanitizadas.
- [ ] Benchmark completo10GB,3reps e limiares TD-12, mounts/caps/recursos reais e cleanup.
- [ ] OpenAPI exportado preservando auth e matriz requisito→TD→SI→teste→código/evidência.
