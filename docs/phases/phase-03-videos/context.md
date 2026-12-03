---
kind: phase
name: phase-03-videos
sources_mtime:
  docs/project-plan.md: "2026-11-29T20:50:17+00:00"
  docs/plano-execucao-desafio-fase-03.md: "2026-11-30T20:22:50+00:00"
  docs/decisions/technical-decisions-phase-03-videos.md: "2026-11-30T20:22:50+00:00"
  docs/phases/phase-03-videos/library-refs.md: "2026-11-30T20:27:55+00:00"
  DESAFIO.md: "2026-11-29T20:53:32+00:00"
  nestjs-project/src/videos/entities/video.entity.ts: "2026-11-30T20:00:36+00:00"
  docs/decisions/technical-decisions-openapi-docs-nestjs.md: "2026-11-29T20:50:17+00:00"
  docs/phases/phase-01-configuracao-base/context.md: "2026-11-29T20:50:17+00:00"
  docs/phases/phase-02-auth/context.md: "2026-11-29T20:50:17+00:00"
  docs/phases/phase-02-auth-frontend/context.md: "2026-11-29T20:50:17+00:00"
  .claude/skills/testing-guide-nestjs-project/SKILL.md: "2026-11-29T20:50:17+00:00"
---

# phase-03-videos — Context

## Revisão vigente — mínimo DESAFIO, 2026-12-03

Revisão mínima aprovada pelo usuário, prevalece sobre obrigações futuras conflitantes de todos os blocos abaixo. Origem: [DESAFIO](../../../DESAFIO.md), [TDs](../../decisions/technical-decisions-phase-03-videos.md) e leitura das fontes locais; nenhuma execução. `sources_mtime` permanece registro histórico, sem novo stat/freshness/clean alegado.

- **Fonte implementada, pronta para validação do fluxo principal; não aceita:** HTTP privado/título/draft/multipart direto, completion/outbox/BullMQ/Redis, worker separado lean, MP4/JPEG/metadados/finalização fenced e GET/HEAD stream/download/thumbnail. Compose seleciona Dockerfile.runtime e bootstrapWorker com LeanMediaModule; API ainda tail até início explícito. Worker padrão NÃO desabilitado; só protótipo avançado legado.
- Schema/migrations/ownership existentes preservados. MP4/H264/yuv420p decorre das constraints atuais, não requisito novo. Lean faz probe de playback e decode JPEG, não decode integral do MP4. Registry/proofs/transporte customizado, proveniência artesanal/sandbox adicional, estimador adaptativo, matriz exaustiva e decode integral obrigatório deixam de ser gates mínimos. Sem ativar o protótipo ou exigir migration processing_binding para produção lean: propriedade não mapeada.
- Capacidade lean instantânea conservadora `5O+I+2J+1GiB` em ambos mounts medidos, monitoramento e prlimit por arquivo; não quota global/reserva durável/garantia CRF. Não remover originais/reservas/objetos remotos incertos. Completion freeze/crash+HEAD ausente pode continuar503; reconciliador separado sem automação. Limitações explícitas, não recuperação total implementada.
- Suíte futura do registry preservada como prototype-test/config/script opt-in; busca exata não encontrou a antiga integration-spec, regex padrão/integration inalterados. **Relocação fechada somente em fonte**, sem Jest executado. Harness integrado de mídia/browser/10GB continua pendente; scripts de descoberta não o substituem.
- Nove capacidades e DoD mantidos: afetados/full/E2E/tsc/lint/build/bootstrap reais, uma transferência válida10e9 com integridade/responsividade e bytes de stream/download comprovados no storage. Sem três repetições/workloads/limiares sintéticos antigos obrigatórios; browser simples identificado sem nova UI. [Checklist único e comandos](../../plano-execucao-desafio-fase-03.md#checklist-exato-de-validação-pendente--executar-somente-depois).
- SI-03.13–16: fonte presente/validação pendente; SI-03.17 aberto. Contagens aceitas1/6 e5/24 inalteradas;383/383 e52/52 são baseline histórico SI-03.12, não resultado atual. Nenhum runtime/terminal/Docker/Node/SQL/teste/build/install/Git ou novo parecer clean nesta passagem documental.

## Revisão anterior — 2026-11-30 (histórico supersedido)

**Origem/precedência:** [DESAFIO.md](../../../DESAFIO.md), [TDs revisados](../../decisions/technical-decisions-phase-03-videos.md) e [roteiro aprovado](../../plano-execucao-desafio-fase-03.md). Este bloco substitui todas as obrigações futuras conflitantes do contexto anterior abaixo (inclusive Scope/Index/Detail/Testing Requirements históricos); herança, nove capacidades e contratos não alterados continuam válidos. Revisão já aprovada, execução contínua sem nova aprovação ordinária; nenhum código ou teste é entregue por esta escrita.

### Scope e Decisions Detail vigentes

- Backend-only, nove capacidades literais preservadas na cobertura abaixo. **5/24 históricos aceitos**, SI-03.4.2 reaproveitado sem reconstrução. **1/6 pacotes ativos completed: SI-03.12**, revisão Looks-good sem blockers, [evidência aceita](si-03.12-evidence.md); próximo SI-03.13 pending. Não somar aceite ativo ao ledger histórico nem marcar antigo SI-03.6 concluído.
- **TD-05/título obrigatório corrigido no SI-03.12:** entidade/draft/criação/store/status/DTO persistem e retornam `title` explícito trim1–255, sem filename fallback; migration aditiva1796068713423 nullable→backfill explícito legado+UUID→NOT NULL/CHECK, seis anteriores preservadas. DTO compilado validou trim/ausente/branco/>255 e metadata OpenAPI required/min1/max255. **HTTP ValidationPipe/controller/schema exportado com rota permanecem SI-03.13**, não concluídos por smoke de DTO. Rastreabilidade: requisito título do desafio→TD-05→SI-03.12 persistência/DTO aceitos→SI-03.13 HTTP pendente.
- **TD-01/02/03/04:** @nestjs/bullmq12.0.2/BullMQ6.7.10/ioredis5.11.1/AWS3.1180.0/TypeORM0.3.28 e MinIO existente mantidos; upload direto10e9/64MiB/lote12/concorrência3/MD5/SHA256/sessão24h/manifesto/HEAD/aborto seguro sem bytes na API.
- **TD-05/06:** completion→processing+outbox na mesma transação, IDs/payload versionados duráveis, básico5 tentativas/backoff5s/jitter0,5, fence/CAS/lease60s/heartbeat15s/reconcile30s e proteção do vencedor. Worker Nest application context separado2CPU/2GiB/concurrency1, sem HTTP/consumer na API. Retenção/intenção terminal+7d e cleanup mínimo seguro pós-close mantidos; matriz exaustiva de crashes/cleanup avançado adiados, não recuperação básica.
- **TD-07/OQ-5 selecionada:** Debian FFmpeg/ffprobe7:5.1.9-0+deb12u1 ARM64,libx264-164=2:0.164.3095+gitbaee400-3,CA20250419~deb12u2,snapshot20261129T000000Z bookworm main+bookworm-security. Base oficial Node25.6.0-slim ARM64 manifestsha256:06c8c982e598590c074998abf000c67ffb20c17faa675e4b4cff5666b08c4ab0; Bookworm/Node/arquitetura e layers API verificados na pesquisa fornecida. APT update autenticado e simulação198 novos/0 upgrades/0 removidos/22 não atualizados, DEB FFmpeg SHA256 real7890aeb19a94d73e5d9281afa5ca07005804c1fca4f10791f4f2ce0df741b610 conferido. Pin/closure simulada/digests dos índices/keyring/base no [cache](library-refs.md), sem instalação/build worker/binary smoke. Context7 solicitado5.1.9 serviu current (GAP), complementado por fonte oficial exata Debian (build rules/encoders/probe/MOV). SI-03.15 retém closure instalada/digest final/buildconf/capacidades/real-media sob admission como gates. Sem source-build x264/FFmpeg/dois builds próprios. Fonte declara GPLv2+/libx264/AAC/mjpeg/matriz/filtros, não prova executável; fontes/notices exatos obrigatórios, sem nonfree/parecer jurídico. Pacote inclui rede: manter restrições locais/protocolos e sandbox de rede runtime; nomes internos de serviço na comunicação worker. Spawn sem shell/paths-args fixos/pipes drenados limitados/parsing fechado/cancelamento/deadlines mantidos.
- **TD-08/09:** um encode MP4/H2648bit/yuv420p/AAC-LC128k stereo ou sem áudio/faststart (libx264 veryfast/CRF23); remux híbrido adiado. Matriz de entrada/rejeição HDR-interlaced preservada, sem quotas duração/resolução/FPS. Metadados original/playback reais finitos e racionais reduzidos, decode integral da saída, JPEG real≤2MiB/min(1,D/2)/fallback/640×360 e constraints ready existentes preservados. Download normalizado ready basta; não criar segundo caminho de original.
- **TD-10/11:** UUID único, owner-only401/404/409, bytes somente ready,307/no-store/GET-HEAD próprios300s/Range200-206-416/attachment no destino, sem API proxy, sem anônimo/publicação/frontend. Uma prova real de play/seek em um browser identificado substitui três browsers; harness descartável não é UI de produto.
- **TD-12/capacidade:** preservar admission/ledger/fence/quiescência implementados e reserva upload2I+2MiB; não liberar writer incerto por TTL. Adiar estimador adaptativo/re-reserva sofisticada. Antes de I/O, orçamento conservador explícito para saída/cópias/faststart/multipart/JPEG/serviços/headroom por dispositivo, sem F/H duplicado ou subtrair arquivo existente duas vezes. Monitorar espaço e cancelar em pressão/ENOSPC/EIO; TERM→KILL/close antes de cleanup, failed recuperável preservando original/intenção/vencedor. **Não usar1,5I/O≤I nem CRF como teto**; sem envelope de saída justificável/capacidade disponível, não iniciar e revisar orçamento, sem quota nova ou sucesso truncado.

### Testing Requirements vigentes

- **Executor de testes2CPU/2GiB distinto da API runtime0,5CPU/512MiB comprovado no SI-03.12** por inspect/cgroup/UID1000; Argon2/assertions/timeouts/auth/caps API inalterados. Worker de mídia continua futuro, não confundir com runner.
- Testes afetados por incremento e typecheck/lint relevantes; full unit/integração+E2E obrigatório **no fechamento**, não em cada SI. Evidência aceita SI-03.12:203 afetados,único full383/383+E2E52/52,tsc/lint/build0; não executados nesta edição documental. Full364/369 histórico continua falha daquele momento; bloqueio de verificação antigo SI-03.4.2 agora fechado pela nova execução/revisão de criação, não por alterar o resultado antigo ou aceitar outro SI histórico.
- Docker-only/hosts de serviço/DB descartável com ambos DB_NAME/DB_DATABASE, descoberta não vazia e testes serializados com bucket/fila isolados. Sem testes concorrentes ou rerun até verde; nenhuma execução nesta revisão.
- **Uma transferência real de vídeo válido exatamente10e9**, até ready com MD5/SHA256/tamanho/metadata/JPEG/Range/download e cleanup seguro; medir API baseline e janelas integrais upload/processamento sob caps reais. Manter10req/s/máximo20 inflight,p95≤baseline+100ms e≤300ms,p99≤1s,zero5xx/timeouts inesperados,RSS API≤baseline+100MiB. Três repetições/workloads extras não obrigatórios; fixtures pequenas e arquivo artificial não substituem transferência válida.
- Uma reprodução/seek em browser real com versão/hash/tempo/resultado registrados. Suite integral, tsc/lint/build/bootstrap reais e documentação IA/OpenAPI no fechamento continuam DoD, não resultados desta tarefa.

### Gate e dependências da revisão

Validação original **clean/0** e revisão intermediária **dirty/1 OQ-5** preservadas historicamente; seleção OQ-5 agora concluída pela pesquisa fornecida, pins/proveniência e GAP Context7 complementado no cache/TD. Revalidação nova após refresh real da cadeia em [validation](validation.md), sem alterar os vereditos passados. Runtime FFmpeg SI-03.15/browser SI-03.16/uma transferência10GB e DoD final SI-03.17 continuam gaps de execução obrigatórios, **não pin documental desconhecido**. Aprovação contínua mantida, SI-03.13 próximo/pending; nenhuma execução iniciada por esta escrita.

**Arquivo e especificações externas:** Index/Detail/receitas/Revisions e requisitos sob o heading histórico abaixo são snapshot anterior, não extração freshly synced dos TDs ativos. Preservados sem restampar alegações antigas. Technical Specifications completas no plano continuam válidas onde não overridden. Três specs externos mantêm SI antigos e Last sync2026-11-30T00:44:46Z (mtime00:45:17Z), **baseline arquivado**, não sync do novo plano; executor deve adotar/sincronizar título/contratos ativos antes do HTTP E2E SI-03.13/14/16. Não foram editados nem restampados nesta passagem.

Sequência: SI-03.12 runner/título/baseline → SI-03.13 upload HTTP → SI-03.14 completion/outbox/fila/contexto worker → SI-03.15 mídia → SI-03.16 leitura/pipeline/browser → SI-03.17 10GB/DoD/docs. Technical Specs e rastreabilidade ficam no mesmo plano canônico, sem cópias novas.

## Contexto anterior — histórico; aplicar os overrides vigentes acima

<!-- markdownlint-disable MD032 -->
<!-- Revisions keep bullets adjacent to the field: the pipeline reader stops at a blank line. -->

## Scope

**Phase name:** Upload e Processamento de Vídeos

**Scope naming:** override canônico explícito do usuário e do [roteiro aprovado](../../plano-execucao-desafio-fase-03.md): fase NN = 3, slug e name = `phase-03-videos`, pasta [docs/phases/phase-03-videos/context.md](context.md); sem duplicar o prefixo como `phase-03-phase-03-videos`.

**Capabilities** (literal, [docs/project-plan.md](../../project-plan.md#L73-L81)):

- Serviço de armazenamento de arquivos (vídeos e thumbnails)
- Serviço de processamento em segundo plano (filas)
- Upload de vídeos com suporte a arquivos de até 10GB sem impacto na performance
- Pré-cadastro automático do vídeo como rascunho ao iniciar o upload
- Processamento automático do vídeo após upload (extração de duração e metadados)
- Geração automática de thumbnail a partir de um frame do vídeo
- URL única por vídeo, sem conflito com outros vídeos
- Reprodução via streaming (sem necessidade de download completo)
- Download do vídeo pelo usuário

**Out of scope:** interface de vídeos no Next.js; publicação, edição, categorias, listagens e gerenciamento da Fase 04; funcionalidades sociais, busca e sugestões; CDN, HLS/DASH e transcodificação multirresolução; exclusão de vídeos pelo usuário. Aborto de upload e limpeza técnica de temporários integram a confiabilidade, não exclusão funcional. Acesso anônimo permanece fora do escopo salvo aprovação explícita.

**Deliverables:** upload de até 10GB funcional sem transportar bytes pela API, rascunho inicial, processamento assíncrono, duração/metadados, thumbnail, streaming, download e URLs únicas; migrations, infraestrutura Docker, testes e documentação rastreável do backend.

**Affected subprojects:** `nestjs-project` — backend, persistência, infraestrutura Docker, storage, fila e worker separado.

**Deferred subprojects:** `next-frontend` — sem implementação de UI ou reabertura de BFF, sessão e tipagem OpenAPI; os contratos Cross-layer são informação para o cliente futuro.

**Sequencing notes:** depende das Fases01/02; nove capacidades originais, backend-only conforme roteiro aprovado. A preservada salvo TD-08/B, Redis7.4.12 RSALv2/SSPLv1 (não AGPL); mídia/HTTP/auth/recovery/benchmark aprovados. MinIO AGPL/FFmpeg-libx264 GPL local com fontes/notices, sem publicação/enable-nonfree/parecer jurídico; HDR/interlaced rejeitados v1 por aprovação explícita, sem quotas duração/resolução/FPS. **Usuário aprovou agora a receita/pins/fontes e a proposta exata de estimativa/envelopes TD-04/07/08/12: AMB-7/OQ-2 documentalmente resolvidas**, sem inventar requisitos do desafio ou prova runtime. OQ-4 contrato de testes decidido, interop não verificada. Contexto aguarda validação sequencial; Gate C **ainda aguarda specs/build do plano/revisão**, não completo. Ready não é published; nenhum plano/SI gerado ou próximo estágio executado.

**Ajuste de estágio — aprovação2026-11-29:** fixtures pequenas somente após Gate C, bind mounts host para10GB via override Compose local futuro, sem Docker Desktop global. Benchmark real10e9 obrigatório na entrega. Somente documentação, não Compose/config/diretórios/mounts/build/teste. Escolhas materiais agora selecionadas, Gate C ainda depende de specs/build do plano/revisão.

**Regeneração explícita autorizada:** cache pesquisado mtime23:53:49Z estava mais novo que stamp23:41:23Z do contexto/validação anteriores. Usuário autorizou releitura e refresh antes de resolver→validar; esta revisão não confia silenciosamente no contexto stale. Fontes atuais TD/cache relidas, Recommendations/Revisions regeneradas, herança/convenções/fontes não alteradas preservadas. Mtimes reais após escritas em ordem TD→cache→contexto→validação; data de decisão2026-11-29 é a solicitada, timestamps UTC reais podem atravessar2026-11-30 sem falsificação.

**Refresh vigente — peer ioredis aprovado antes de retomar SI-03.1:** TD-01 já revisado pela thread principal; usuário aprovou **somente ioredis5.11.1 substituindo6.1.0**, mantendo BullMQ6.7.10/TypeORM0.3.28 e demais escolhas. Cache/TD relidos com autorização explícita, Recommendation e ambas Revisions TD-01 copiadas exatamente abaixo; Index atualizado, demais TDs/herança/convenções/deferrals preservados. ERESOLVE real TypeORM peerOptional^5.0.4 contra6.1.0, registry/optional/engines e dry-run das cinco versões **44 added/1 changed** são evidência fornecida da thread principal no container, sem manifest/lock alterados/force/legacy-peer-deps; **não instalação efetiva nem runtime bem-sucedido**. Context7 `/typeorm/typeorm`0.3.28 confirma driver Redis de query-cache, não suporte ioredis6 nem cache ativado no projeto. Ordem real de stamps **TD→cache→contexto→validação→plano→specs**; validação semântica lê contexto integral, sync dos três specs é etapa separada. Notas de estágio acima e contagens de readers anteriores abaixo são registros históricos de suas passagens: plano/specs já existem na revisão atual, mas nenhum progresso/SI/código/install/test será alterado ou retomado nesta tarefa documental.

| Estágio | Obrigação e distinção de evidência |
| --- | --- |
| Planejamento | Definir receitas reproduzíveis/fontes/pins autenticáveis, checagens de proveniência, contrato de interop e modelo de admission/recursos com falha explícita. Ausência de execução futura de build/interop/10GB **não** é bloqueio documental, mas insumo material ainda não escolhido continua issue. |
| SIs | Implementar e provar build/bootstrap/digests finais ARM64, encoders/filtros, interop/recovery e caps/mounts/admission. Evidências obrigatórias para o SI afetado; sem elas não concluir SI, sem downgrade/fallback silencioso. |
| Desenvolvimento após Gate C | Fixtures pequenas permitidas sob admission real; override opt-in sob `/Users` já compartilhado, sem mudança global. |
| Testes pesados/entrega | Medir mounts/VM e capacidade por dispositivo antes de gerar fixture pesada; transferir mídia válida10e9 até ready e executar benchmark integral3x nos limiares aprovados. Falta de capacidade adia, nunca dispensa o teste. |

**Referência Docker consolidada:** Context7 `/docker/docs` current/main e documentação oficial bind mounts em2026-11-29 confirmam compartilhamento transparente de paths nativos no Desktop e volumes geridos no armazenamento Docker/VM. Docs correntes **não são versão exata do daemon20.10.23 observado**; suporte/permissões/Compose/caps/mounts são aceite futuro. Host free histórico não prova VM nem mount operacional.

**Neighbors (for boundary detection only):**

- **Phase 02 — Cadastro, Login e Gerenciamento de Conta:** autenticação, sessão, e-mails, recuperação e canal automático; reutilizar os contratos existentes.
- **Phase 04 — Gerenciamento de Vídeos e Canal:** edição, categorias, visibilidade público/unlisted, publicação, painel e página pública do canal; não antecipar essas capacidades.

## Decisions Index

<!-- markdownlint-disable MD060 -->
<!-- Reader contract requires four-space indentation in Last revision annotation cells. -->

| Ref | Source | Scope | Topic | Status | Decision | Libraries |
| ----- | -------- | ------- | ------- | -------- | ---------- | ----------- |
| phase-03-videos/TD-01 | phase | Backend | Broker de processamento e política de entrega | decided | A | @nestjs/bullmq, bullmq, ioredis, Redis |
|     └─ Last revision: 2026-11-29 — Peer herdado TypeORM0.3.28: ioredis5.11.1 substitui6.1.0; BullMQ6.7.10 mantido… | | | | | | |
| phase-03-videos/TD-02 | phase | Cross-layer | SDK e protocolo multipart direto — contrato de controle | decided | A | @aws-sdk/client-s3, @aws-sdk/s3-request-presigner |
|     └─ Last revision: 2026-11-29 — AMB-1/9/OQ-1/4: SDK3.1180.0 e ContentMD5/signableHeaders obrigatórios… | | | | | | |
| phase-03-videos/TD-03 | phase | Cross-layer | Geometria, renovação e integridade do upload | decided | A | @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, Node.js |
|     └─ Last revision: 2026-11-29 — AMB-1/2/OQ-4: 10e9/64MiB/lote12/concorrência3, PUT900s e sessão24h… | | | | | | |
| phase-03-videos/TD-04 | phase | Repo-wide | Distribuição MinIO, suporte e imagem reproduzível | decided | A | MinIO Community, Go, Debian, Docker |
|     └─ Last revision: 2026-11-29 — OQ-2: receita MinIO/Go oficial+SHA e base Debian selecionadas, sem autoria PGP… | | | | | | |
| phase-03-videos/TD-05 | phase | Backend | Sessão durável, outbox e recuperação DB–storage–broker | decided | A | TypeORM, PostgreSQL, bullmq, @aws-sdk/client-s3 |
|     └─ Last revision: 2026-11-29 — AMB-2/3/10: lease60/heartbeat15/reconcile30, outbox terminal+7d… | | | | | | |
| phase-03-videos/TD-06 | phase | Backend | Worker separado, concorrência e shutdown recuperável | decided | A | @nestjs/core, @nestjs/bullmq, bullmq, Docker |
|     └─ Last revision: 2026-11-29 — AMB-3/7/OQ-1: concurrency1, 2CPU/2GiB/128PID/threads2/filter1… | | | | | | |
| phase-03-videos/TD-07 | phase | Backend | FFmpeg/ffprobe — invocação, versão e metadados confiáveis | decided | A | Node.js, FFmpeg |
|     └─ Last revision: 2026-11-29 — OQ-2: FFmpeg9.1/PGP e cadeia Debian apt autenticada selecionados; pin/flags x264… | | | | | | |
| phase-03-videos/TD-08 | phase | Backend | Representação de playback híbrida e contrato de formatos | decided | B | FFmpeg, libx264 |
|     └─ Last revision: 2026-11-29 — OQ-2: x264 oficial b35605ace3ddf7c1a5d67a2eb553f034aef41d55 e archive SHA… | | | | | | |
| phase-03-videos/TD-09 | phase | Backend | Thumbnail JPEG determinística ou representativa | decided | A | FFmpeg |
|     └─ Last revision: 2026-11-29 — AMB-6: min(1,D/2), primeiro decodificável, 640x360 sem upscale/stretch… | | | | | | |
| phase-03-videos/TD-10 | phase | Cross-layer | URL estável, redirect assinado e semântica HTTP | decided | A | @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, Node.js |
|     └─ Last revision: 2026-11-29 — OQ-4 documental resolvida por contrato de testes; interop real nos SIs… | | | | | | |
| phase-03-videos/TD-11 | phase | Backend | Readiness técnica e autorização privada versus anônima | decided | A | @nestjs/jwt, @aws-sdk/client-s3, @aws-sdk/s3-request-presigner |
|     └─ Last revision: 2026-11-29 — AMB-5/10: owner-only e 401/404/409, replay por manifesto e bytes ready… | | | | | | |
| phase-03-videos/TD-12 | phase | Backend | Recursos, cleanup e benchmark objetivo de 10GB | decided | A | Node.js, FFmpeg, @aws-sdk/client-s3, Docker |
|     └─ Last revision: 2026-11-29 — AMB-7: fórmula O/T/H, re-reserva dinâmica e envelopes da proposta pesquisada… | | | | | | |

<!-- markdownlint-enable MD060 -->

_Source files:_

- `phase-03-videos` — [docs/decisions/technical-decisions-phase-03-videos.md](../../decisions/technical-decisions-phase-03-videos.md) (`scope_type: phase`, `related_phases: [3]`); único documento de decisões do escopo atual.

_Post-edit readers:_ ferramenta de despacho não disponível; contratos de **decisions-reader** e **decisions-detail-reader** emulados na thread principal, não agentes externos. Descoberta completa8 candidatos; kept set idêntico apenas phase-03-videos,12/12TDs decididos; Recommendations/Libraries e **todas as19 Revisions** extraídas e conferidas, Index anota a última. Revisões novas TD-04/07/08/12, detalhe expandido das receitas/política consolidado abaixo por leitura direta. OpenAPI confirmado permanece na herança, não TD corrente; Inherited Decisions Detail/convenções/deferrals não reescritos.

### Filter Trace — ambos os contratos emulados, não despacho

Globbed T=8 candidates; conjunto de nomes conferido por enumeração completa e filtros de metadados. Ambas as extrações usam o mesmo kept set; 12 Decision A/B e12 headings no Detail, sem pending/superseded. Valores ? indicam candidatos descartados sem leitura de corpo para extração.

| File | scope_type | related_phases | Decision | Reason |
| --- | --- | --- | --- | --- |
| technical-decisions-next-frontend-config-base.md | ? | ? | dropped | não está na interseção ad-hoc/Fase3 |
| technical-decisions-next-frontend-msw-foundation.md | ? | ? | dropped | não está na interseção ad-hoc/Fase3 |
| technical-decisions-next-frontend-openapi-typing.md | ? | ? | dropped | não está na interseção ad-hoc/Fase3 |
| technical-decisions-openapi-docs-nestjs.md | ? | ? | dropped | correlacionado confirmado só na herança |
| technical-decisions-phase-01-configuracao-base.md | ? | ? | dropped | slice corrente não coincide |
| technical-decisions-phase-02-auth-frontend.md | ? | ? | dropped | slice corrente não coincide |
| technical-decisions-phase-02-auth.md | ? | ? | dropped | slice corrente não coincide |
| technical-decisions-phase-03-videos.md | phase | [3] | kept | filename-slug == identifier |

## Capability Coverage

| Capability (from project-plan.md) | Covered by |
| ----------------------------------- | ------------ |
| Serviço de armazenamento de arquivos (vídeos e thumbnails) | phase-03-videos/TD-02, phase-03-videos/TD-04 |
| Serviço de processamento em segundo plano (filas) | phase-03-videos/TD-01, phase-03-videos/TD-05, phase-03-videos/TD-06 |
| Upload de vídeos com suporte a arquivos de até 10GB sem impacto na performance | phase-03-videos/TD-02, phase-03-videos/TD-03, phase-03-videos/TD-12 |
| Pré-cadastro automático do vídeo como rascunho ao iniciar o upload | phase-03-videos/TD-05, phase-03-videos/TD-11 |
| Processamento automático do vídeo após upload (extração de duração e metadados) | phase-03-videos/TD-05, phase-03-videos/TD-07 |
| Geração automática de thumbnail a partir de um frame do vídeo | phase-03-videos/TD-09 |
| URL única por vídeo, sem conflito com outros vídeos | phase-03-videos/TD-10 |
| Reprodução via streaming (sem necessidade de download completo) | phase-03-videos/TD-08, phase-03-videos/TD-10, phase-03-videos/TD-11 |
| Download do vídeo pelo usuário | phase-03-videos/TD-10, phase-03-videos/TD-11 |

## Decisions Detail

### phase-03-videos/TD-01

<!-- markdownlint-disable-next-line MD033 -- exact upstream Recommendation contains Promise<void>. -->
**Recommendation:** Option A — selecionar `@nestjs/bullmq` 12.0.2, BullMQ 6.7.10, **ioredis5.11.1** explícito e Redis7.4.12-bookworm sob RSALv2/SSPLv1. Revisão aprovada: TypeORM0.3.28 exige peerOptional ioredis^5.0.4; instalação6.1.0 falhou ERESOLVE e dry-run5.11.1 resolveu sem force/legacy-peer-deps. BullMQ6 exige ioredis≥5, Node25.6 satisfaz engine≥12.22; compatibilidade instalada/bootstrap ainda exige prova. Redis dedicado noeviction+AOF com retry em pressão e intenção preservada. Execução: **5 tentativas totais**, exponencial **5s**, jitter **0,5**; permanente UnrecoverableError, não Job.discard. Publicação finita por ciclo, produtor finito, outbox reconciliável até terminal sem hot loop. Worker maxRetriesPerRequest:null; lock não é timeout FFmpeg. Retenção completos24h/1000 e falhos7d/10000 lazy/count não garante outbox. BullMQv6 sem Queue.client/getBackend; waitUntilReady Promise<void>, await Worker.resume, Job Schedulers no lugar de repeat legado. BullMQ5 não foi selecionado; ioredis6.1.0 é pin anterior rejeitado, não fallback automático.

**Libraries:** @nestjs/bullmq, bullmq, ioredis, Redis

**Revisions:**
- 2026-11-29 — AMB-3/OQ-1/OQ-3: versões, retries e retenção aprovados; Redis 7.4.12 autorizado sob RSALv2/SSPLv1. Rationale: respostas explícitas do usuário; compatibilidade documental não certifica execução.
- 2026-11-29 — Peer herdado TypeORM0.3.28 detectado no SI-03.1: usuário aprovou somente ioredis5.11.1 no lugar de6.1.0, mantendo BullMQ6.7.10/TypeORM0.3.28. Rationale: ERESOLVE real, registry peerOptional^5.0.4 e dry-run exitoso; sem force/legacy-peer-deps/upgrade ORM. Instalação e regressão pendentes.

### phase-03-videos/TD-02

**Recommendation:** selecionar ambos os módulos AWS SDK **3.1180.0**; não selecionar SDK MinIO ou adapter híbrido. API só recebe metadados/manifesto; sem Multer, proxy de bytes ou upload automático no processo API. Cliente fatia/envia partes e reporta ETags opacos. Operações internas usam serviço `minio`; assinatura usa origem acessível ao cliente, região explícita e path-style, sem reescrever hostname/porta/path/query após assinatura. `Content-MD5` por parte é obrigatório: `UploadPartCommand` recebe `ContentMD5` e `getSignedUrl` recebe `signableHeaders: new Set(['content-md5'])`; não existe opção `signedContentMD5`. Cliente deve enviar o header assinado; erro/ausência/corrupção impede parte válida. CORS restringe origem/métodos/headers necessários (`Content-MD5`, `Content-Type`, `Range`) e expõe `ETag`, `Content-Range`, `Accept-Ranges` e headers de tamanho/disposição necessários ao consumidor. Configuração global MinIO e efeito real devem ser provados; não presumir `PutBucketCors` eficaz. ListParts paginado, complete e HEAD obedecem TD-03/05; resolver GET/HEAD obedece TD-10. Interop checksum/CORS/assinatura/cleanup permanece gate OQ-4; em incompatibilidade parar e consultar usuário, sem fallback automático.

**Libraries:** @aws-sdk/client-s3, @aws-sdk/s3-request-presigner

**Revisions:**
- 2026-11-29 — AMB-1/9/OQ-1/4: SDK 3.1180.0 e ContentMD5/signableHeaders obrigatórios, CORS e controle sem bytes. Rationale: defaults e política explícita aprovados; conformidade MinIO continua gate.

### phase-03-videos/TD-03

**Recommendation:** limite **10.000.000.000 bytes (10e9, não 10 GiB)**, parte **64 MiB = 67.108.864 bytes**, lote **12**, até **3 PUTs simultâneos**, TTL PUT **900 s**. No limite há **150 partes**: 149 completas e última **779.264 bytes**. Sessão dura **24 h absolutas desde a criação**, janela de resume igual, sem extensão ao renovar URLs; renewal revalida dono, geração, estado `uploading` e prazo, assina somente partes da geometria original e mantém upload ID/número. Não emitir novas URLs após prazo, complete ou abort; PUT já iniciado pode continuar e cleanup precisa reconciliar writes em voo. Validar tamanho declarado no início e, antes de completar, todas as páginas de ListParts com números únicos **1…N**, tamanhos exatos (última pelo restante), ETags e manifesto ordenado congelado; HEAD final confere chave/identidade/tamanho exato. Não substituir manifesto pelo storage nem aceitar partes extras. `Content-MD5` assinado é obrigatório (TD-02); SHA-256 streaming do original no worker é obrigatório e registrado na evidência. MD5 detecta corrupção, não autenticidade adversarial; ETag é opaco e `WHEN_REQUIRED` não é política de integridade. Retry do mesmo número não é concorrente. **Excesso temporário de bytes é possível e explicitamente aceito com rejeição/cleanup**: declaração ou ContentLength não assinado não impõe quota de tráfego. Admission global segue TD-12; não declarar limite pós-upload como teto de bytes em trânsito.

**Libraries:** @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, Node.js

**Revisions:**
- 2026-11-29 — AMB-1/2/OQ-4: 10e9/64MiB/lote12/concorrência3, PUT900s e sessão24h absoluta; manifesto/ListParts/HEAD e hashes obrigatórios. Rationale: respostas explícitas; oversize temporário aceito com cleanup, não quota de tráfego.

### phase-03-videos/TD-04

**Recommendation:** MinIO Community local AGPL source-only **RELEASE.2025-10-15T17-29-55Z**, commit **9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a**, release publicada2025-10-16/repositório arquivado/sem assets. Receita própria ARM64 aprovada em2026-11-29: archive oficial SHA-256 **45521908307306e925c98d629e1c17d78c8b72b6ee242b1bfb1409f7d8ee5841**, go.mod **673f06144e90bc045f0a20050d2874c52e551be5bfbd70dff6e76b66da0db702**, go.sum **86e062349c7abdce0465561bb409d410a95b00b0969ba05d5fb5f2e3550a5cd4**. Selecionar archive oficial Go1.24.8 Linux ARM64 SHA **38ac33b4cfa41e8a32132de7a87c6db49277ab5c0de1412512484db1ed77637e** sobre Debian bookworm-slim índice **sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e**, não o índice Go OCI histórico como receita ativa. `GOTOOLCHAIN=local`, `GOOS=linux`, `GOARCH=arm64`, `CGO_ENABLED=0`, `GOWORK=off`, `GOROOT=/usr/local/go`, `GOPATH=/build/gopath`; proxy.golang.org/sum.golang.org ativos, sem exclusões privadas. Download de módulos + mod verify, manifestos byte-idênticos e build direto `-mod=readonly -trimpath -buildvcs=false -tags kqueue`; sem tidy/tool-install/Makefile inteiro/helper Git em archive sem .git. Ldflags explícitos `-s -w`, símbolos confirmados Version2025-10-15T17:29:55Z/CopyrightYear2025/ReleaseTag completo/CommitID completo/ShortCommitID9e49d5e7a648/GOPATH/GOROOT fixos. Fonte oficial HTTPS+commit+SHA é integridade pinada, **não autoria PGP**; sumdb autentica registros de módulos, mod verify sozinho não autores. Fonte/notices/AGPL/COMPLIANCE e manifesto de build próprio acompanham imagem; receita detalhada/pacotes/ambiente determinístico em TD-07 e no cache aprovado. Equipe assume revisão de patches/manutenção; paridade Go histórica não certifica suporte atual. Build/bootstrap ARM64, dois builds limpos, hashes/digests finais e interop TD-02/03/10/12 obrigatórios nos SIs, **não realizados**. Falha de origem/sumdb/build exige parar/consultar usuário, sem imagem antiga ou toolchain nova automática; uso externo/suporte mantido reabre B. Sem publicação ou parecer jurídico.

**Libraries:** MinIO Community, Go, Debian, Docker

**Revisions:**
- 2026-11-29 — OQ-1/2/3: fonte/release e cadeia candidata identificadas; uso local AGPL autorizado com fonte/notices e sem publicação. Rationale: autorização explícita não é parecer jurídico nem prova de build seguro/mantido.
- 2026-11-29 — Separação de estágio: release/commit source-only mantidos; receita/pins completos no planejamento, build/bootstrap/digest final nos SIs. Rationale: aprovação do usuário de desenvolvimento pequeno e evidência runtime posterior, sem fabricar imagem MinIO.
- 2026-11-29 — OQ-2: receita MinIO/Go oficial+SHA e base Debian selecionadas, sem autoria PGP alegada; build e proveniência executada gated nos SIs. Rationale: aprovação explícita da receita pesquisada, não build realizado.

**Receita/proveniência OQ-2 selecionada:** fontes/pins/receitas TD-04/07/08 aprovados, detalhes de build/autenticação consolidados abaixo. Go archive oficial nativo é a receita ativa; índice Go OCI histórico não significa build. PGP FFmpeg/apt e origem/hash/sumdb/build/digests/capacidades ARM64 são provas obrigatórias nos SIs, não executadas.

### phase-03-videos/TD-05

**Recommendation:** persistir draft/sessão/chave antes de create e recuperar iniciação órfã; estados da sessão `initiating/uploading/completing/completed/aborting/aborted/expired`, vídeo `draft/processing/ready/failed`. Sessão expira em 24 h absolutas; sweeper não invalida antes a janela de resume, nem apaga geração/lease ativa. Congelar manifesto ordenado validado por ListParts; repeated complete com **mesmo manifesto congelado retorna estado atual**, diferente **409**; complete versus abort incompatível **409**, repeated abort **idempotente**. Owner com prazo/geração/estado incompatível recebe 409, não dono/inexistente 404, auth ausente 401. Complete HTTP200 pode conter erro; ACK ambíguo/timeout/NoSuchUpload requer HEAD da identidade/tamanho, sem inferência de sucesso. Commit completed + processing + outbox na mesma transação; `SKIP LOCKED` em claims curtos, I/O fora da transação. **Lease60s, heartbeat15s, reconcile30s**; geração é trabalho lógico, fence monotônico/token é tentativa. Aquisição/renovação por CAS condicionada à geração e lease; expiração/reclaim invalida fence anterior e impede commit tardio. Renovar durante drain. Reconciler cobre creating órfão, completing, ACK ambíguo, broker perdido e processing parado/lease expirada. Outbox reintenta em ciclos finitos até terminal (TD-01), retém intenção/histórico até **terminal +7 dias**, não até `dispatchedAt`. Outputs imutáveis por tentativa validados antes de CAS ready e ACK; cleanup de perdedores só **sem lease ativa e após24h**, nunca resultado vencedor referenciado. Payload versionado contém IDs/geração/ref imutável, sem bytes/segredos/URLs. Dedup jobId não substitui CAS; não há exactly-once distribuído. Recuperação real continua gate.

**Libraries:** TypeORM, PostgreSQL, bullmq, @aws-sdk/client-s3

**Revisions:**
- 2026-11-29 — AMB-2/3/10: lease60/heartbeat15/reconcile30, outbox terminal+7d e perdedores sem lease+24h; replay/abort e 401/404/409 fixados. Rationale: defaults explícitos tornam recuperação testável sem alegar exactly-once.

### phase-03-videos/TD-06

**Recommendation:** Nest **11.1.16** herdado com `createApplicationContext` próprio, sem HTTP/Auth/Swagger e sem consumers/FFmpeg/bootstrap worker na API. **Um worker/container, concurrency1, 2CPU, 2GiB, 128PIDs, decoder/encoder threads2 e filter1**; não escalar réplicas sem admission global. **Drain60s/grace90s**, parar claims, manter heartbeat/lease, concluir commit/ACK ou cancelar filho **SIGTERM→SIGKILL após5s**, aguardar close e só então limpar/fechar conexões. `worker.close()` espera jobs sem prazo próprio: aplicar orçamento finito externo, não esperar indefinidamente além da grace. SIGKILL é recuperado por lease/fence/outbox, não hooks; cancelamento não produz sucesso falso. Dispatcher não bloqueia atrás de FFmpeg. Payloads são validados explicitamente no serviço: guards/pipes HTTP não rodam no application context. APIs v6 seguem TD-01. Limites aprovados, aplicação real dos caps/suficiência exigem evidência; política VM/estimativa selecionada na revisão TD-12, não medida.

**Libraries:** @nestjs/core, @nestjs/bullmq, bullmq, Docker

**Revisions:**
- 2026-11-29 — AMB-3/7/OQ-1: concurrency1, 2CPU/2GiB/128PID/threads2/filter1 e drain60/grace90/cancel5 aprovados. Rationale: defaults explícitos; SIGKILL recuperável e orçamento global ainda a provar.

### phase-03-videos/TD-07

**Recommendation:** FFmpeg/ffprobe **9.1 Gauss (2026-11-20)**, spawn nativo Node **25.6.0** herdado; sem Execa/fluent-ffmpeg/ffmpeg-static. Receita abaixo e x264 TD-08 selecionados, OQ-2 documentalmente resolvida; **PGP pelo fingerprint FCF986EA15E6E293A5644F10B4322F04D67658D8 e apt autenticada obrigatórios no SI antes de aceitar**, não executados. Hash streaming não autentica assinatura; 9.0.3 é alternativa histórica, sem downgrade. Executável/path/args servidor fixos, shell:false/protocolos locais, sem URL/filtro arbitrário; no-shell não elimina exploits. JSON unknown validado, metadados finitos/racionais, vídeo real não attached_pic/áudio opcional, duração finita>0 sem zero substituto. Probe30s+uma tentativa60s/stdout1MiB/tail stderr64KiB/pipes drenados, orientação/dimensões sem dupla rotação; corrupção/truncamento failed. Decode de todo output inclusive remux/metadados/JPEG antes de ready; exit0 isolado não basta. TERM→KILL5s/close antes de cleanup, watchdog/deadline TD-12 não quota de entrada. Build/binários/encoders/filtros ARM64/proveniência/GPL são aceite SI/entrega, não provas desta revisão.

**Libraries:** Node.js, FFmpeg

**Revisions:**
- 2026-11-29 — AMB-4/5/7/OQ-1/2: FFmpeg9.1 escolhido, probe30+60/stdout1MiB/stderr64KiB e validação finita; decode completo antes de ready. Rationale: defaults explícitos não equivalem a binário/PGP autenticado.
- 2026-11-29 — OQ-2: FFmpeg9.1/PGP e cadeia Debian apt autenticada selecionados; pin/flags x264 do TD-08, sem build ou autenticação executados. Rationale: aprovação explícita da receita pesquisada; execução fail-closed obrigatória no SI.

### phase-03-videos/TD-08

**Recommendation:** entrada **MP4/MOV/Matroska/WebM**, vídeo **H.264/HEVC/VP8/VP9**, áudio opcional **AAC/PCM/Opus/Vorbis**, sem promessa de toda combinação/perfil. V1 rejeita HDR/interlaced por aprovação explícita, multicanal→stereo. Saída única MP4/H.2648bit420/AAC-LC ou sem áudio/faststart, download dessa representação. Remux só com vídeo real H.2648bit420, áudio ausente/AAC-LC compatível, SDR progressivo, orientação/SAR/cores/profile/level/geometria sem transformação e predicate satisfeito; senão libx264 veryfast/CRF23/yuv420p/AAC128k. Predicate/browser matrix provisória na especificação final e verificação, sem quota duração/resolução/FPS/scope-broaden. Preservar orientação/cores SDR/proporção sem dupla rotação, output seekable finalizado/faststart/upload streaming, não pipe MP4 comum. Decode integral nos dois caminhos antes de ready, corrupção/truncamento/falha→failed; metadados finitos/duração>0/JPEG/CAS fence vigente. Pin oficial x264 **b35605ace3ddf7c1a5d67a2eb553f034aef41d55**, archive SHA **cd71a7515b0e9a012e1ac9b1f8415bebcaf6fc97d4db32286642ac4c0fbe24f9** e receita abaixo selecionados, integridade oficial+hash **não autoria PGP**. GPL local fonte/notices, sem enable-nonfree/publicação; OQ-2 documentalmente resolvida, build/encoders/runtime ainda gates não executados.

**Libraries:** FFmpeg, libx264

**Revisions:**
- 2026-11-29 — AMB-4/5/OQ-3: matriz aprovada, HDR/interlaced rejeitados na v1 e downmix stereo; decode integral inclusive remux. Rationale: restrição nova explicitamente aprovada e GPL local com fonte/notices; browser matrix provisória.
- 2026-11-29 — OQ-2: x264 oficial b35605ace3ddf7c1a5d67a2eb553f034aef41d55 e archive SHA selecionados; autoria PGP não estabelecida, encoder/build ainda não provados. Rationale: aprovação explícita de origem oficial+integridade pinada, sem fabricar assinatura.

### phase-03-videos/TD-09

**Recommendation:** stream real selecionado com duração válida $D>0$, timestamp **$t=\min(1,D/2)$ segundos**, fallback **primeiro frame decodificável** se seek não entregar frame, incluindo vídeos curtos. Bounding box **640×360**, sem upscale/stretch, orientação correta, pixels quadrados e proporção preservada; mjpeg **q3**, deadline **30s** para a operação incluindo fallback, JPEG **≤2MiB**. Decodificar/validar JPEG e dimensões antes de ready; nenhum frame/JPEG inválido implica falha observável, não placeholder. Caps são da thumbnail, não resolução máxima do input. Geração/fence/cleanup TD-05/12; build 9.1 deve provar encoder mjpeg e filtros necessários, fonte lista não equivale ao binário.

**Libraries:** FFmpeg

**Revisions:**
- 2026-11-29 — AMB-6: min(1,D/2), primeiro decodificável, 640x360 sem upscale/stretch, q3/30s/2MiB e JPEG validado. Rationale: defaults explícitos; falha não vira placeholder nem ready.

### phase-03-videos/TD-10

**Recommendation:** UUIDv4 servidor persistido com DB UNIQUE/retry de colisão; UUID não autoriza. Resolver autenticado **GET/HEAD →307 + Location + Cache-Control:no-store**, signed URL correspondente **300s**, sem Range fixo assinado. GET com **Range malformed ou múltiplo →400 de domínio da aplicação** no envelope herdado; Range único sintaticamente válido fica no storage nativo: **206** quando satisfatível e **416** fora do tamanho, sem inventar bytes/proxy. Cobrir bounded/open-ended/suffix/clamping, GET sem Range200. **HEAD da aplicação ignora Range**, assina **HEAD próprio**, sem body, não reutiliza signed GET; teste separado de HEAD storage. GET download assina **Content-Disposition:attachment sanitizado no destino**, playback inline/video/mp4 e JPEG image/jpeg; não basta header no redirect. Autorizar dono/estado na emissão (TD-11); URLs bearer não são revogadas instantaneamente por logout/DB e request iniciado pode continuar após expiração. Cliente resolve novamente para novo request/seek expirado. CORS/origem TD-02 e interop real Range/HEAD/headers são gate OQ-4. Streaming progressivo, sem HLS/DASH.

**Libraries:** @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, Node.js

**Revisions:**
- 2026-11-29 — AMB-9/10: resolver307/no-store GET/HEAD300s; malformed/multiple Range400, válido206/416 no storage; HEAD ignora Range. Rationale: política explícita aprovada sem prometer revogação bearer imediata.
- 2026-11-29 — OQ-4 documental resolvida por contrato explícito de testes TD-02/03/10; execução MinIO real permanece obrigatória nos SIs. Rationale: separação de planejamento e aceite aprovada pelo usuário, sem alegar interop verificada.

**OQ-4 — contrato planável, runtime não verificado:** AWS SDK3.1180.0 contra MinIO source-build do TD-04, bucket/prefixo e DB/fila descartáveis, fixtures pequenas, serviço interno `minio` e origem pública assinada sem reescrita. Os SIs storage/upload/leitura devem verificar:

| Contrato | Evidência de aceite posterior |
| --- | --- |
| MD5/assinatura | `ContentMD5` + `signableHeaders`, header efetivamente assinado; PUT correto aceito, MD5 ausente/incorreto ou bytes corrompidos rejeitados sem parte válida; não fallback sem integridade. |
| Multipart/manifesto | Create/PUT/ListParts paginado, geometria/números/tamanhos/ETags exatos, manifesto congelado, complete/HEAD final identidade/tamanho; extras/ausentes/divergência rejeitados. |
| CORS/origem | Preflight permitido, métodos/headers necessários, ETag/Range expostos; origem não permitida sem autorização CORS. Configuração efetiva, não presumir PutBucketCors. |
| HTTP | Resolver307/no-store; destino GET200/206/416, Content-Range/bytes corretos, bounded/open-ended/suffix/clamping; malformed/multiple400 aplicação; HEAD próprio sem body/Range ignorado aplicação. |
| Download/prazo | Attachment sanitizado/content types no destino, GET/HEAD assinados distintos; expiração/renew de novos requests/seeks sem prometer interromper request iniciado. |
| Abort/cleanup/recovery | Abort repetido/PUT em voo, expiry24h absoluta, ACK ambíguo/NoSuchUpload via HEAD, cleanup reconciliado; preservar leases/geração ativa/resultado vencedor. |

Registrar comandos/versões/digests construídos/status/headers/bytes/assertions e cleanup sem segredos/bearer URLs. Políticas/resultados esperados/desfecho de incompatibilidade estão definidos: **OQ-4 resolved_by TD-10 apenas documentalmente**. Mocks/approval não substituem testes reais. Falha de interop bloqueia SI/entrega e volta ao usuário sem fallback; não é prova exigida antes de implementar.

### phase-03-videos/TD-11

**Recommendation:** owner-only em create/sign/list/renew/complete/abort/status e emissão playback/JPEG/download, revalidado no serviço com guards/JWT herdados. **Auth ausente/inválida401; não dono ou inexistente404 sem vazar existência; dono com estado/prazo/geração incompatível409** no envelope `{ statusCode, error, message }` com códigos de domínio. Draft nasce ao iniciar; status owner pode informar todos os estados, mas bytes só em **ready** após decode completo/metadados/JPEG/CAS; draft/processing/failed retornam409 ao owner no resolver. Create usa canal do dono; sign/list/renew somente sessão uploading dentro24h; complete/abort e replay seguem TD-05, abort repetido é idempotente. Cliente não fornece owner/bucket/key/upload ID arbitrários. Original nunca é download exposto; playback/JPEG e download da representação ready exigem dono na emissão. Links já emitidos são bearer reutilizável até expirar; logout/revogação DB não os revoga instantaneamente. Ready não é published; não liberar guard global nem adicionar acesso anônimo/share nesta fase. Ausência de auth precede inspeção de existência/estado; critérios HTTP e ownership runtime devem ser testados, não foram executados aqui.

**Libraries:** @nestjs/jwt, @aws-sdk/client-s3, @aws-sdk/s3-request-presigner

**Revisions:**
- 2026-11-29 — AMB-5/10: owner-only e 401/404/409 por auth/existência/estado, replay conforme manifesto e bytes somente ready. Rationale: respostas explícitas preservam privacidade e envelope herdado.

### phase-03-videos/TD-12

**Recommendation:** scratch seekable/um job/caps TD-06, non-root/read-only/capabilities reduzidas/filho sem segredos, não sandbox de rede ou certificação. Política detalhada abaixo aprovada: estimador de mídia/re-reserva dinâmica **I+O+T+H por dispositivo**, sem O≤I/teto CRF/quota nova, copies/faststart/multipart/headroom e serviços sem dupla contagem. API512MiB/Redis256MiB(maxmemory96MiB,noeviction+AOF)/MinIO1GiB/worker2CPU2GiB; demais CPUs/margens/intervalos/estágios são valores escolhidos da proposta, não requisitos originais nem caps aplicados. Medir mounts/UID/capacidade/serviços e reservar crescimento não materializado atomicamente; pressão para novas admissions, failed recuperável/close/cleanup parcial, **preserva original/intenção/vencedor, nunca falso ready**. Watchdog120s/deadline max(600s,20D) orçamento de processamento não quota input; TERM→KILL5s/pós-close, reconcile30s/outbox terminal+7d/perdedores sem lease+24h. Expiry24h respeita resume/writes em voo/geração ativa. Fixtures pequenas somente após Gate C; override local futuro sob /Users para data/scratch/fixtures, sem Docker Desktop global, infraestrutura real no SI. Benchmark obrigatório3x/mesma VM-caps-rotas-mounts/10req/s/max20inflight/p95≤baseline+100ms E≤300ms/p99≤1s/zero5xx inesperado-timeouts/RSS API≤baseline+100MiB nas janelas integrais upload/processamento. Mídia válida real10e9 até ready e workload remux/encode representativo; MP4 free só fronteira. Registrar hash/tamanho/tempos/CPU/RSS/event-loop/disco/throughput/retries/caps/Range/JPEG/download/cleanup; falha bloqueia entrega. AMB-7 documentalmente resolvida, capacidade/admission/caps/benchmark ainda não executados; 40GB/host free não provam suficiência e fixtures pequenas não dispensam10GB.

**Libraries:** Node.js, FFmpeg, @aws-sdk/client-s3, Docker

**Revisions:**
- 2026-11-29 — AMB-7/8: reserva I+O+T+H, watchdog120/deadline max(600,20D) e benchmark3x/10req/s/20inflight com limiares aprovados. Rationale: defaults explícitos de aceite, não quotas de input; VM/output ainda não medidos nem plenamente definidos.
- 2026-11-29 — Estágios e bind mounts locais: fixtures pequenas após Gate C, override futuro do projeto para data/scratch/fixtures no host; testes10GB gated por capacidade medida e obrigatórios na entrega. Rationale: recomendação aceita pelo usuário nesta data; não autoriza mudar Docker Desktop global, criar mounts agora ou dispensar benchmark.
- 2026-11-29 — AMB-7: fórmula O/T/H, re-reserva dinâmica e envelopes da proposta pesquisada selecionados, sem quota CRF/output ou input; falha recuperável preserva original. Rationale: aprovação explícita do usuário, não capacidade/caps medidos nem requisito original do desafio.

**Especificação somente documental de bind mounts, SI posterior:** Compose canônico continua base, override local opt-in futuro. Origens absolutas configuráveis em diretórios exclusivos sob `/Users/<usuario>/…` já compartilhado; nenhum path/diretório/config criado agora. Contrato proposto:

| Papel | Variável de origem host futura | Destino proposto | Acesso |
| --- | --- | --- | --- |
| MinIO/data | `PHASE03_MINIO_DATA_HOST_DIR` | `/data` no MinIO | RW pelo UID/GID próprio; bucket privado, sem dados pessoais/storage persistido reaproveitado ou apagado. |
| Worker/scratch | `PHASE03_WORKER_SCRATCH_HOST_DIR` | `/scratch` no worker | RW seekable input/output/temporários por geração/tentativa; cleanup condicionado a lease/fence. |
| Test/fixtures | `PHASE03_TEST_FIXTURES_HOST_DIR` | `/fixtures` no gerador/cliente | RW somente gerador autorizado, RO consumidores; sem fixture10GB no overlay nem bytes pela API. |

SI verifica origens existentes sem autocriar, UID/GID/permissões, configuração Compose mesclada, identidade/capacidade host/container de cada filesystem, leitura/escrita/seek/isolamento e caps. Bind não é sandbox/limite/reserva automática/prova de throughput. Não ocultar/migrar/apagar dados antigos ao trocar mount sem autorização; incompatibilidade com Compose/daemon exige ajuste do projeto, não mudar Desktop/file sharing global. Nenhuma expansão/prune/exclusão autorizada nesta atualização.

**Admission por dispositivo:** somar fixture/original/storage/multipart coexistente/scratch input/playback local e remoto/faststart/JPEG/builds/serviços/headroom/reservas ativas sem contar espaço livre duplicado entre mounts do mesmo dispositivo. Orçamentos host/VM distintos não são intercambiáveis. Medir e provar suficiência/caps antes dos testes pesados, não agora.

**AMB-7 — política selecionada da proposta, não aplicada:** $I$ bytes exatos, $D>0$ segundos, $W,H_v,f$ geometria/FPS reais finitos; $b_s$ bitrate vídeo válido ou $8I/D$ indisponível, $a=128000$ bit/s com áudio/zero sem, $M=64MiB$.

$$
b_0=2\max(b_s,0{,}20WH_vf),\quad O_{encode,0}=\left\lceil1{,}02\frac{D(b_0+a)}8\right\rceil+M,\quad O_{remux,0}=\lceil1{,}02I\rceil+M
$$

0,20/fator2/2%/64MiB são heurísticas da proposta aprovada, não constantes oficiais/teto matemático CRF. Sem O≤I/VBV/maxrate/quota output/duração/resolução/FPS ou redução de qualidade. Metadados inutilizáveis: estimativa indeterminada/sondagem prevista/revisar capacidade antes de claim, não zero/rejeição permanente nova.

$R=I+O+T+H$ por dispositivo e coexistência real: scratch $I+2O+2MiB$, storage $2I+O+2MiB$, fixture $I$; único filesystem inicialmente vazio **$4I+3O+4MiB$**, antes de serviços/H. Faststart O e multipart I são contingências, não alocações inevitáveis; redução só por peak/coexistência medidos. $H_{host}=\max(5GiB,10\%F_0)$ e $H_{VM}=\max(1GiB,10\%F_0)$ uma vez por dispositivo, F0 disponibilidade inicial medida; DB/AOF/logs/builds/outros envelopes separados. Considerar APFS/sparse/VM dependente do host, não comparar device IDs host/Linux diretamente nem duplicar espaço.

Admission atômica: crescimento ainda não materializado + outras reservas ativas não materializadas + H contra F atual do UID (bavail*bsize). Arquivos existentes já reduziram F, não descontar reserva integral outra vez. Ledger persistente/lease/fence/reconciliação. Por progress **e timer1s**, medir S bytes escritos/timestamp válido0≤t≤D/F; bobs é máximo das amostras válidas $8\Delta S/\Delta t$ e média $8S/t$, denominadores positivos; rwrite bytes/s de relógio real é distinto.

$$
O(t)=\max\left(O_{anterior},O_0,\left\lceil1{,}02\left[S+2b_{obs}(D-t)/8\right]\right\rceil+M\right)
$$

Stat prevalece sobre progress N/A; sem timestamp válido manter projeção/reserva e monitorar crescimento, sem dividir por zero/somar S de novo. Extensão antecipada se restante $<\max(64MiB,2r_{write}\cdot5s)$; cresce pelo maior64MiB/25%O ou projeção maior, incluindo cópias/temporários futuros por dispositivo. Extensão insegura/ENOSPC/EIO/rajada/mux final: **parar novas admissions**, TERM→KILL5s/close, **failed recuperável capacity/resource-exhausted**, preservar original/intenção/histórico/vencedor; parcial só pós-close/lease/fence. Reprocessar com nova admission segura, sem ampliar retries/pausa infinita/bitrate inferior/falso ready. Watchdog120/deadline max(600,20D) continuam.

Envelopes da proposta escolhidos: **API512MiB/0,5CPU; Redis256MiB/0,25CPU/maxmemory96MiB/noeviction+AOF; MinIO1GiB/1CPU; worker2GiB/2CPU/concurrency1/128PIDs/threads2/filter1**. Redis160MiB não garante COW/buffers/rewrite/retention; medir INFO memory/persistence/OOM, outbox preservada/sem eviction. Subtotal3,75GiB/3,75CPU não inclui DB/Mailpit/kernel/page-cache/gerador/outros; medir stack inteiro, caps tetos não reservas/throughput. RSS benchmark≤baseline+100MiB adicional. Insuficiência exige medição/revisão com usuário, sem aumentar Desktop silenciosamente.

Fixtures selecionadas de desenvolvimento após Gate C **5–30s/até64MiB/um job/remux-encode-corrupção**, não quota API. VM alvo≥3GiB não substitui fórmula; envelope inicial1GiB crescimento não-mídia ajustado por medição. Builds preflight próprio sem competição com benchmark. Futuro remux10e9: $O_0=10.267.108.864$, mídia **70.801.326.592 bytes +4MiB** mais H/serviços/reservas; encode pode ser maior. Free histórico não prova viabilidade/mount operacional. Bind mounts locais futuros/benchmark3x mantidos, não configuração ou medição executada.

**OQ-2 — receita completa selecionada, provas de origem/build pendentes:** FFmpeg9.1 tar SHA **1a4d394ae63d190a526cd052eb4415c156b5c5e2df37efab41a7de0b8fde2433**, asc correspondente/chave oficial de release, primário **FCF986EA15E6E293A5644F10B4322F04D67658D8**. SI keyring isolado, inspecionar primário antes de importar; hash+PGP exit0/VALIDSIG ligado ao primário, rejeitar bad/expired/revoked/erro. GOODSIG/UID/short ID não basta; chave Git DD1EC9E8DE085C629B3E1846B18E8928B3948D64 não tar. Âncora oficial TLS, sem web-of-trust/PQ certificado; PGP não executado, obrigatório antes de aceitar build.

Debian builder/runtime bookworm-slim índice **sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e**, ARM64 Linux nativa Docker, snapshot apt único **20261129T000000Z/bookworm/main/Release12.15**, Packages.gz ARM64 **aee1ed47a695b38ecc6283e3952e8c3e18682cf7b2558ec62460a95c6d0b193b**,11.940.185 bytes. Raízes **gcc-12=12.2.0-14+deb12u1; binutils=2.40-2; libc6-dev=2.36-9+deb12u14; make=4.3-4.1; pkgconf=1.8.1-1; xz-utils=5.4.1-1+deb12u1; curl=7.88.1-10+deb12u15; ca-certificates=20230311+deb12u1; gnupg=2.2.40-1.1+deb12u2; debian-archive-keyring=2023.3+deb12u2**. Keyring da base pinada autentica InRelease→Packages→.deb, sem recommends; hashes raiz no cache pesquisado. Closure transitiva/alterações de base/runtime ELF a registrar/reproduzir em dois builds no SI, **não resolvida/instalada agora**; apt autentica índices, não assinatura individual .deb. Sem rolling/upgrade irrestrito/trusted=yes/AllowUnauthenticated/repo extra; exceção Valid-Until só snapshot congelado com assinatura/hash, não autenticação global desativada. Falha bloqueia SI antes de aceitar.

x264 oficial VideoLAN commit **b35605ace3ddf7c1a5d67a2eb553f034aef41d55**, archive SHA **cd71a7515b0e9a012e1ac9b1f8415bebcaf6fc97d4db32286642ac4c0fbe24f9**, API165/point0.165.x sem revision r inventada. SI HTTP/pipe fail fechado/hash antes de extrair/objeto Git e HEAD-tree-conteúdo tracked conferidos, sem stable móvel ou checksum atualizado automaticamente. **Origem HTTPS+commit+SHA/tree não autoria PGP**, assinatura oficial não estabelecida e distinção aprovada; MinIO/Go oficiais+SHA igualmente não PGP. Política futura de autoria assinada reabre com usuário.

Prefixo `/opt/media`, CC/AS gcc-12/binutils nativos/build paralelo2. x264 flags **--prefix=/opt/media --enable-static --disable-cli --disable-opencl --bit-depth=8 --chroma-format=420**, headers/lib estática/pkg-config próprios; limita encoder saída não input, sem NASM/x86/Clang/gas-preprocessor/NEON desabilitado. FFmpeg flags **--prefix=/opt/media --cc=gcc-12 --pkg-config=pkgconf --pkg-config-flags=--static --enable-gpl --enable-libx264 --disable-autodetect --enable-static --disable-shared --disable-doc --disable-ffplay --disable-network --disable-indevs --disable-outdevs --disable-x86asm**, PKG_CONFIG_LIBDIR=/opt/media/lib/pkgconfig. Manter decoders/muxers/filtros internos/AAC/mjpeg/swscale/swresample; sem libx265/libvpx/libopus/zimg extra, zscale/yadif não selecionados. Estático bibliotecas, não ELF/glibc totalmente estático. Paths `/build`, LC_ALL=C/TZ=UTC/SOURCE_DATE_EPOCH=1795132800 escolhido (não commit inferido), CFLAGS=-O2 -ffile-prefix-map=/build=. -fdebug-prefix-map=/build=.; sem march=native/autodetecção externa. MinIO Go/path/módulos/ldflags TD-04 acima; fonte Go checksum fornecedor não download verificado nesta escrita.

Registrar compiler/assembler/linker/flags finais/configure/buildconf/loader/closure/fontes/notices/licenças/SBOM/hashes e build próprio, sem toolchain/tidy/fallback automático. Dois builds limpos/digests finais/ARM64/encoders libx264-aac-mjpeg/decoders da matriz/filtros scale-transpose-setsar-format/faststart/probe/decode/JPEG/bootstrap/interop são **gates SI/entrega não executados**. GPL/AGPL só local fonte/notices, sem enable-nonfree/publicação/parecer jurídico. Receita e política são escolhas documentais aprovadas, não provas físicas ou manutenção certificada.

## Inherited Decisions Detail

_Herança das Fases 01–02 e do único documento correlacionado confirmado pelo usuário: OpenAPI NestJS. TDs deduplicados por referência. Versões e ranges herdados são recomendações históricas/candidatas, não pins instalados comprovados. Os TDs frontend são informacionais e não reabrem UI nem o escopo desta fase._

**Source:** [docs/phases/phase-01-configuracao-base/context.md](../phase-01-configuracao-base/context.md#L58-L83)

### phase-01-configuracao-base/TD-01

**Recommendation:** Option A (@nestjs/config) — Official, core-team-maintained, guaranteed NestJS 11 compatibility. The `registerAs()` factory pattern solves the TypeORM CLI sharing problem: the factory function can be imported as a plain function by `data-source.ts` while also serving as a DI injection token inside NestJS. Building a custom module recreates solved functionality; third-party packages carry maintenance risk.

**Libraries:** `@nestjs/config@^4.x`

### phase-01-configuracao-base/TD-02

**Recommendation:** Option A (Joi) — First-class integration with `@nestjs/config` via `validationSchema`, requiring zero custom wiring. Handles string-to-number coercion natively. Using a different tool for env validation vs. request validation is reasonable — env config is validated once at startup, DTOs are validated per-request. Zod is elegant but adds a third validation paradigm to the project.

**Libraries:** `joi@^17.x`

### phase-01-configuracao-base/TD-03

**Recommendation:** Option B (Namespaced/grouped with registerAs) — The project roadmap explicitly calls for auth, email, and storage in upcoming phases. Namespaced configs provide clear file boundaries per domain, typed injection via `ConfigType<typeof databaseConfig>`, and natural scalability. The `registerAs()` factory is dual-purpose: DI token inside NestJS and plain importable function for `data-source.ts`. Initial files for Phase 01: `src/config/database.config.ts`, `src/config/app.config.ts`.

**Libraries:** —

### phase-01-configuracao-base/TD-04

**Recommendation:** Option A (Shared registerAs factory) — Natural outcome of choosing `@nestjs/config` with `registerAs`. The factory is already callable by design. `data-source.ts` imports it, calls `dotenv.config()`, then calls the factory. Zero duplication, minimal code, no extra abstraction.

**Libraries:** `dotenv` (transitive via `@nestjs/config`)

**Source:** [docs/phases/phase-02-auth/context.md](../phase-02-auth/context.md#L72-L137)

### phase-02-auth/TD-01

**Recommendation:** Argon2id — For a greenfield project in 2026, Argon2id is the OWASP-recommended choice. The native build dependency is a one-time Docker setup cost. The project has no legacy constraints favoring bcrypt. OWASP minimum: 19MiB memory, 2 iterations.

**Libraries:** `argon2@^0.41.x`

### phase-02-auth/TD-02

**Recommendation:** Option A (@nestjs/passport) — The project plan includes only email/password auth for now, but the plugin architecture costs little and future phases may add social login. Aligns with official NestJS docs, making onboarding and maintenance easier.

**Note:** Decision deliberately diverged from the Recommendation during implementation — custom guards were preferred over `@nestjs/passport` to keep the dependency surface smaller; social login is not on the near-term roadmap, so the plugin-architecture benefit did not justify the extra abstraction layer.

**Libraries:** `@nestjs/jwt@^11.0.0`

### phase-02-auth/TD-03

**Recommendation:** Option A (Refresh Token Rotation) — Provides the strongest security model with automatic theft detection. The DB write overhead is acceptable for a video platform (auth refresh is infrequent vs. video operations). PostgreSQL is already in the stack, so no new infrastructure needed. Race conditions can be mitigated with a short grace period for the old token.

**Libraries:** —

### phase-02-auth/TD-04

**Recommendation:** Option B (Random Opaque Tokens in DB) — Revocability is important: when a user requests a new password reset, previous tokens should be invalidated. The DB table is trivial to implement, and the tokens table can also serve future needs (e.g., API keys). Keeps email tokens decoupled from the JWT auth system.

**Libraries:** —

### phase-02-auth/TD-05

**Recommendation:** Option A (@nestjs-modules/mailer) — Best NestJS integration with minimal boilerplate. Supports SMTP (matching the architecture diagram), works with MailHog/Mailpit for local development without external dependencies, and scales to any SMTP provider in production. Template engine support (Handlebars) simplifies email formatting. No vendor lock-in.

**Libraries:** `@nestjs-modules/mailer@^2.x`, `handlebars@^4.x`

### phase-02-auth/TD-06

**Recommendation:** Option A (class-validator + class-transformer) — This is a backend-only project (no shared schemas with frontend), so Zod's single-source-of-truth advantage is less impactful. class-validator is the documented NestJS approach, and the project already uses decorators extensively (TypeORM entities, NestJS DI). Fewer integration surprises with NestJS 11.

**Libraries:** `class-validator@^0.14.x`, `class-transformer@^0.5.x`

### phase-02-auth/TD-07

**Recommendation:** Option A (Custom Domain Exception Filter) — Provides machine-readable error codes that the Next.js frontend can switch on, without the overhead of RFC 9457's URI-based type system. The project is single-consumer (first-party frontend), so a simple `{ statusCode, error, message }` format with domain codes balances clarity and simplicity. The custom filter cost is low — two small files.

**Libraries:** —

### phase-02-auth/TD-08

**Recommendation:** Option A (@nestjs/throttler) — Native NestJS integration is decisive: the guard system allows scoping rate limiting to `AuthModule` only via module-level `APP_GUARD`, with `@SkipThrottle()` for exemptions. The project is single-instance with no distributed requirements, so in-memory storage is sufficient. Using express-rate-limit would bypass NestJS's DI and guard lifecycle for no clear benefit.

**Libraries:** `@nestjs/throttler@^6.x`

### phase-02-auth/TD-09

**Recommendation:** Option B (Opaque) — Since DB lookup is mandatory (TD-03), JWT signature adds no security value. Opaque tokens are shorter, leak no data, and are simpler to generate.

**Note:** Decision deliberately diverged from the Recommendation — JWT was kept to reuse the access-token signing/verification infrastructure (`@nestjs/jwt`), trading token size and base64-readability for a single token format across the codebase.

**Libraries:** `@nestjs/jwt@^11.0.0`

### phase-02-auth/TD-10

**Recommendation:** Option A — The platform is a video sharing service with URL-based channel handles. A strict `[a-z0-9_]` allowlist is the simplest and most portable choice: no extra dependencies, no edge cases around hyphen positioning, and the `user_<random>` fallback provides a valid handle even for extreme email prefixes. Hyphens can always be added in a future iteration if user feedback justifies it.

**Libraries:** —

**Source:** [docs/phases/phase-02-auth-frontend/context.md](../phase-02-auth-frontend/context.md#L80-L116)

### phase-02-auth-frontend/TD-01

**Recommendation:** Three reasons. (1) **Architectural fit.** The strict-BFF model in `next-frontend-config-base/TD-03` already nominates the Route Handler as the only NestJS caller; cookie-based sessions are the natural match, and Auth.js's framework adds layers between the BFF and the cookie that buy nothing because the backend is the auth authority — Auth.js's value (DB adapters, OAuth providers, magic-link, `getServerSession` helpers) is mostly unused in this configuration. (2) **Smaller blast radius.** A ~50-LOC session helper is grep-friendly, debuggable, and test-friendly via the existing MSW+BFF integration test pattern; a misconfigured Auth.js callback is a longer fault-isolation loop. (3) **Compatibility with Next.js 16 / React 19.** Built-in `next/headers` `cookies()` is the canonical primitive both runtimes already use; Auth.js v5 versions track Next.js majors with a lag, adding compatibility risk that Option A does not have. Option C is rejected as unsafe (`localStorage` for refresh tokens) and architecturally regressive (loses RSC personalization).
**Libraries:** —

### phase-02-auth-frontend/TD-02

**Recommendation:** Three reasons. (1) **Defense in depth on the cookie content** — `httpOnly` blocks JS, encryption blocks accidental log/proxy inspection; the marginal cost is one ~3KB dep. (2) **Single cookie to manage** simplifies logout (one `session.destroy()` call) and avoids the orphan-cookie failure mode of Option A. (3) **Room to carry minimal user metadata** (`userId`, `email`, `channelSlug`) lets `app/layout.tsx` RSC render the authenticated chrome (avatar, channel name) without a per-render `/auth/me` round-trip — Phase 04+ gains compound here. Option A is a viable downgrade if the team rejects `iron-session` for any reason; the migration A→B (or B→A) is a one-Route-Handler refactor with no test changes downstream because the BFF interface is unchanged. Option C is rejected: it solves a problem (server-side revocation) the project does not have at the cost of infrastructure the project does not own.
**Libraries:** iron-session

### phase-02-auth-frontend/TD-03

**Recommendation:** The single-flight detail is non-trivial and goes in the helper from day one — tested by MSW with a "two concurrent intercepted upstream calls; one refresh expected" assertion. Option B's client-driven pattern is rejected because it doesn't replace Option A (RSC still needs server-side refresh) — adopting B means doing both. Option C's pre-emptive timer is rejected because the failure modes (multiple tabs, sleep/wake) outweigh the latency saving and force a `"use client"` shell near the root.
**Libraries:** —

### phase-02-auth-frontend/TD-04

**Recommendation:** Three reasons. (1) **Decoupled from TD-05** — works with Route Handlers OR Server Actions; the form code does not change if TD-05 is revisited later. (2) **Aligned with shadcn's canonical form primitive** — the project already commits to `radix-nova` shadcn (`components.json`); `npx shadcn@latest add form` produces react-hook-form wrappers; choosing react-hook-form means using the supported primitive instead of hand-rolling around it. (3) **Zod-first developer ergonomics match the rest of the FE foundation** — `next-frontend-config-base/TD-01` chose Zod 4 for env; the same schemas-as-source-of-truth pattern carries to forms with zero new validator paradigm. Option B is rejected for impedance with shadcn's primitive and for over-investing in progressive-enhancement that the strict-BFF model does not require. Option C is rejected for the per-field boilerplate and the loss of client-side feedback on a project that values quick, type-safe form iteration.
**Libraries:** react-hook-form, @hookform/resolvers

### phase-02-auth-frontend/TD-05

**Recommendation:** Three reasons. (1) **Strict-BFF alignment.** `next-frontend-config-base/TD-03` named Route Handlers as the BFF surface; Option A keeps every mutation visible under `app/api/**`. (2) **Test scaffold already exists** — `next-frontend/CLAUDE.md` § Testing and `next-frontend-msw-foundation` were authored for Route-Handlers-as-functions; Option A reuses them with zero invention. (3) **Single mutation surface** — Phase 02 sets the precedent for Phases 03–07; uniformity beats per-mutation idiom-picking when the cost of inconsistency compounds (Option C). Option B has real ergonomic appeal for the simplest forms but fragments the BFF surface and forces test-pattern reinvention; if the team later wants progressive enhancement for specific forms, the migration A→B is per-form and doesn't require touching unrelated routes — A is the safer default and the cheaper baseline.
**Libraries:** —

### phase-02-auth-frontend/TD-06

**Recommendation:** Two reinforcing reasons. (1) **No first-render flicker, no round-trip** — the session is delivered in the same response as the page HTML; the Client Provider hydrates with the correct initial state; users never see "Login" briefly turn into their avatar. (2) **No new BFF endpoint** — the cookie is the source of truth, RSC reads it, the Provider broadcasts it; the BFF surface stays minimal. The `router.refresh()` requirement after mid-session mutations is a small price (one line in the relevant mutation handler) for the structural benefits. Option B is rejected for the double-read-and-flicker; Option C is dominated by Option B and rejected.
**Libraries:** —

### phase-02-auth-frontend/TD-07

**Recommendation:** Three reasons. (1) **First-paint-correct** — the user sees the right outcome on the first paint, no skeleton, no flicker. (2) **Single integration pattern across both flows** — confirmation is RSC-only; reset is RSC + Client form (TD-04, TD-05 patterns reused) — both share the "RSC owns the token, Client Component owns the input" split. (3) **Email-prefetch behavior** is solved at the backend's idempotent-confirmation level (a small note for `/plan-build` to confirm; not a separate TD). Option B's Route-Handler-as-link-target adds redirects for no clean gain. Option C is dominated.
**Libraries:** —

**Source:** [docs/decisions/technical-decisions-openapi-docs-nestjs.md](../../decisions/technical-decisions-openapi-docs-nestjs.md) — único correlacionado confirmado; três TDs decididos.

### openapi-docs-nestjs/TD-01

**Recommendation:** **Option A (`@nestjs/swagger`)** — é a única opção que preserva as decisões anteriores (`class-validator` em TD-06 de phase-02-auth) sem re-platform; o CLI plugin com `classValidatorShim: true` aproveita os decoradores `class-validator` existentes para inferir schemas, mantendo o boilerplate baixo. Nestia tem mérito técnico real mas o custo de migração do stack de validação inviabiliza-a sem uma decisão upstream de supersede de TD-06. Manual authoring é descartado.

**Libraries:** @nestjs/swagger

**Revisions:**

- 2026-05-12 — Esclarece que o CLI plugin (`classValidatorShim: true`) cobre apenas inferência de schemas de DTOs a partir de `class-validator`; documentação de operações, respostas tipadas por status code, contratos de erro (alinhados ao envelope de phase-02-auth/TD-07) e exemplos exigem decoradores explícitos (`@ApiOperation`, `@ApiResponse`, `@ApiBody`, `@ApiParam`, `@ApiQuery`, `@ApiExtraModels`). _Rationale:_ openapi.json gerado pelo bootstrap atual está genérico — sem detalhes de parâmetros, schemas de retorno por status, nem contratos de erro — porque a base instalada se apoiou só na introspecção automática. Esta revisão fixa que enriquecimento via decoradores explícitos faz parte da Option A escolhida, não é trabalho fora do escopo do TD.

### openapi-docs-nestjs/TD-02

**Recommendation:** **Option C (Ambos)** — o custo marginal sobre Option A é apenas um npm script (~15 linhas) e o benefício é uma fundação correta para futura integração FE (codegen offline) sem perder a UI interativa que dev/QA usam. Option B sozinho pune a experiência de desenvolvimento em dev/local; Option A sozinho compromete o pipeline de codegen futuro. Combinar é dominante.

**Libraries:** —

### openapi-docs-nestjs/TD-03

**Recommendation:** **Option B (Apenas em dev/staging)** — alinha com a postura defensiva já estabelecida em phase 02 e não compromete consumidores legítimos (o `openapi.json` commitado em TD-02 cumpre o papel de "spec consultável fora da UI"). Re-abrir como Option A ou C é trivial no futuro se um caso de uso de API pública aparecer.

**Libraries:** —

## Inherited Conventions

_Flattened from [docs/phases/phase-02-auth/context.md](../phase-02-auth/context.md#L164-L172); bullets compactados sem acrescentar restrições._

- Configuração por domínio com `@nestjs/config` e factories namespaced `registerAs`. _(from phase 02)_
- Variáveis de ambiente validadas por Joi no `ConfigModule.forRoot`. _(from phase 02)_
- Injeção tipada por `ConfigType<typeof xxxConfig>` e `@Inject(xxxConfig.KEY)`. _(from phase 02)_
- Data source carrega `.env` via `dotenv/config` antes de importar/chamar `databaseConfig`. _(from phase 02)_
- Parâmetros de conexão vêm de uma única factory `databaseConfig`, sem duplicação. _(from phase 02)_
- `TypeOrmModule.forRootAsync` com `ConfigModule` e injeção de `databaseConfig.KEY`. _(from phase 02)_

## Inherited Deferred Capabilities

_Informational-only: cópia da herança; não reabre UI nem transfere essas entregas para o backend da Fase 03._

| Capability | Status | Origin phase | Rationale |
| ----------- | -------- | -------------- | ----------- |
| Telas de frontend | deferred | phase-01-configuracao-base | `next-frontend/` is not initialized in this phase; UI surfaces start in a later phase. |
| Telas de cadastro, login, confirmação de conta e recuperação de senha | deferred | phase-02-auth | `next-frontend/` is not initialized in this phase; UI surfaces start in a later phase. |
| "Confirmação de conta via e-mail com link de ativação" | deferred | phase-02-auth-frontend | deferred_to_next_phase — UI landing screen de-scoped 2026-05-14; FE confirmation flow (TD-07) picked up by a future phase. BE side unchanged in `phase-02-auth`. |
| "Logout" | deferred | phase-02-auth-frontend | deferred_to_next_phase — logout button lives inside authenticated chrome (typically Phase 04). Phase 02 still implements POST `/api/auth/logout` (BFF route handler + `session.destroy()`) so the contract is ready when the chrome lands. |
| "Recuperação de senha (destination screen / set-new-password)" | deferred | phase-02-auth-frontend | deferred_to_next_phase — `/forgot-password` ships this phase sending the e-mail; the reset-password destination screen is absent from Figma → link destination remains a 404 until a later phase delivers the screen via `/screen-inventory` extension run. Documented as a known gap. |
| "Telas de cadastro, login, confirmação de conta e recuperação de senha" | deferred | phase-02-auth-frontend | a tela de confirmação da conta não será implementada nesta fase corrente, será adiada — the umbrella bullet's full coverage requires the confirmação and reset-password destination screens; both are deferred per Non-UI rows above. The 3 ship-this-phase telas (signup, login, forgot-password) are inventoried and covered by their own verbs; the umbrella bullet itself is deferred to the phase that lands the missing screens. |

**Sources:**

- [docs/phases/phase-01-configuracao-base/context.md](../phase-01-configuracao-base/context.md#L96-L101)
- [docs/phases/phase-02-auth/context.md](../phase-02-auth/context.md#L177-L182)
- [docs/phases/phase-02-auth-frontend/context.md](../phase-02-auth-frontend/context.md#L276-L284)

## Non-UI / Deferred Capabilities

_None._

## Testing Requirements

### nestjs-project

_Camadas requeridas pelo [guia de testes](../../../.claude/skills/testing-guide-nestjs-project/SKILL.md#L67-L87). Requisitos de execução e evidência do [roteiro aprovado](../../plano-execucao-desafio-fase-03.md); nenhum teste ou benchmark foi executado nesta consolidação._

| Artifact type | Required layers |
| --------------- | ----------------- |
| Entity | Integration: constraints, defaults, `select: false` |
| Service with branching + DB | Unit: branch logic (mock repo) + Integration: DB contract |
| Service with DB only (no branching) | Integration: DB contract |
| Service with configured lib (JWT, cache) | Unit: real lib with test config |
| Service with side-effect dep (email, storage) | Integration: real capture service (Mailpit) or local adapter |
| Module with configured imports | Unit: compilation test |
| Controller | E2E only — do NOT write unit tests |
| DTO | E2E: one validation wiring test per endpoint |
| Guard (delegates to service for business logic) | E2E + Unit if complex internal logic |
| Guard (simple, delegates to Passport) | E2E only |
| Strategy (Passport) | E2E via guard |
| Pipe (custom transformation/validation) | Unit |
| Interceptor (response transform, logging) | Unit and/or E2E |
| Exception Filter | Unit + E2E |
| Middleware | E2E |

- Executar comandos Node/npm, migrations e testes somente no Docker; conexões internas usam nomes de serviços Compose.
- Antes de suites destrutivas, confirmar banco descartável e configurar **ambos `DB_NAME` e `DB_DATABASE`** para esse banco; nunca usar dados do usuário. Testar migrations up/down com `synchronize: false`.
- Serializar processos que compartilham DB, storage ou broker; `--runInBand` não serializa processos Jest distintos. Paralelismo externo só com banco, namespace de fila e bucket/prefixo exclusivos, incluindo cleanup.
- Integração real com MinIO: multipart/ETags, lotes, expiração/renovação, endpoint de assinatura, conclusão/tamanho, abort e ownership; mocks não substituem esse contrato.
- Broker/worker e FFmpeg/ffprobe reais: fixture conhecida até `ready`, metadados e JPEG decodificável; inválido até `failed`, curto/rotacionado, duplicação, kill/restart, indisponibilidade e cleanup.
- HTTP E2E: JWT, ownership, ValidationPipe, envelope herdado, rascunho imediato, conclusão assíncrona e idempotência. Reproduzir a configuração global da aplicação e fechar aplicações/conexões.
- Streaming: seguir resolver/redirect até o destino e conferir Range/`206`, `Content-Range`, bytes, `416`, HEAD e resposta sem Range; redirect não é `206`. Download: attachment, tamanho e bytes corretos.
- Teste real de **10GB em execução exclusiva**, com fixture gerada sob demanda, sem arquivo gigante versionado ou buffering integral; separar das suites rápidas. Conferir transferência no limite exato aprovado, rejeição acima, conclusão, processamento, thumbnail e responsividade concorrente da API.
- Registrar MD5 assinado por parte e SHA-256 streaming do original, tamanho, tempos, CPU/RAM/disco/event-loop/throughput/retries e baseline. Critérios aprovados, ainda não medidos: 3 repetições,10req/s,max20inflight,p95≤baseline+100ms **E**≤300ms,p99≤1s,zero5xx inesperado/timeouts,RSS API≤baseline+100MiB. Transferência real válida10e9 e workload representativo remux/encode; MP4 free válido só prova fronteira. Falha bloqueia entrega, não é requisito numérico original do desafio. Fórmula O/T/H/envelopes/re-reserva e falha recuperável selecionados em TD-12; medir mounts host/VM por dispositivo e provar admission/caps/pressão antes dos testes pesados, sem host free/scratch40GB como prova. Fixtures pequenas após Gate C não dispensam10GB; build/interop/10GB ainda não executados são aceite posterior, não bloqueio documental por si só.
- Antes de ready, decodificar todo output inclusive remux, metadados finitos/duração>0 e JPEG≤2MiB decodificável; validar short/rotated/noaudio/stereo e rejeição HDR/interlaced explicitamente aprovada. Predicate e browser matrix provisória exigem especificação final/verificação. Provar MD5 ausente/incorreto, manifesto exato paginado/HEAD final, sessão24h absoluta sem extensão, replays/abort e cleanup de writes em voo.
- HTTP: resolver307/no-store, GET/HEAD assinados300s, malformed/multiple Range400 de domínio e único válido206/416 storage; HEAD aplicação ignora Range e assina HEAD próprio, download attachment no destino. Auth401, não dono/inexistente404, dono/estado409, bytes só ready. URLs bearer não revogam instantaneamente por logout.
- Recovery: 5 tentativas transitórias exponencial5s/jitter0,5, produtor/publicação finitos por ciclo sem hot loop; outbox até terminal+7d independente da fila24h/1000 e7d/10000. Lease60/heartbeat15/reconcile30, watchdog120/deadline max(600,20D), perdedores apenas sem lease+24h, drain60/grace90/TERM→KILL5. Esses budgets não são quota de entrada; testes de crash/broker perdido/fence/cancelamento ainda gates.
- Durante desenvolvimento, suites afetadas; antes da entrega, suite completa, typecheck, lint, build e bootstrap efetivo do worker com binários/assets, além dos contratos OpenAPI herdados.
