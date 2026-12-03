---
scope_type: phase
related_phases: [3]
status: decided
date: 2026-11-29
scope_description: "Backend da Fase 03: upload direto de até 10GB em MinIO, fila/worker, consistência e recuperação, processamento, thumbnail, URL estável, streaming/download e recursos."
---

# Technical Decisions — Phase 03: Vídeos

## Revisão vigente — mínimo DESAFIO, 2026-12-03 (aprovada)

Decisão expressa do usuário: entregar o mínimo das nove capacidades do [desafio](../../DESAFIO.md), validar após implementação offline. Este adendo substitui obrigações futuras conflitantes de Recommendations/Decisions/receitas e revisões abaixo, não resultados históricos. Sem nova pesquisa externa, comando ou alegação de compatibilidade runtime; APIs/pins não alterados nesta passagem.

| TD | Decisão vigente e correspondência em fonte |
| --- | --- |
| TD-01–06 | Reutilizar stack, multipart direto, entidades/título/UUID, completion+outbox, relay/BullMQ/Redis e worker lean separado já presentes. Compose seleciona worker 2CPU/2GiB/128 PIDs/concurrency1; API0,5CPU/512MiB continua tail até início explícito, flag HTTP habilitada. Nenhum consumer de mídia na API. |
| TD-07–09 | Usar Dockerfile.runtime com Node digest existente, snapshot Debian assinado e pins FFmpeg5.1.9/libx264 lidos; util-linux/CA vêm do snapshot (sem afirmar pin individual/closure/fontes-notices retidos nessa receita). MP4/H264/yuv420p atende schema atual; JPEG real. Probe playback/decode JPEG presentes, decode integral MP4 ausente e não gate mínimo. Packaging/proveniência avançada, proofs/registry/transporte customizado/sandbox adicional e matriz exaustiva ficam fora da entrega mínima; não confundir receita com imagem construída. |
| TD-05/06/12 | Schema lean não exige processing_binding (não mapeado). Protótipo preservado/opt-in, não ativar nem gerar migration para satisfazer extras. Preflight instantâneo combinado5O+I+2J+1GiB nos dois mounts, cap por arquivo/monitoramento/falha segura; não quota global/ledger durável de processamento/CRF teto. Manter fence/leases/retries e retenção de originais/reservas/objetos incertos. Completion freeze/crash+HEAD ausente permanece503, reconciliador sem automação: limitação conhecida, não prometer recovery total. |
| TD-10–12 | Leitura owner-only/GET-HEAD/307/no-store, bytes/Range/attachment no storage. Validar fixture pequena real e uma transferência válida exata10e9 com integridade e responsividade observável, sem três repetições/workloads extras ou limiares sintéticos anteriores obrigatórios. Browser simples play/seek identificado sem UI nova. Full/E2E/tsc/lint/build/bootstrap e documentação continuam indispensáveis. |

**Estado/evidência:** implementação do fluxo principal pronta em fonte para validação, não aceita. A busca exata não encontrou a antiga integration-spec do registry; prototype-test/config/script guardados presentes e regex padrão/integration inalterados: blocker de relocação fechado em fonte, não discovery executado. Harnesses integrado/browser/10GB ainda precisam existir/ser exercitados. [Checklist de validação](../plano-execucao-desafio-fase-03.md#checklist-exato-de-validação-pendente--executar-somente-depois). Contagens1/6 e5/24,baseline383/52 e vereditos clean antigos preservados; sem novo clean/freshness, runtime ou conclusão da fase.

## Revisão anterior — 2026-11-30 (histórico supersedido)

Origem: simplificação aprovada pelo usuário e [DESAFIO.md](../../DESAFIO.md), especialmente persistência com **título** e critérios únicos de aceite. Este bloco **supersede as partes conflitantes das Recommendations, Decisions, Summary, receitas e questões históricas abaixo**, sem alterar o que foi escolhido/executado no passado. TDs não afetados e constraints de segurança/persistência continuam válidos. O [roteiro vigente](../plano-execucao-desafio-fase-03.md) registra os limites da revisão; [progresso](../phases/phase-03-videos/progress.md) mantém5/24 históricos e SI-03.4.2 parcial.

| TD | Recommendation/Decision vigente e motivo |
| --- | --- |
| TD-01/02/03/04 | Stack existente preservado: @nestjs/bullmq12.0.2/BullMQ6.7.10/ioredis5.11.1/AWS SDK3.1180.0/TypeORM0.3.28 e MinIO já implementado. Upload direto10e9, partes64MiB, lote12, concorrência3, MD5 assinado, SHA256, sessão24h e endpoints interno/público separados mantidos. Sem reconstrução do MinIO nem troca de stack. |
| TD-05 | Outbox transacional, IDs/geração duráveis, manifesto imutável, HEAD pós-complete ambíguo, fence/CAS, lease e retry básico mantidos. Título obrigatório no draft (trim,1–255) implementado/aceito no SI-03.12: entidade/criação/status/DTO/migration aditiva e metadata compilada; HTTP/ValidationPipe/schema exportado da rota pendentes SI-03.13. Preservar intenção até terminal+7d e não apagar vencedor/original. Matriz exaustiva de crash/cleanup avançado adiada; recuperação mínima, aborto e limpeza segura pós-close continuam. |
| TD-06 | Worker Nest application context separado, sem HTTP/consumer na API; concurrency1/2CPU/2GiB, shutdown/cancelamento limitado mantidos. **Runner2CPU/2GiB é executor distinto**, não altera API runtime0,5CPU/512MiB nem Argon2/assertions/timeouts. Testes afetados por incremento; full unit/integração+E2E no fechamento obrigatório. |
| TD-07 | **Option C — Debian FFmpeg/ffprobe7:5.1.9-0+deb12u1 ARM64**, libx264-164=2:0.164.3095+gitbaee400-3, CA20250419~deb12u2, snapshot20261129T000000Z bookworm main+bookworm-security, base Node25.6.0-slim ARM64 manifestsha256:06c8c982e598590c074998abf000c67ffb20c17faa675e4b4cff5666b08c4ab0. OQ-5 seleção concluída por pesquisa autenticada; pin/provas no cache e seção abaixo. Sem source-build FFmpeg/x264/dois builds próprios. SI-03.15 exige instalação/build/bootstrap/capacidades/mídia reais ainda não executados. Spawn sem shell, entradas locais/args fixos, pipes/deadlines/cancelamento, parsing fechado e decode integral mantidos. |
| TD-08 | **Option A — normalizar sempre**, um encode MP4/H.2648bit/yuv420p/libx264 veryfast CRF23/AAC-LC128k stereo ou sem áudio/faststart. Remux híbrido e build próprio x264 adiados. Input/SDR progressivo/rejeição HDR-interlaced e ausência de quotas duração/resolução/FPS preservados. Download normalizado ready, sem caminho adicional de original; metadata descreve bytes reais, não codec presumido. |
| TD-09/10/11 | JPEG real validado, duração>0/metadados/constraints ready/fence, UUID único, owner-only401/404/409, redirect307/no-store/GET-HEAD assinados/Range e attachment mantidos; sem proxy de bytes, acesso público, publicação ou frontend. Browser: uma prova real de play/seek identificada basta, não matriz de três. |
| TD-12 | Manter ledger/admission/quiescência implementados e verificação conservadora de espaço por dispositivo antes de I/O, cópias coexistentes/faststart/multipart/JPEG/headroom/serviços, monitoramento e falha segura ENOSPC/EIO/pressão→cancelar/close/failed recuperável. **Estimador adaptativo e re-reserva projetiva sofisticada adiados**, não a segurança de capacidade; CRF não limita bytes. Proibir1,5I/O≤I e contar F/H duplicados. Se não há orçamento de saída justificável, não iniciar; medir/revisar envelope sem quota nova. Uma transferência válida10e9 até ready com hash/integridade e responsividade, mesmos limiares anteriores; três repetições/workloads extras deixam de ser obrigatórios. |

**Revisions:**

- 2026-11-30 — TD-05/06/07/08/10/12: simplificação expressamente aprovada, contratos acima substituem somente obrigações futuras conflitantes; execução contínua em seis pacotes SI-03.12–17. Decisões antigas/evidências de cinco SIs aceitos e SI-03.4.2 parcial preservadas, sem concluir novo SI.

### OQ-5 — seleção concluída, 2026-11-30

Pesquisa fornecida pelo coordenador, lida integralmente nesta revisão; não reexecutada aqui. API observada Debian12/Bookworm ARM64/Nodev25.6.0, sem FFmpeg instalado; manifest oficial pinado acima puxado/inspecionado e cinco layers-base coincidentes com a imagem API. Não reutilizar base MinIO copiando Node desnecessariamente. APT autenticou ambos snapshots pelo keyring da base; simulação no Node exato com FFmpeg e CA: **198 novos,0 upgrades,0 removidos,22 não atualizados**, closure `Inst` SHA25626c1172bd831031764b31f07791e3b00dcb3c1b5a518894f751e3c1a4f1260c4. DEB FFmpeg baixado em tmpfs e hash7890aeb19a94d73e5d9281afa5ca07005804c1fca4f10791f4f2ce0df741b610 conferido. Proveniência completa no [cache vigente](../phases/phase-03-videos/library-refs.md).

Context7 `/websites/ffmpeg_documentation` solicitado5.1.9 retornou **current**, não exato; complementado com fonte oficial Debian7:5.1.9-0+deb12u1 (build rules, encoders, probe e muxer MOV). Fonte declara GPL/libx264/AAC/mjpeg e matriz/filtros; **não é teste executável**. Pacote possui closure desktop/device substancial mesmo sem recommends: lean remove toolchain artesanal, não promete binário mínimo. Inclui protocolos de rede: manter restrições de entrada local e sandbox de rede runtime; nomes internos de serviço na comunicação do worker. Fontes/notices FFmpeg/x264/dependências obrigatórios; Debian identifica binários GPLv2+, sem combinação nonfree, não parecer jurídico/certificação de segurança.

Receita SI-03.15: base/digest acima, fontes APT snapshot Debian bookworm main e debian-security bookworm-security, signed-by keyring da base, `check-valid-until=no` **somente nessas entradas**; assinatura/hash continuam obrigatórios. Bootstrap HTTP autenticado porque base carece de CA; instalar raízes exatas FFmpeg/CA sem recommends, reter InRelease/Packages/keyring/hashes DEB e manifesto instalado completo, depois HTTPS. Nunca trusted=yes/allow-unauthenticated. Registrar libx264 e bibliotecas libav*7:5.1.9-0+deb12u1, libsdl2-2.0-0=2.26.5+dfsg-1 e closure final. **Não houve instalação, execução ffmpeg/ffprobe, build do worker ou smoke de mídia**; digest final/capacidades/real-media sob admission são gates SI-03.15.

- 2026-11-30 — TD-07/OQ-5: pacote/base/arquitetura/snapshot/closure simulada selecionados; TD-08 continua encode único. Resolve seleção documental, sem reabrir OQ-2 histórica ou fingir build/source authentication próprios.
- 2026-11-30 — TD-05/06: SI-03.12 aceito após revisão Looks-good sem blockers e [evidência](../phases/phase-03-videos/si-03.12-evidence.md) full383/383+E2E52/52,tsc/lint/build0 em runner2CPU/2GiB separado; 1/6 ativos,5/24 históricos inalterados. Fecha bloqueio de verificação antigo SI-03.4.2, não outro aceite histórico ou entrega de HTTP.

**Gate documental atual:** seleção OQ-5 concluída; veredito novo no [validation](../phases/phase-03-videos/validation.md) após refresh por mtimes reais. Clean/0 anterior e dirty/1 intermediário permanecem registros históricos, AMB1–10/OQ1–4 não reabertos. Runtime SI-03.15/browser/10GB/DoD final continuam obrigatórios e pendentes; SI-03.13 é o próximo pacote, ainda não iniciado aqui.

## Registro anterior — histórico; aplicar os overrides vigentes acima

<!-- markdownlint-disable MD032 -->
<!-- Revisions keep bullets adjacent to the field: the pipeline reader stops at a blank line. -->

_Subprojects in scope:_

- [nestjs-project/package.json](../../nestjs-project/package.json) — backend e infraestrutura Docker; TD-01–12 cobrem storage, controle, processamento e entrega.
- [next-frontend/package.json](../../next-frontend/package.json) — sem implementação nem nova escolha de UI nesta fase; TD-02/03/10 descrevem contratos Cross-layer para o futuro cliente. BFF e tipagem OpenAPI existentes são herdados, não reabertos.

## Escopo, herança e natureza da evidência

As nove capacidades da [Fase 03](../project-plan.md#L67-L85) delimitam este documento; o [roteiro](../plano-execucao-desafio-fase-03.md) restringe a entrega ao backend. MinIO/S3-compatible e upload sem bytes pela API são restrições do desafio, não alternativas abertas. UI, publicação/listagens, exclusão pelo usuário, CDN e HLS/DASH ficam fora do escopo.

Herdar [phase-01-configuracao-base/TD-01–04](technical-decisions-phase-01-configuracao-base.md): configuração namespaced, Joi e fonte compartilhada com CLI; [phase-02-auth/TD-02/03/06/07/09](technical-decisions-phase-02-auth.md): guards customizados com JWT, rotação, DTOs e envelope `{ statusCode, error, message }`; [openapi-docs-nestjs/TD-01–03](technical-decisions-openapi-docs-nestjs.md) e [tipagem frontend](technical-decisions-next-frontend-openapi-typing.md): Swagger, artefato exportado e pipeline existente. Nenhuma dessas escolhas é reaberta.

Síntese dos relatórios R1–R3 abaixo, lidos integralmente. Na consolidação inicial, não houve nova consulta externa, instalação, pull/build de imagem, teste de interoperabilidade, benchmark ou aprovação; o artefato escrito sozinho não encerrava Gate B. Não foram criados contexto, plano ou SIs naquela escrita. A aprovação inicial abaixo é histórica; o contrato vigente está nas Recommendations e Revisions de resolução posterior. O ledger original permanece histórico, não representa o conjunto selecionado de dependências.

## Aprovação da direção técnica — 2026-11-29 (registro histórico)

O usuário respondeu **“aprovado”** à pergunta exata: **“Aprova as recomendações como direção técnica, mantendo imagens, versões e compatibilidade como pendências a resolver no planejamento? O acesso anônimo continuará fora do escopo salvo aprovação explícita.”**

Os 12 TDs ficam aprovados **como direção condicional**: opção **A** em todos, exceto **TD-08, opção B**. O frontmatter `status: decided` registra essa escolha de direção, **não certificação de runtime, compatibilidade, imagens ou prontidão de implementação**. Recomendações candidatas, ledger de fontes e lacunas permanecem válidos; seus números não se tornam parâmetros aprovados por este registro.

- **TD-04:** A condicionada à comprovação de source-build/disponibilidade e à revisão de licença, segurança e manutenção. A resposta não certifica AGPL, aceitação de risco jurídico, suporte, imagem executável ou digest pelo usuário.
- **TD-11:** A, owner-only, incluindo download da representação de playback recomendada, não do original. A matriz detalhada de operações, estados e respostas de autorização permanece pendente; acesso anônimo continua fora do escopo salvo aprovação explícita.
- **Não aprovados:** pins exatos, imagens/digests, matriz de mídia/browsers e HDR/interlacing/downmix, retenção, retry/lease/timeout budgets, quotas, caps e limiares/execução de benchmark. Esses itens exigem resolução e evidência no planejamento.

**Gate B:** direções aprovadas, com pendências técnicas preservadas. **Gate C:** em início de consolidação, próximo passo do pipeline; nenhum contexto pronto ou validation `clean` é alegado. **Gate D:** não iniciado.

## Resolução das respostas explícitas — 2026-11-29

Após a aprovação de direção, o usuário escolheu **todos os defaults operacionais** materializados nas 12 revisões abaixo e autorizou explicitamente **“Validar Redis 7.4.12 sob RSALv2/SSPLv1”**; essa autorização não estende AGPL ao Redis. Letras preservadas: **A em TD-01–07/09–12, B em TD-08**. São critérios/defaults aprovados a verificar; não requisitos numéricos originais do desafio nem resultados medidos. Falhas de aceite bloqueiam a entrega; fallback ou downgrade exige informar o usuário e nova escolha, nunca substituição silenciosa.

MinIO Community source-build AGPL e FFmpeg/libx264 GPL foram autorizados **somente para uso local no desafio**, com fonte e notices, sem `--enable-nonfree`, publicação/redistribuição externa ou parecer jurídico. Esse aceite não certifica segurança/manutenção. A rejeição de **HDR/interlaced na primeira versão** é restrição nova expressamente aprovada, não dedução do enunciado; não se adicionam quotas de duração/resolução/FPS.

Seleção documental de versões resolvida; binários, imagens finais, interop e aceitação runtime não verificados. Após o ajuste de estágio aprovado abaixo, **AMB-7 e OQ-2 permanecem abertas por especificação material incompleta**; OQ-4 está documentalmente resolvida pelo contrato de testes, não por execução. A pesquisa externa desta sessão está em [library-refs.md](../phases/phase-03-videos/library-refs.md). `status: decided` significa decisão; [validation.md](../phases/phase-03-videos/validation.md) permanece **dirty com 2 issues abertas**. Nenhum pacote instalado, pull/build, fixture, teste de nova infraestrutura, benchmark ou commit nesta atualização; nenhum próximo estágio executado.

## Separação de planejamento e aceite — aprovação do usuário, 2026-11-29

Origem: o usuário aceitou **avançar com fixtures pequenas e preparar bind mounts para teste de 10GB, sem mudar Docker Desktop global; override Compose local posteriormente; benchmark de 10GB ainda obrigatório na entrega**. Esta atualização apenas documenta essa autorização, não a executa e não libera Gate C enquanto houver escolhas materiais abertas.

- **Planejamento/Gate C:** especificar fontes/pins autenticáveis e receitas reproduzíveis, checagens de proveniência, testes de interoperabilidade e admission/recursos, com desfechos de falha explícitos. Não exigir imagens finais, build/bootstrap/interop ou evidência de 10GB antes de sua implementação. OQ-2 permanece aberta porque a receita ainda não é completa, não porque falta executar um build futuro.
- **SIs/entrega:** construir e verificar binários/imagens/pins, registrar digests finais, provar bootstrap/encoders/filtros ARM64, interop/recovery e caps/admission. Todos esses aceites são obrigatórios; falha impede concluir o SI afetado e a entrega. Incompatibilidade exige informar o usuário, sem fallback/downgrade silencioso.
- **Desenvolvimento:** fixtures pequenas ficam permitidas após Gate C, sob admission compatível com o ambiente real. Testes pesados continuam condicionados à capacidade medida; falta de capacidade adia o teste, não dispensa o limite de 10e9 nem o benchmark integral.
- **Histórico de readers:** a passagem anterior sem ferramenta de subagent emulou contratos de leitores na thread principal. Não foi despacho externo de `decisions-reader`/`decisions-detail-reader`; contagens históricas não certificam invocação. Esta atualização usa leitura direta, sem alegar subagents.

---

## TD-01: Broker de processamento e política de entrega

**Scope:** Backend

**Capability:** Serviço de processamento em segundo plano (filas)

**Context:** Processamento pesado deve sair da API; retries e indisponibilidade do broker não podem perder a intenção durável do TD-05. Compatibilidade declarada não equivale a execução validada.

**Options:**

### Option A: BullMQ + Redis

Jobs com retries, backoff, locks renováveis e stalled; Redis dedicado persistente. **Pros:** integração Nest e tarefas adequadas ao Compose. **Cons:** operar memória/persistência; AOF `everysec` pode perder aproximadamente 1 s; dedup não garante exactly-once.

### Option B: RabbitMQ

Mensagens persistentes, filas duráveis/quorum, confirms e ACK após commit; tratar não roteáveis. **Pros:** routing/replicação explícitos quando HA domina. **Cons:** política própria retries/DLQ/ACK; quorum em nó único não tolera perda desse nó.

### Option C: SQS

Broker AWS com visibility heartbeat/DLQ; worker protege resultado/idempotência. **Pros:** operação e durabilidade gerenciadas. **Cons:** IAM/rede/custo/AWS e teto de visibilidade de 12 h desde recebimento para jobs longos.

**Recommendation:** Option A — selecionar `@nestjs/bullmq` 12.0.2, BullMQ 6.7.10, **ioredis5.11.1** explícito e Redis7.4.12-bookworm sob RSALv2/SSPLv1. Revisão aprovada: TypeORM0.3.28 exige peerOptional ioredis^5.0.4; instalação6.1.0 falhou ERESOLVE e dry-run5.11.1 resolveu sem force/legacy-peer-deps. BullMQ6 exige ioredis≥5, Node25.6 satisfaz engine≥12.22; compatibilidade instalada/bootstrap ainda exige prova. Redis dedicado noeviction+AOF com retry em pressão e intenção preservada. Execução: **5 tentativas totais**, exponencial **5s**, jitter **0,5**; permanente UnrecoverableError, não Job.discard. Publicação finita por ciclo, produtor finito, outbox reconciliável até terminal sem hot loop. Worker maxRetriesPerRequest:null; lock não é timeout FFmpeg. Retenção completos24h/1000 e falhos7d/10000 lazy/count não garante outbox. BullMQv6 sem Queue.client/getBackend; waitUntilReady Promise<void>, await Worker.resume, Job Schedulers no lugar de repeat legado. BullMQ5 não foi selecionado; ioredis6.1.0 é pin anterior rejeitado, não fallback automático.

**Decision:** A — BullMQ + Redis; versões e política aprovadas em 2026-11-29, verificação documental disponível, runtime não verificado.

**Libraries:** @nestjs/bullmq, bullmq, ioredis, Redis

**Revisions:**
- 2026-11-29 — AMB-3/OQ-1/OQ-3: versões, retries e retenção aprovados; Redis 7.4.12 autorizado sob RSALv2/SSPLv1. Rationale: respostas explícitas do usuário; compatibilidade documental não certifica execução.
- 2026-11-29 — Peer herdado TypeORM0.3.28 detectado no SI-03.1: usuário aprovou somente ioredis5.11.1 no lugar de6.1.0, mantendo BullMQ6.7.10/TypeORM0.3.28. Rationale: ERESOLVE real, registry peerOptional^5.0.4 e dry-run exitoso; sem force/legacy-peer-deps/upgrade ORM. Instalação e regressão pendentes.

---

## TD-02: SDK e protocolo multipart direto — contrato de controle

**Scope:** Cross-layer

**Capability:** Transversal — covers: Serviço de armazenamento de arquivos (vídeos e thumbnails); Upload de vídeos com suporte a arquivos de até 10GB sem impacto na performance

**Context:** Backend cria/controla sessões; cliente futuro envia partes diretamente ao MinIO. BFF/Next não transporta o vídeo nem expõe a origem Nest; URLs de storage são capacidades intencionais, não mudança do BFF herdado.

**Options:**

### Option A: AWS SDK v3 modular

Comandos públicos create/list/complete/abort/HEAD e presigner; cliente faz PUT por parte. **Pros:** APIs tipadas/parsing S3 e adapter estreito. **Cons:** defaults de checksum AWS exigem configuração/comprovação MinIO.

### Option B: MinIO SDK com adapter explícito

Iniciação/conclusão/aborto públicos, `presignedUrl()` com upload ID/part number e subclass para `listParts()` protegido em 8.0.7. **Pros:** cliente nativo/paginação. **Cons:** API protegida e ausência de headers assinados arbitrários; `presignedPutObject()` não recebe query multipart.

### Option C: Adapter híbrido AWS + MinIO SDK

AWS controla multipart/assinaturas; MinIO cobre extensão nativa necessária. **Pros:** evita API protegida mantendo extensão. **Cons:** duas dependências/configurações sem necessidade demonstrada.

**Recommendation:** Option A — selecionar ambos os módulos AWS SDK **3.1180.0**; não selecionar SDK MinIO ou adapter híbrido. API só recebe metadados/manifesto; sem Multer, proxy de bytes ou upload automático no processo API. Cliente fatia/envia partes e reporta ETags opacos. Operações internas usam serviço `minio`; assinatura usa origem acessível ao cliente, região explícita e path-style, sem reescrever hostname/porta/path/query após assinatura. `Content-MD5` por parte é obrigatório: `UploadPartCommand` recebe `ContentMD5` e `getSignedUrl` recebe `signableHeaders: new Set(['content-md5'])`; não existe opção `signedContentMD5`. Cliente deve enviar o header assinado; erro/ausência/corrupção impede parte válida. CORS restringe origem/métodos/headers necessários (`Content-MD5`, `Content-Type`, `Range`) e expõe `ETag`, `Content-Range`, `Accept-Ranges` e headers de tamanho/disposição necessários ao consumidor. Configuração global MinIO e efeito real devem ser provados; não presumir `PutBucketCors` eficaz. ListParts paginado, complete e HEAD obedecem TD-03/05; resolver GET/HEAD obedece TD-10. Interop checksum/CORS/assinatura/cleanup permanece gate OQ-4; em incompatibilidade parar e consultar usuário, sem fallback automático.

**Decision:** A — AWS SDK v3 modular com PUT direto; versões e contrato aprovados em 2026-11-29, documentalmente verificados, interop runtime não verificado.

**Libraries:** @aws-sdk/client-s3, @aws-sdk/s3-request-presigner

**Revisions:**
- 2026-11-29 — AMB-1/9/OQ-1/4: SDK 3.1180.0 e ContentMD5/signableHeaders obrigatórios, CORS e controle sem bytes. Rationale: defaults e política explícita aprovados; conformidade MinIO continua gate.

---

## TD-03: Geometria, renovação e integridade do upload

**Scope:** Cross-layer

**Capability:** Upload de vídeos com suporte a arquivos de até 10GB sem impacto na performance

**Context:** Cliente e backend precisam concordar sobre tamanho, partes, expiração e retomada; uma URL assinada não valida sozinha o tamanho total nem autentica o conteúdo.

**Options:**

### Option A: Lotes limitados renováveis

Até 12 URLs/lote e 3 PUTs simultâneos; renovar partes necessárias. **Pros:** amortiza controle sem emitir todas as capacidades. **Cons:** links lentos exigem renovação e scheduler com estado.

### Option B: Assinatura just-in-time

Emitir 3–6 URLs conforme espaço do cliente, preservando upload ID/geometria. **Pros:** menos capacidades ociosas/expiração. **Cons:** mais chamadas e dependência da latência/disponibilidade do controle.

### Option C: Todas as URLs antecipadas

Emitir todas as partes esperadas no início, ainda com renovação. **Pros:** menos chamadas iniciais/scheduler simples. **Cons:** exposição, resposta longa e expiração da cauda; retomada continua necessária.

**Recommendation:** Option A — limite **10.000.000.000 bytes (10e9, não 10 GiB)**, parte **64 MiB = 67.108.864 bytes**, lote **12**, até **3 PUTs simultâneos**, TTL PUT **900 s**. No limite há **150 partes**: 149 completas e última **779.264 bytes**. Sessão dura **24 h absolutas desde a criação**, janela de resume igual, sem extensão ao renovar URLs; renewal revalida dono, geração, estado `uploading` e prazo, assina somente partes da geometria original e mantém upload ID/número. Não emitir novas URLs após prazo, complete ou abort; PUT já iniciado pode continuar e cleanup precisa reconciliar writes em voo. Validar tamanho declarado no início e, antes de completar, todas as páginas de ListParts com números únicos **1…N**, tamanhos exatos (última pelo restante), ETags e manifesto ordenado congelado; HEAD final confere chave/identidade/tamanho exato. Não substituir manifesto pelo storage nem aceitar partes extras. `Content-MD5` assinado é obrigatório (TD-02); SHA-256 streaming do original no worker é obrigatório e registrado na evidência. MD5 detecta corrupção, não autenticidade adversarial; ETag é opaco e `WHEN_REQUIRED` não é política de integridade. Retry do mesmo número não é concorrente. **Excesso temporário de bytes é possível e explicitamente aceito com rejeição/cleanup**: declaração ou ContentLength não assinado não impõe quota de tráfego. Admission global segue TD-12; não declarar limite pós-upload como teto de bytes em trânsito.

**Decision:** A — Lotes renováveis e geometria/checksum/janelas aprovados em 2026-11-29; provas de storage/assinatura não executadas.

**Libraries:** @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, Node.js

**Revisions:**
- 2026-11-29 — AMB-1/2/OQ-4: 10e9/64MiB/lote12/concorrência3, PUT900s e sessão24h absoluta; manifesto/ListParts/HEAD e hashes obrigatórios. Rationale: respostas explícitas; oversize temporário aceito com cleanup, não quota de tráfego.

---

## TD-04: Distribuição MinIO, suporte e imagem reproduzível

**Scope:** Repo-wide

**Capability:** Serviço de armazenamento de arquivos (vídeos e thumbnails)

**Context:** R2/R3 relatam Community source-only/arquivado; segurança, manutenção, licença e imagem executável são escolhas reais. O requisito MinIO permanece; não comparar outro storage.

**Options:**

### Option A: Community compilado da fonte identificada

Build da release/commit pesquisados e publicação controlada com digest/proveniência. **Pros:** Community auditável por arquitetura. **Cons:** equipe assume patches/toolchain/AGPL/fonte arquivada; imagem/build não comprovados.

### Option B: Distribuição MinIO suportada pelo fornecedor

Avaliar AIStor/vendor, contrato/licença e compatibilidade S3 local. **Pros:** suporte/manutenção contratáveis. **Cons:** custos/termos/elegibilidade não verificados; nenhuma equivalência automática.

**Recommendation:** Option A — MinIO Community local AGPL source-only **RELEASE.2025-10-15T17-29-55Z**, commit **9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a**, release publicada2025-10-16/repositório arquivado/sem assets. Receita própria ARM64 aprovada em2026-11-29: archive oficial SHA-256 **45521908307306e925c98d629e1c17d78c8b72b6ee242b1bfb1409f7d8ee5841**, go.mod **673f06144e90bc045f0a20050d2874c52e551be5bfbd70dff6e76b66da0db702**, go.sum **86e062349c7abdce0465561bb409d410a95b00b0969ba05d5fb5f2e3550a5cd4**. Selecionar archive oficial Go1.24.8 Linux ARM64 SHA **38ac33b4cfa41e8a32132de7a87c6db49277ab5c0de1412512484db1ed77637e** sobre Debian bookworm-slim índice **sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e**, não o índice Go OCI histórico como receita ativa. `GOTOOLCHAIN=local`, `GOOS=linux`, `GOARCH=arm64`, `CGO_ENABLED=0`, `GOWORK=off`, `GOROOT=/usr/local/go`, `GOPATH=/build/gopath`; proxy.golang.org/sum.golang.org ativos, sem exclusões privadas. Download de módulos + mod verify, manifestos byte-idênticos e build direto `-mod=readonly -trimpath -buildvcs=false -tags kqueue`; sem tidy/tool-install/Makefile inteiro/helper Git em archive sem .git. Ldflags explícitos `-s -w`, símbolos confirmados Version2025-10-15T17:29:55Z/CopyrightYear2025/ReleaseTag completo/CommitID completo/ShortCommitID9e49d5e7a648/GOPATH/GOROOT fixos. Fonte oficial HTTPS+commit+SHA é integridade pinada, **não autoria PGP**; sumdb autentica registros de módulos, mod verify sozinho não autores. Fonte/notices/AGPL/COMPLIANCE e manifesto de build próprio acompanham imagem; receita detalhada/pacotes/ambiente determinístico em TD-07 e no cache aprovado. Equipe assume revisão de patches/manutenção; paridade Go histórica não certifica suporte atual. Build/bootstrap ARM64, dois builds limpos, hashes/digests finais e interop TD-02/03/10/12 obrigatórios nos SIs, **não realizados**. Falha de origem/sumdb/build exige parar/consultar usuário, sem imagem antiga ou toolchain nova automática; uso externo/suporte mantido reabre B. Sem publicação ou parecer jurídico.

**Decision:** A — Receita/pins próprios selecionados e aprovados em 2026-11-29; OQ-2 resolvida documentalmente, verificações de origem/build/proveniência executada/runtime obrigatórias nos SIs, não realizadas.

**Libraries:** MinIO Community, Go, Debian, Docker

**Revisions:**
- 2026-11-29 — OQ-1/2/3: fonte/release e cadeia candidata identificadas; uso local AGPL autorizado com fonte/notices e sem publicação. Rationale: autorização explícita não é parecer jurídico nem prova de build seguro/mantido.
- 2026-11-29 — Separação de estágio: release/commit source-only mantidos; receita/pins completos no planejamento, build/bootstrap/digest final nos SIs. Rationale: aprovação do usuário de desenvolvimento pequeno e evidência runtime posterior, sem fabricar imagem MinIO.
- 2026-11-29 — OQ-2: receita MinIO/Go oficial+SHA e base Debian selecionadas, sem autoria PGP alegada; build e proveniência executada gated nos SIs. Rationale: aprovação explícita da receita pesquisada, não build realizado.

---

## TD-05: Sessão durável, outbox e recuperação DB–storage–broker

**Scope:** Backend

**Capability:** Transversal — covers: Pré-cadastro automático do vídeo como rascunho ao iniciar o upload; Processamento automático do vídeo após upload (extração de duração e metadados); Serviço de processamento em segundo plano (filas)

**Context:** Criar storage, completar multipart e publicar job não integram a transação PostgreSQL. Crash/timeout pode ocorrer em qualquer fronteira; resultado antigo não pode vencer uma geração atual.

**Options:**

### Option A: Sessão + transactional outbox + reconciler

Intenção persistida, relay/reconciler, chaves imutáveis por geração/tentativa e CAS/fence. **Pros:** sobrevive à perda do broker; repetição não substitui resultado atual. **Cons:** coordenação de leases/histórico/retention/órfãos.

### Option B: Sessão + scanner durável de processamento pendente

DB registra trabalho; scanner reenvia sem progresso, com claim/resultado protegidos por geração/fence. **Pros:** menos estruturas e cobre commit sem enqueue. **Cons:** scans/latência/reenvio acoplados ao estado do vídeo.

### Option C: Fila de jobs no PostgreSQL

Claim transacional, leases/backoff e storage/reconciler, sem dual-write de broker. **Pros:** estado/agendamento no DB. **Cons:** implementar fila/disputar recursos DB; confirmar aceite como serviço de filas.

**Recommendation:** Option A — persistir draft/sessão/chave antes de create e recuperar iniciação órfã; estados da sessão `initiating/uploading/completing/completed/aborting/aborted/expired`, vídeo `draft/processing/ready/failed`. Sessão expira em 24 h absolutas; sweeper não invalida antes a janela de resume, nem apaga geração/lease ativa. Congelar manifesto ordenado validado por ListParts; repeated complete com **mesmo manifesto congelado retorna estado atual**, diferente **409**; complete versus abort incompatível **409**, repeated abort **idempotente**. Owner com prazo/geração/estado incompatível recebe 409, não dono/inexistente 404, auth ausente 401. Complete HTTP200 pode conter erro; ACK ambíguo/timeout/NoSuchUpload requer HEAD da identidade/tamanho, sem inferência de sucesso. Commit completed + processing + outbox na mesma transação; `SKIP LOCKED` em claims curtos, I/O fora da transação. **Lease60s, heartbeat15s, reconcile30s**; geração é trabalho lógico, fence monotônico/token é tentativa. Aquisição/renovação por CAS condicionada à geração e lease; expiração/reclaim invalida fence anterior e impede commit tardio. Renovar durante drain. Reconciler cobre creating órfão, completing, ACK ambíguo, broker perdido e processing parado/lease expirada. Outbox reintenta em ciclos finitos até terminal (TD-01), retém intenção/histórico até **terminal +7 dias**, não até `dispatchedAt`. Outputs imutáveis por tentativa validados antes de CAS ready e ACK; cleanup de perdedores só **sem lease ativa e após24h**, nunca resultado vencedor referenciado. Payload versionado contém IDs/geração/ref imutável, sem bytes/segredos/URLs. Dedup jobId não substitui CAS; não há exactly-once distribuído. Recuperação real continua gate.

**Decision:** A — Sessão/outbox/fencing, idempotência e janelas aprovados em 2026-11-29; recuperação runtime não verificada.

**Libraries:** TypeORM, PostgreSQL, bullmq, @aws-sdk/client-s3

**Revisions:**
- 2026-11-29 — AMB-2/3/10: lease60/heartbeat15/reconcile30, outbox terminal+7d e perdedores sem lease+24h; replay/abort e 401/404/409 fixados. Rationale: defaults explícitos tornam recuperação testável sem alegar exactly-once.

---

## TD-06: Worker separado, concorrência e shutdown recuperável

**Scope:** Backend

**Capability:** Serviço de processamento em segundo plano (filas)

**Context:** API não pode consumir jobs/rodar codecs; processamento longo precisa sobreviver a encerramento sem promover output parcial. R3 sugeriu grace 30 s, incompatível com drain 60 s de R1.

**Options:**

### Option A: Nest application context próprio, drain limitado

Root só processamento/storage/persistência/fila; parar intake, drenar/interromper recuperavelmente. **Pros:** DI/lifecycle sem HTTP e deploy previsível. **Cons:** separar módulos e tratar cancelamento/leases.

### Option B: Worker Node/TypeScript leve, drain limitado

Wiring/lifecycle manual, com mesma identidade/fencing/subprocessos. **Pros:** bootstrap menor/dependências explícitas. **Cons:** duplica composição/config/lifecycle de Nest.

### Option C: Nest separado, drain até conclusão

Parar intake e aguardar jobs antes de fechar conexões. **Pros:** evita reprocessamento normal. **Cons:** deploy pode esperar toda codificação; `worker.close()` não impõe prazo.

**Recommendation:** Option A — Nest **11.1.16** herdado com `createApplicationContext` próprio, sem HTTP/Auth/Swagger e sem consumers/FFmpeg/bootstrap worker na API. **Um worker/container, concurrency1, 2CPU, 2GiB, 128PIDs, decoder/encoder threads2 e filter1**; não escalar réplicas sem admission global. **Drain60s/grace90s**, parar claims, manter heartbeat/lease, concluir commit/ACK ou cancelar filho **SIGTERM→SIGKILL após5s**, aguardar close e só então limpar/fechar conexões. `worker.close()` espera jobs sem prazo próprio: aplicar orçamento finito externo, não esperar indefinidamente além da grace. SIGKILL é recuperado por lease/fence/outbox, não hooks; cancelamento não produz sucesso falso. Dispatcher não bloqueia atrás de FFmpeg. Payloads são validados explicitamente no serviço: guards/pipes HTTP não rodam no application context. APIs v6 seguem TD-01. Limites aprovados, aplicação real dos caps/suficiência exigem evidência; política VM/estimativa selecionada na revisão TD-12, não medida.

**Decision:** A — Nest context separado, concorrência e shutdown aprovados em 2026-11-29; bootstrap/caps runtime não verificados.

**Libraries:** @nestjs/core, @nestjs/bullmq, bullmq, Docker

**Revisions:**
- 2026-11-29 — AMB-3/7/OQ-1: concurrency1, 2CPU/2GiB/128PID/threads2/filter1 e drain60/grace90/cancel5 aprovados. Rationale: defaults explícitos; SIGKILL recuperável e orçamento global ainda a provar.

---

## TD-07: FFmpeg/ffprobe — invocação, versão e metadados confiáveis

**Scope:** Backend

**Capability:** Processamento automático do vídeo após upload (extração de duração e metadados)

**Context:** Binários processam entrada não confiável. Versão/encoders e parsing limitam o contrato de mídia; R3 não instalou FFmpeg e Context7 não serviu docs versionadas em 9.1.

**Options:**

### Option A: Spawn nativo + build upstream verificado

Executável/argumentos fixos sem shell e build verificável de FFmpeg/ffprobe. **Pros:** streams/cancelamento explícitos e encoders/versão auditáveis. **Cons:** build/assinatura/licenças/timeout/limites próprios.

### Option B: Wrapper mantido + mesmo binário verificado

Execa facilita promises/erros/cancelamento com limites/argumentos seguros. **Pros:** menos lifecycle do filho. **Cons:** avaliar dependência ESM/Jest/buffering.

### Option C: Spawn + pacote da distribuição documentado

Pacote FFmpeg da base com versão/patches/capacidades registrados. **Pros:** integração/updates pelo distribuidor. **Cons:** versão possivelmente antiga/encoder ausente; não equivale automaticamente a upstream recente.

**Recommendation:** Option A — FFmpeg/ffprobe **9.1 Gauss (2026-11-20)**, spawn nativo Node **25.6.0** herdado; sem Execa/fluent-ffmpeg/ffmpeg-static. Receita abaixo e x264 TD-08 selecionados, OQ-2 documentalmente resolvida; **PGP pelo fingerprint FCF986EA15E6E293A5644F10B4322F04D67658D8 e apt autenticada obrigatórios no SI antes de aceitar**, não executados. Hash streaming não autentica assinatura; 9.0.3 é alternativa histórica, sem downgrade. Executável/path/args servidor fixos, shell:false/protocolos locais, sem URL/filtro arbitrário; no-shell não elimina exploits. JSON unknown validado, metadados finitos/racionais, vídeo real não attached_pic/áudio opcional, duração finita>0 sem zero substituto. Probe30s+uma tentativa60s/stdout1MiB/tail stderr64KiB/pipes drenados, orientação/dimensões sem dupla rotação; corrupção/truncamento failed. Decode de todo output inclusive remux/metadados/JPEG antes de ready; exit0 isolado não basta. TERM→KILL5s/close antes de cleanup, watchdog/deadline TD-12 não quota de entrada. Build/binários/encoders/filtros ARM64/proveniência/GPL são aceite SI/entrega, não provas desta revisão.

**Decision:** A — Spawn nativo, versão e caps de probe aprovados em 2026-11-29; disponibilidade documental verificada, build/binários/PGP runtime pendentes.

**Libraries:** Node.js, FFmpeg

**Revisions:**
- 2026-11-29 — AMB-4/5/7/OQ-1/2: FFmpeg9.1 escolhido, probe30+60/stdout1MiB/stderr64KiB e validação finita; decode completo antes de ready. Rationale: defaults explícitos não equivalem a binário/PGP autenticado.
- 2026-11-29 — OQ-2: FFmpeg9.1/PGP e cadeia Debian apt autenticada selecionados; pin/flags x264 do TD-08, sem build ou autenticação executados. Rationale: aprovação explícita da receita pesquisada; execução fail-closed obrigatória no SI.

### Receita selecionada FFmpeg/worker — aprovada, não construída

Esta revisão encerra a lacuna documental OQ-2; referências anteriores a pin/receita faltantes descrevem a passagem pré-aprovação. Fonte FFmpeg9.1 tar.xz SHA **1a4d394ae63d190a526cd052eb4415c156b5c5e2df37efab41a7de0b8fde2433**, asc correspondente e [chave oficial](https://ffmpeg.org/download.html#release-verification), fingerprint primário **FCF986EA15E6E293A5644F10B4322F04D67658D8**. No SI, keyring isolado, conferir fingerprint primário completo antes de importar; verificar hash e assinatura com exit0/VALIDSIG vinculado ao primário, rejeitar bad/expired/revoked/erro. GOODSIG/UID/short ID não bastam; chave Git DD1EC9E8DE085C629B3E1846B18E8928B3948D64 não serve para o tar. Âncora inicial é site oficial TLS, sem web-of-trust/PQ alegada. **PGP não executado, obrigatório antes de aceitar o build.**

Builder/runtime Debian bookworm-slim índice **sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e**, ARM64 nativa Linux Docker, sem Go/macOS host/QEMU. Fonte apt única snapshot **20261129T000000Z**, bookworm/main, Release12.15; Packages.gz ARM64 SHA **aee1ed47a695b38ecc6283e3952e8c3e18682cf7b2558ec62460a95c6d0b193b**,11.940.185 bytes. Raízes fixas: gcc-12=12.2.0-14+deb12u1, binutils=2.40-2, libc6-dev=2.36-9+deb12u14, make=4.3-4.1, pkgconf=1.8.1-1, xz-utils=5.4.1-1+deb12u1, curl=7.88.1-10+deb12u15, ca-certificates=20230311+deb12u1, gnupg=2.2.40-1.1+deb12u2, debian-archive-keyring=2023.3+deb12u2. URLs e hashes .deb pesquisados preservados no [cache aprovado](../phases/phase-03-videos/library-refs.md). No SI, keyring da base pinada autentica InRelease→Packages→.deb, instalação sem recommends; registrar/reproduzir fechamento transitivo e mudanças na base/runtime ELF. Closure instalada ainda não resolvida/testada: não é assinatura individual de .deb. Sem rolling/upgrade irrestrito/trusted=yes/AllowUnauthenticated/repo extra; exceção Valid-Until só da fonte congelada mantendo assinatura/hash, nunca desligar autenticação global. **Autenticação apt obrigatória antes de aceitar, não executada.**

Prefixo `/opt/media`, `CC=gcc-12`, `AS=gcc-12`, binutils nativos, build paralelo2. FFmpeg configure: `--prefix=/opt/media --cc=gcc-12 --pkg-config=pkgconf --pkg-config-flags=--static --enable-gpl --enable-libx264 --disable-autodetect --enable-static --disable-shared --disable-doc --disable-ffplay --disable-network --disable-indevs --disable-outdevs --disable-x86asm`; `PKG_CONFIG_LIBDIR=/opt/media/lib/pkgconfig`. Manter decoders/muxers/filtros internos da matriz, AAC/mjpeg/swscale/swresample; sem libx265/libvpx/libopus/zimg implícitos, zscale/yadif não selecionados. Estático significa bibliotecas FFmpeg/x264, não ELF/glibc totalmente estático. Fonte/pin/flags x264 TD-08; GPL local com fontes/notices, sem enable-nonfree/publicação.

Paths fixos `/build`, `LC_ALL=C`, `TZ=UTC`, `SOURCE_DATE_EPOCH=1795132800` (epoch determinístico escolhido, não timestamp de commit inferido), `CFLAGS=-O2 -ffile-prefix-map=/build=. -fdebug-prefix-map=/build=.`; sem march=native/autodetecção externa. Registrar flags finais/versões compiler/assembler/linker, configure/buildconf, loader/closure, fontes/licenças/notices/SBOM e hashes. Dois builds limpos/digests finais, ARM64, libx264/aac/mjpeg, decoders/filtros scale/transpose/setsar/format, faststart/probe/decode/JPEG/bootstrap/interop são provas dos SIs. Nenhuma dessas provas foi executada; incompatibilidade bloqueia aceite e exige revisão com usuário, não fallback.

---

## TD-08: Representação de playback híbrida e contrato de formatos

**Scope:** Backend

**Capability:** Reprodução via streaming (sem necessidade de download completo)

**Context:** Range não corrige codec incompatível; faststart exige output seekable finalizado. Aceitar apenas originais ou converter sempre muda custo, qualidade e abrangência.

**Options:**

### Option A: Normalizar sempre

Transcodificar MP4/H.264/AAC com orientação normalizada/faststart. **Pros:** playback uniforme. **Cons:** custo/lossy desnecessários em mídia compatível.

### Option B: Híbrido remux/normalização

Remux de H.264/AAC compatível; transcode para normalizar codec/pixels/rotação. **Pros:** preserva qualidade/economiza CPU. **Cons:** predicate e validação dos dois caminhos devem concordar.

### Option C: Originais compatíveis/remux somente

Input limitado a contrato aprovado reproduzível sem encode. **Pros:** menor custo. **Cons:** rejeita outras mídias válidas; restrição não é requisito original.

**Recommendation:** Option B — entrada **MP4/MOV/Matroska/WebM**, vídeo **H.264/HEVC/VP8/VP9**, áudio opcional **AAC/PCM/Opus/Vorbis**, sem promessa de toda combinação/perfil. V1 rejeita HDR/interlaced por aprovação explícita, multicanal→stereo. Saída única MP4/H.2648bit420/AAC-LC ou sem áudio/faststart, download dessa representação. Remux só com vídeo real H.2648bit420, áudio ausente/AAC-LC compatível, SDR progressivo, orientação/SAR/cores/profile/level/geometria sem transformação e predicate satisfeito; senão libx264 veryfast/CRF23/yuv420p/AAC128k. Predicate/browser matrix provisória na especificação final e verificação, sem quota duração/resolução/FPS/scope-broaden. Preservar orientação/cores SDR/proporção sem dupla rotação, output seekable finalizado/faststart/upload streaming, não pipe MP4 comum. Decode integral nos dois caminhos antes de ready, corrupção/truncamento/falha→failed; metadados finitos/duração>0/JPEG/CAS fence vigente. Pin oficial x264 **b35605ace3ddf7c1a5d67a2eb553f034aef41d55**, archive SHA **cd71a7515b0e9a012e1ac9b1f8415bebcaf6fc97d4db32286642ac4c0fbe24f9** e receita abaixo selecionados, integridade oficial+hash **não autoria PGP**. GPL local fonte/notices, sem enable-nonfree/publicação; OQ-2 documentalmente resolvida, build/encoders/runtime ainda gates não executados.

**Decision:** B — Híbrido remux/encode, matriz e rejeição HDR/interlaced aprovados em 2026-11-29; predicate/browser/build requerem verificação, não certificação.

**Libraries:** FFmpeg, libx264

**Revisions:**
- 2026-11-29 — AMB-4/5/OQ-3: matriz aprovada, HDR/interlaced rejeitados na v1 e downmix stereo; decode integral inclusive remux. Rationale: restrição nova explicitamente aprovada e GPL local com fonte/notices; browser matrix provisória.
- 2026-11-29 — OQ-2: x264 oficial b35605ace3ddf7c1a5d67a2eb553f034aef41d55 e archive SHA selecionados; autoria PGP não estabelecida, encoder/build ainda não provados. Rationale: aprovação explícita de origem oficial+integridade pinada, sem fabricar assinatura.

### Receita x264 selecionada — aprovada, não construída

Upstream oficial [VideoLAN x264](https://code.videolan.org/videolan/x264), commit **b35605ace3ddf7c1a5d67a2eb553f034aef41d55**, archive por commit SHA **cd71a7515b0e9a012e1ac9b1f8415bebcaf6fc97d4db32286642ac4c0fbe24f9**. Fonte API165, archive sem Git gera versão0.165.x; não inventar revision r. No SI baixar com erros HTTP/pipe propagados, conferir SHA antes de extrair, obter objeto Git do commit e comparar HEAD/tree/conteúdo tracked; não depender de stable móvel nem atualizar hash automaticamente. **HTTPS+commit+SHA e tree concordante não autenticam autoria PGP**; assinatura oficial não estabelecida, distinção aceita explicitamente. Política futura de assinatura de toda fonte exige reabrir, não fabricar chave.

Toolchain/cadeia/ambiente do TD-07; configure x264 `--prefix=/opt/media --enable-static --disable-cli --disable-opencl --bit-depth=8 --chroma-format=420`, build paralelo2, headers/lib estática/pkg-config próprios. Restringe encoder de saída, não input; ARM64 nativa usa gcc-12 como assembler, sem NASM/x86/Clang/gas-preprocessor/NEON desabilitado implícitos. CRF23/veryfast/yuv420p/AAC128k preservados, sem VBV/maxrate/quota output. Fonte/notices/GPL e proveniência externa guardam commit/hash. Encoder/capacidades/licença do binário, builds reproduzíveis/digests finais e mídia/browser continuam gates dos SIs; não executados. Referências anteriores a pin faltante são históricas, OQ-2 agora documentalmente resolvida.

---

## TD-09: Thumbnail JPEG determinística ou representativa

**Scope:** Backend

**Capability:** Geração automática de thumbnail a partir de um frame do vídeo

**Context:** Seleção de frame afeta custo, memória e reprodutibilidade; thumbnail válida pertence ao resultado da geração, não a um placeholder.

**Options:**

### Option A: Timestamp determinístico com fallback

Frame em $t=\min(1,D/2)$ segundos, fallback primeiro decodificável se seek falhar. **Pros:** custo limitado/reproduzível inclusive vídeo curto. **Cons:** pode escolher frame preto/título.

### Option B: Seleção representativa em lote

Filtro `thumbnail` após reduzir dimensões, lote candidato 30 frames. **Pros:** pode melhorar representatividade. **Cons:** mais decoding/buffering sem garantia visual.

**Recommendation:** Option A — stream real selecionado com duração válida $D>0$, timestamp **$t=\min(1,D/2)$ segundos**, fallback **primeiro frame decodificável** se seek não entregar frame, incluindo vídeos curtos. Bounding box **640×360**, sem upscale/stretch, orientação correta, pixels quadrados e proporção preservada; mjpeg **q3**, deadline **30s** para a operação incluindo fallback, JPEG **≤2MiB**. Decodificar/validar JPEG e dimensões antes de ready; nenhum frame/JPEG inválido implica falha observável, não placeholder. Caps são da thumbnail, não resolução máxima do input. Geração/fence/cleanup TD-05/12; build 9.1 deve provar encoder mjpeg e filtros necessários, fonte lista não equivale ao binário.

**Decision:** A — Timestamp/fallback/caps aprovados em 2026-11-29; validação JPEG/capacidades runtime pendentes.

**Libraries:** FFmpeg

**Revisions:**
- 2026-11-29 — AMB-6: min(1,D/2), primeiro decodificável, 640x360 sem upscale/stretch, q3/30s/2MiB e JPEG validado. Rationale: defaults explícitos; falha não vira placeholder nem ready.

---

## TD-10: URL estável, redirect assinado e semântica HTTP

**Scope:** Cross-layer

**Capability:** Transversal — covers: URL única por vídeo, sem conflito com outros vídeos; Reprodução via streaming (sem necessidade de download completo); Download do vídeo pelo usuário

**Context:** Identidade de vídeo dura além da URL de storage; backend/futuro player precisam distinguir resolução, Range do destino e renovação de bearer URL, sem colocar bytes na API.

**Options:**

### Option A: UUID estável → redirect temporário privado

Resolver identidade persistida e redirecionar após autorização. **Pros:** API fora dos bytes, Range/backpressure do storage. **Cons:** bearer URL expõe acesso temporário e requer renovação em requests/seeks.

### Option B: Proxy estável com Range

Autorizar/encaminhar bytes/headers com cancelamento/backpressure. **Pros:** esconde storage/centraliza acesso. **Cons:** bandwidth/conexões API e contrato HTTP amplo; revalidar performance.

### Option C: URL pública estável do objeto

Objeto público de chave única sem resolver assinado. **Pros:** caminho simples/direto. **Cons:** exposição/revogação fraca; só viável com política pública explícita, não recomendada.

**Recommendation:** Option A — UUIDv4 servidor persistido com DB UNIQUE/retry de colisão; UUID não autoriza. Resolver autenticado **GET/HEAD →307 + Location + Cache-Control:no-store**, signed URL correspondente **300s**, sem Range fixo assinado. GET com **Range malformed ou múltiplo →400 de domínio da aplicação** no envelope herdado; Range único sintaticamente válido fica no storage nativo: **206** quando satisfatível e **416** fora do tamanho, sem inventar bytes/proxy. Cobrir bounded/open-ended/suffix/clamping, GET sem Range200. **HEAD da aplicação ignora Range**, assina **HEAD próprio**, sem body, não reutiliza signed GET; teste separado de HEAD storage. GET download assina **Content-Disposition:attachment sanitizado no destino**, playback inline/video/mp4 e JPEG image/jpeg; não basta header no redirect. Autorizar dono/estado na emissão (TD-11); URLs bearer não são revogadas instantaneamente por logout/DB e request iniciado pode continuar após expiração. Cliente resolve novamente para novo request/seek expirado. CORS/origem TD-02 e interop real Range/HEAD/headers são gate OQ-4. Streaming progressivo, sem HLS/DASH.

**Decision:** A — UUID privado e contrato 307/no-store/TTL300/Range/HEAD/download aprovados em 2026-11-29; prova HTTP runtime pendente.

**Libraries:** @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, Node.js

**Revisions:**
- 2026-11-29 — AMB-9/10: resolver307/no-store GET/HEAD300s; malformed/multiple Range400, válido206/416 no storage; HEAD ignora Range. Rationale: política explícita aprovada sem prometer revogação bearer imediata.
- 2026-11-29 — OQ-4 documental resolvida por contrato explícito de testes TD-02/03/10; execução MinIO real permanece obrigatória nos SIs. Rationale: separação de planejamento e aceite aprovada pelo usuário, sem alegar interop verificada.

### OQ-4 — contrato documental de interoperabilidade (execução posterior obrigatória)

Aplicar AWS SDK 3.1180.0 ao MinIO source-build do TD-04, em bucket/prefixo e banco/fila descartáveis, com fixtures pequenas, rede interna pelo serviço `minio` e origem pública assinada sem reescrita. SIs de storage/upload/leitura devem conter os seguintes testes; mocks não substituem o destino real:

| Contrato | Evidência de aceite posterior |
| --- | --- |
| `ContentMD5` + `signableHeaders` | Inspecionar assinatura do header; PUT com MD5 correto é aceito, header ausente/incorreto ou bytes corrompidos são rejeitados sem parte válida. Não aceitar fallback sem integridade. |
| Multipart e manifesto | Create/PUT/ListParts paginado; números/tamanhos/ETags exatos, manifesto congelado, complete e HEAD final da identidade/tamanho; rejeitar partes extras/ausentes e manifesto divergente. |
| CORS e origem | Preflight real com origem permitida, headers/métodos necessários, ETag/Range expostos e origem não permitida sem autorização CORS; provar configuração efetiva, não presumir PutBucketCors. |
| HTTP/assinaturas | Resolver 307/no-store; GET destino 200/206/416 com bytes e Content-Range corretos, bounded/open-ended/suffix/clamping; malformed/multiple 400 na aplicação; HEAD próprio sem body e Range ignorado na aplicação. |
| Download e prazo | Attachment sanitizado/content types no destino; GET e HEAD assinados distintos; expiração/renew para novo request/seek sem prometer interromper request já iniciado. |
| Abort/cleanup/recovery | Abort repetido, PUT em voo, expiração absoluta 24h, ACK ambíguo/NoSuchUpload via HEAD e cleanup reconciliado; preservar leases/geração ativa/resultado vencedor. |

Cada teste deve registrar versões/digest construído, comandos, inputs, status/headers/bytes/assertions e cleanup, sem segredos/URLs bearer nos logs. **OQ-4 resolvida somente como especificação planável:** políticas, resultados esperados e desfecho de incompatibilidade estão definidos; nenhuma assinatura, CORS, Range ou interoperabilidade foi executada/verificada nesta atualização. Evidências pertencem aos SIs e impedem seu aceite se ausentes ou falhas.

---

## TD-11: Readiness técnica e autorização privada versus anônima

**Scope:** Backend

**Capability:** Transversal — covers: Pré-cadastro automático do vídeo como rascunho ao iniciar o upload; Reprodução via streaming (sem necessidade de download completo); Download do vídeo pelo usuário

**Context:** `ready` significa processamento válido, não `published`. Acesso anônimo geral pertence à Fase 05 e publicação à Fase 04; antecipar compartilhamento de ready não publicado tem impacto de privacidade.

**Options:**

### Option A: Leitura owner-only na Fase 03

Controle e playback/JPEG/download ready só ao proprietário autenticado. **Pros:** protege rascunhos sem publicação artificial. **Cons:** link anônimo adiado.

### Option B: Acesso anônimo explícito por link a ready

Resolvers ready liberados apenas nas operações aprovadas. **Pros:** compartilhamento técnico agora. **Cons:** conteúdo não publicado exposto; UUID não protege; aprovação explícita de privacidade/download.

### Option C: Share capability revogável emitida pelo proprietário

Token separado do UUID com expiração/revogação. **Pros:** privado por default/compartilhamento controlado. **Cons:** lifecycle/API adicional com escopo a aprovar.

**Recommendation:** Option A — owner-only em create/sign/list/renew/complete/abort/status e emissão playback/JPEG/download, revalidado no serviço com guards/JWT herdados. **Auth ausente/inválida401; não dono ou inexistente404 sem vazar existência; dono com estado/prazo/geração incompatível409** no envelope `{ statusCode, error, message }` com códigos de domínio. Draft nasce ao iniciar; status owner pode informar todos os estados, mas bytes só em **ready** após decode completo/metadados/JPEG/CAS; draft/processing/failed retornam409 ao owner no resolver. Create usa canal do dono; sign/list/renew somente sessão uploading dentro24h; complete/abort e replay seguem TD-05, abort repetido é idempotente. Cliente não fornece owner/bucket/key/upload ID arbitrários. Original nunca é download exposto; playback/JPEG e download da representação ready exigem dono na emissão. Links já emitidos são bearer reutilizável até expirar; logout/revogação DB não os revoga instantaneamente. Ready não é published; não liberar guard global nem adicionar acesso anônimo/share nesta fase. Ausência de auth precede inspeção de existência/estado; critérios HTTP e ownership runtime devem ser testados, não foram executados aqui.

**Decision:** A — Owner-only, matriz 401/404/409 e download playback aprovados em 2026-11-29; acesso anônimo fora do escopo, testes runtime pendentes.

**Libraries:** @nestjs/jwt, @aws-sdk/client-s3, @aws-sdk/s3-request-presigner

**Revisions:**
- 2026-11-29 — AMB-5/10: owner-only e 401/404/409 por auth/existência/estado, replay conforme manifesto e bytes somente ready. Rationale: respostas explícitas preservam privacidade e envelope herdado.

---

## TD-12: Recursos, cleanup e benchmark objetivo de 10GB

**Scope:** Backend

**Capability:** Upload de vídeos com suporte a arquivos de até 10GB sem impacto na performance

**Context:** Isolar CPU não isola disco/rede compartilhados. Input 10GB não limita output; faststart e temporários consomem orçamento adicional. Limiares mensuráveis são propostas, não requisitos numéricos do enunciado.

**Options:**

### Option A: Scratch local seekable, um job por worker

Input streaming em disco, output seekable/upload streaming e reserva/reconcile. **Pros:** probe/faststart/cleanup previsíveis. **Cons:** disco/contensão e política de estimativa do output.

### Option B: Input remoto seekable, output local

Input via storage/seeks e arquivo final local. **Pros:** menos scratch de input. **Cons:** network/expiry/SSRF e previsibilidade; parser não recebe credenciais/URLs arbitrárias.

### Option C: Execução isolada por job

Sandbox sem rede/credenciais, arquivos entregues pelo coordenador. **Pros:** isolamento forte do parser. **Cons:** orchestration/lifecycle/handoff adicionais para desafio local.

**Recommendation:** Option A — scratch seekable/um job/caps TD-06, non-root/read-only/capabilities reduzidas/filho sem segredos, não sandbox de rede ou certificação. Política detalhada abaixo aprovada: estimador de mídia/re-reserva dinâmica **I+O+T+H por dispositivo**, sem O≤I/teto CRF/quota nova, copies/faststart/multipart/headroom e serviços sem dupla contagem. API512MiB/Redis256MiB(maxmemory96MiB,noeviction+AOF)/MinIO1GiB/worker2CPU2GiB; demais CPUs/margens/intervalos/estágios são valores escolhidos da proposta, não requisitos originais nem caps aplicados. Medir mounts/UID/capacidade/serviços e reservar crescimento não materializado atomicamente; pressão para novas admissions, failed recuperável/close/cleanup parcial, **preserva original/intenção/vencedor, nunca falso ready**. Watchdog120s/deadline max(600s,20D) orçamento de processamento não quota input; TERM→KILL5s/pós-close, reconcile30s/outbox terminal+7d/perdedores sem lease+24h. Expiry24h respeita resume/writes em voo/geração ativa. Fixtures pequenas somente após Gate C; override local futuro sob /Users para data/scratch/fixtures, sem Docker Desktop global, infraestrutura real no SI. Benchmark obrigatório3x/mesma VM-caps-rotas-mounts/10req/s/max20inflight/p95≤baseline+100ms E≤300ms/p99≤1s/zero5xx inesperado-timeouts/RSS API≤baseline+100MiB nas janelas integrais upload/processamento. Mídia válida real10e9 até ready e workload remux/encode representativo; MP4 free só fronteira. Registrar hash/tamanho/tempos/CPU/RSS/event-loop/disco/throughput/retries/caps/Range/JPEG/download/cleanup; falha bloqueia entrega. AMB-7 documentalmente resolvida, capacidade/admission/caps/benchmark ainda não executados; 40GB/host free não provam suficiência e fixtures pequenas não dispensam10GB.

**Decision:** A — Estimador/reserva dinâmica/envelopes da proposta pesquisada aprovados em 2026-11-29; AMB-7 documentalmente resolvida. Fixtures pequenas após Gate C e bind mounts locais futuros, sem mudança global; capacidade/admission/caps e benchmark10GB obrigatórios nos SIs/entrega, não executados.

**Libraries:** Node.js, FFmpeg, @aws-sdk/client-s3, Docker

**Revisions:**
- 2026-11-29 — AMB-7/8: reserva I+O+T+H, watchdog120/deadline max(600,20D) e benchmark3x/10req/s/20inflight com limiares aprovados. Rationale: defaults explícitos de aceite, não quotas de input; VM/output ainda não medidos nem plenamente definidos.
- 2026-11-29 — Estágios e bind mounts locais: fixtures pequenas após Gate C, override futuro do projeto para data/scratch/fixtures no host; testes10GB gated por capacidade medida e obrigatórios na entrega. Rationale: recomendação aceita pelo usuário nesta data; não autoriza mudar Docker Desktop global, criar mounts agora ou dispensar benchmark.
- 2026-11-29 — AMB-7: fórmula O/T/H, re-reserva dinâmica e envelopes da proposta pesquisada selecionados, sem quota CRF/output ou input; falha recuperável preserva original. Rationale: aprovação explícita do usuário, não capacidade/caps medidos nem requisito original do desafio.

### Especificação de override local — somente documento, SI posterior

O Compose canônico do projeto continua a base; um override local opt-in será implementado no SI de infraestrutura, não neste ajuste. Caminhos de origem absolutos/configuráveis sob a área `/Users` já compartilhada; **nenhum desses diretórios existe por efeito desta especificação**. Nomes abaixo são contrato proposto para a configuração futura, sem criação de arquivos de ambiente/Compose/diretórios agora:

| Papel | Origem host configurável (futura) | Destino container proposto | Acesso/aceite do SI |
| --- | --- | --- | --- |
| MinIO/data | `PHASE03_MINIO_DATA_HOST_DIR`, diretório exclusivo sob `/Users/<usuario>/…` | `/data` do serviço MinIO | RW pelo UID/GID do serviço; bucket privado; não montar dados pessoais ou reaproveitar/apagar storage persistido. |
| Worker/scratch | `PHASE03_WORKER_SCRATCH_HOST_DIR`, diretório exclusivo sob `/Users/<usuario>/…` | `/scratch` do worker | RW para input/output seekable e temporários por geração/tentativa; cleanup restrito ao namespace de teste e às regras de lease/fence. |
| Test/fixtures | `PHASE03_TEST_FIXTURES_HOST_DIR`, diretório exclusivo sob `/Users/<usuario>/…` | `/fixtures` do gerador/cliente de teste | RW apenas no gerador autorizado; RO nos consumidores. Não montar fixture10GB no overlay nem transportar bytes pela API. |

O SI deverá verificar existência explícita e permissões dos paths, identidade/capacidade do filesystem **vista do host e de cada container**, leitura/escrita/seek e isolamento, além da configuração Compose mesclada. Evitar criação automática de origem ausente; qualquer incompatibilidade do Compose/daemon20.10.23 observado exige parar e ajustar o plano, não alterar file sharing global. Não esconder dados antigos ao trocar mount nem migrar/apagar volumes sem autorização. Bind mounts escrevem no host: não são sandbox, reserva automática, limite de tamanho nem prova de throughput.

Admission deve somar, por dispositivo, fixture + original/storage + multipart coexistente + scratch input + playback local/remoto + temporários de faststart + JPEG + builds/serviços/headroom e reservas ativas, sem contar o mesmo espaço livre várias vezes. Reservas para recursos distintos do host/VM não são intercambiáveis. Medição e verificação de caps são aceites futuros, não pré-requisitos de prova runtime para coerência documental.

### Política de capacidade selecionada — aprovada, não aplicada

Esta revisão substitui as referências pré-aprovação a AMB-7 aberta na Recommendation; a proposta exata pesquisada foi aceita, não derivada do enunciado. $I$ bytes exatos, $D>0$ segundos, $W,H_v,f$ geometria/FPS reais finitos, $b_s$ bitrate vídeo válido ou $8I/D$ se indisponível, $a=128000$ bit/s com áudio/zero sem, $M=64MiB$:

$$
b_0=2\max(b_s,0{,}20WH_vf),\quad O_{encode,0}=\left\lceil1{,}02\frac{D(b_0+a)}8\right\rceil+M,\quad O_{remux,0}=\lceil1{,}02I\rceil+M
$$

0,20/fator2/2%/64MiB são heurísticas escolhidas, não constantes oficiais nem teto matemático CRF. Sem O≤I/VBV/maxrate/quota de output/duração/resolução/FPS ou qualidade reduzida. Metadados inutilizáveis tornam estimativa indeterminada: sondagem prevista/revisar capacidade antes de claim, sem zero inventado ou rejeição permanente nova.

$R=I+O+T+H$ por dispositivo e cópias coexistentes: scratch $I+2O+2MiB$ (contingência faststart $O$, não cópia inevitável); storage $2I+O+2MiB$ (contingência multipart/complete $I$); fixture $I$. Único filesystem inicialmente vazio: **$4I+3O+4MiB$**, antes de serviços/headroom. Redução só por medição de peak/coexistência. $H_{host}=\max(5GiB,10\%F_0)$, $H_{VM}=\max(1GiB,10\%F_0)$, $F_0$ disponibilidade inicial medida, H uma vez por dispositivo. Medir envelopes separados DB/AOF/logs/builds/outros; host/VM não intercambiáveis, considerar dependência sparse/APFS, não comparar device IDs Linux/macOS diretamente.

Admission atômica reserva **crescimento ainda não materializado** + outras reservas ativas não materializadas + H contra disponibilidade atual do UID (`bavail*bsize`). Arquivos existentes já reduzem F: não descontar reserva integral outra vez. Contabilização persistente/lease/fence e reconciliação de alocação, sem duplicar F/H entre mounts do mesmo dispositivo. Por progress e timer1s medir bytes escritos $S$, timestamp válido $0\le t\le D$ e F; $b_{obs}=\max(8\Delta S/\Delta t,8S/t)$ sobre amostras válidas com denominadores positivos; $r_{write}$ bytes/s de relógio real é distinto do bitrate de mídia.

$$
O(t)=\max\left(O_{anterior},O_0,\left\lceil1{,}02\left[S+2b_{obs}(D-t)/8\right]\right\rceil+M\right)
$$

Sem timestamp válido manter projeção/reserva, monitorar stat (prevalece sobre progress N/A), sem divisão por zero nem somar S outra vez. Solicitar extensão antes de restante $<\max(64MiB,2r_{write}\cdot5s)$; envelope cresce pelo maior entre64MiB e25% de O reservado ou projeção maior, incluindo cópias/temporários futuros. Extensão insegura/ENOSPC/EIO/rajada/mux final: **parar novas admissions**, TERM→KILL5s/aguardar close, **failed recuperável capacity/resource-exhausted**, preservar original/intenção/histórico e vencedor, cleanup parcial só pós-close/lease/fence. Reprocessar só com nova admission segura, sem ampliar retries; nunca ready truncado, bitrate menor automático ou pausa infinita mascarando watchdog120/deadline max(600,20D).

Envelopes locais escolhidos da proposta: **API512MiB/0,5CPU; Redis256MiB/0,25CPU/maxmemory96MiB/noeviction+AOF; MinIO1GiB/1CPU; worker2GiB/2CPU/concurrency1/128PIDs/threads2/filter1**. Redis160MiB restantes não garantem overhead/COW/buffers/rewrite/retention: medir INFO memory/persistence/OOM e manter outbox, sem eviction. Subtotal3,75GiB/3,75CPU não inclui DB/Mailpit/kernel/page-cache/gerador/outros; caps são tetos, não reservas nem promessa de throughput. RAM informada/histórica não prova livre/caps efetivos. RSS API benchmark≤baseline+100MiB permanece adicional; falha pede medição/revisão com usuário, não aumento global automático.

Após Gate C: fixtures de desenvolvimento propostas e selecionadas **5–30s/até64MiB**, remux/encode/corrupção/um job, **não quotas API**; alvo VM≥3GiB nunca substitui cálculo, envelope inicial1GiB crescimento não-mídia ajustado por medição. Builds têm preflight próprio e não competem com benchmark. Para futuro remux10e9, $O_0=10.267.108.864$ bytes e mídia **70.801.326.592 bytes +4MiB**, mais H/serviços/reservas; encode pode exigir muito mais. Host free histórico/exemplo não prova viabilidade nem mount operacional. Bind mounts futuros locais e benchmark integral3x mantidos; nenhuma configuração/fixture/medição runtime criada nesta revisão.

**Benchmark aprovado, não executado:** protocolo e limiares vigentes estão na Recommendation. Declarar VM/imagens/caps/mounts e workload de controle, comparar com baseline igual; healthcheck isolado não comprova responsividade. Não usar espaço livre do host como orçamento VM; bind mounts futuros exigem medição do filesystem efetivamente montado. Pesquisa anterior observou daemon Docker20.10.23/Linux aarch64/4CPU/8,23GB RAM, e host80GiB disponíveis; isso não mede capacidade atual nem executa esta fase.

**Evidência de limite aprovada, não gerada:** transferência real de 10.000.000.000 bytes de mídia válida, manifesto/ListParts/HEAD/MD5 por parte/SHA-256 streaming original, decode integral até ready/JPEG e HTTP/download/cleanup. Padding válido em MP4 free é permitido para fronteira, além de carga representativa de complexidade. Não sparse/truncado/aleatório; fixtures sob demanda sem gigante versionado/buffer integral, DB/fila/bucket descartáveis e execução exclusiva. **Nenhuma fixture/transferência/benchmark realizada.**

---

## Decisions Summary

| ID | Scope | Decision | Recommendation | Choice |
| --- | --- | --- | --- | --- |
| TD-01 | Backend | Broker/entrega | A — BullMQ6.7.10/Redis7.4.12, retries finitos/ciclo | A — contrato aprovado; runtime não verificado |
| TD-02 | Cross-layer | SDK/control plane multipart | A — AWS3.1180.0, ContentMD5/signableHeaders | A — contrato e testes definidos; interop runtime pendente |
| TD-03 | Cross-layer | Geometria/renew/checksum | A — 10e9/64MiB/lote12/concorrência3/PUT900/sessão24h | A — contrato aprovado; prova pendente |
| TD-04 | Repo-wide | Distribuição MinIO | A — Community source-build AGPL local | A — receita/pins aprovados; provas de origem/build nos SIs |
| TD-05 | Backend | Outbox/consistência/recovery | A — lease60/heartbeat15/reconcile30/outbox terminal+7d | A — contrato aprovado; recuperação não testada |
| TD-06 | Backend | Worker/shutdown | A — Nest11.1.16, concurrency1/drain60/grace90 | A — caps aprovados; runtime não verificado |
| TD-07 | Backend | Invocação/versão/probe | A — spawn/FFmpeg9.1/probe30+60 | A — receita/PGP/apt selecionados; execução nos SIs |
| TD-08 | Backend | Playback/formats | B — híbrido/decode integral/HDR-interlaced rejeitados | B — matriz aprovada; browsers/build a verificar |
| TD-09 | Backend | Thumbnail | A — min(1,D/2)/fallback/q3/30s/2MiB | A — contrato aprovado; prova JPEG pendente |
| TD-10 | Cross-layer | URL/HTTP/download | A — 307/no-store/GET-HEAD300s/Range400 | A — contrato aprovado; prova HTTP pendente |
| TD-11 | Backend | Readiness/privacidade | A — owner-only/401-404-409/download playback | A — matriz aprovada; testes pendentes |
| TD-12 | Backend | Recursos/cleanup/benchmark | A — I+O+T+H dinâmico/fixtures pequenas/bind mounts locais futuros | A — política/envelopes aprovados; caps/capacidade/benchmark10GB não medidos |

## Ledger de fontes e versões

_Ledger original preservado como histórico de R1–R3. Inclui alternativas não selecionadas e lacunas daquele momento. Evidência fresca já pesquisada nesta sessão, versões selecionadas e níveis de prova estão em [library-refs.md](../phases/phase-03-videos/library-refs.md); não reinterpretar este ledger como instalação, seleção atual ou certificação._

R1 = relatório fila/worker/consistência, recurso `call_9zDf28viIahbLQMiqyc1Ipv7__vscode-1795198612669`; R2 = multipart/MinIO, `call_kOUjNElPQRpLXDjzQQ6wFpLo__vscode-1795198612670`; R3 = processamento/entrega, `call_9LDZgMvY2XerzOWmjHsMKKSO__vscode-1795198612671`. Recursos produzidos pelos subagents nesta sessão, não fornecidos pelo usuário nem arquivos canônicos do repo. As URLs oficiais acima foram consultadas nos relatórios; esta consolidação não alega novos lookups. Os identificadores são auxiliares da sessão; as referências oficiais são as fontes reproduzíveis.

**Instalado versus candidato:** manifests/lock backend lidos nesta escrita confirmam Nest core/common 11.1.16, TypeORM 0.3.28, @nestjs/typeorm 11.0.1 e pg 8.20.0. Node 25.6.0/PostgreSQL 17.11 são observações anteriores do [preflight](../preflight-desafio-fase-03.md), não runtime reconfirmado agora. Frontend manifest declara Next 16.2.6/React 19.2.4; nenhuma implementação cliente é autorizada. Broker/SDK/FFmpeg novos não constam como instalados; engines/peers relatados só indicam compatibilidade declarada. Pins exatos só após confirmação posterior de lock/APIs/runtime.

| Context7 ID efetivamente usado nos relatórios | Solicitado → servido | Limite da evidência |
| --- | --- | --- |
| `/taskforcesh/bullmq` | 5 → v5.81.5; 6.7.10 → current/master | candidato 6.7.10 sem docs exatas |
| `/nestjs/bull` | 12.0.2 → tag @nestjs/bull@12.0.2 | README limitado, não cobertura completa @nestjs/bullmq |
| `/nestjs/docs.nestjs.com` | 11/11.1.16 → current/master | v11 standalone complementado por fonte oficial em R3 |
| `/typeorm/typeorm` | 0.3.28 → 0.3.28 | correspondência exata documental |
| `/websites/postgresql` | 17.11 → 17 | major próximo, não patch exato |
| `/redis/docs`, `/websites/rabbitmq` | corrente → corrente | sem patch instalado/imagem fixada |
| `/aws/aws-sdk-js-v3`, `/minio/minio-js` | candidatos 3.1180.0/8.0.7 → main/master | tags fonte complementadas em R2; não docs exatas Context7 |
| `/websites/aws_amazon_s3` | serviço → latest | modelo API 2006-03-01; não prova MinIO |
| `/websites/aws_amazon_awssimplequeueservice_sqsdeveloperguide` | serviço → latest | não instalação local |
| `/websites/aws_amazon` | outbox → retorno irrelevante | GAP complementado pela página oficial outbox |
| `/nodejs/node` | 25.6.0 → 25.9.0 | mismatch; docs oficiais 25.6.0 complementaram R3 |
| `/websites/ffmpeg_documentation` | 9.1 → corrente/unversionada | release page reportada; binário não instalado |

**Metadados oficiais de registry relatados, não instalados:** [AWS S3 client 3.1180.0](https://registry.npmjs.org/@aws-sdk/client-s3/3.1180.0), [presigner 3.1180.0](https://registry.npmjs.org/@aws-sdk/s3-request-presigner/3.1180.0), [MinIO SDK 8.0.7](https://registry.npmjs.org/minio/8.0.7), [BullMQ 6.7.10](https://registry.npmjs.org/bullmq/6.7.10), [BullMQ 5.81.5](https://registry.npmjs.org/bullmq/5.81.5), [Nest BullMQ 12.0.2](https://registry.npmjs.org/@nestjs/bullmq/12.0.2), [ioredis 6.1.0](https://registry.npmjs.org/ioredis/6.1.0). R1 também relata registry oficial para alternativas Rabbit/SQS e [release RabbitMQ 4.4.1](https://www.rabbitmq.com/release-information); nenhuma imagem/digest foi testada. R3 relata versões Execa via repositório/manifest do mantenedor, não lookup npm novo nesta escrita.

## Questões para revisão e bloqueios abertos

- **AMB-7 aberta (política material):** falta definir fórmula conservadora O/T/H e envelopes API/Redis/storage, não executar agora medições futuras. Bind mounts e admission por dispositivo estão especificados no TD-12; CRF23 não limita saída e não se assume O≤I/host80GiB/scratch40GB. Política de limite por reserva precisa de desfecho de falha explícito, sem nova quota presumida. Capacidade/caps/isolamento/suficiência serão provados nos SIs, antes dos testes pesados.
- **OQ-2 aberta (receita/proveniência material):** MinIO release/commit source-only e índices OCI reais preservados. Ainda falta selecionar **fonte autenticável e versão/commit exato x264**, método de autenticação/identidade de signatário FFmpeg e receita completa do worker (toolchain/dependências fixas, configure/licenças e artefatos). Fonte x264 não escolhida/autenticada não se resolve com promessa de verificar depois. Hash FFmpeg calculado sem PGP autenticado não prova origem. Build ARM64/encoders/filtros/bootstrap e digests finais são evidências posteriores obrigatórias, não bloqueios de planejamento por não execução.
- **OQ-4 documentalmente resolvida (TD-02/03/10):** contrato de testes reais acima define checksum, multipart/manifesto/HEAD/CORS/Range/abort/cleanup e desfecho de falha. **Interop runtime não verificada**, obrigatória nos SIs; incompatibilidade para e retorna ao usuário, sem fallback.
- **Gates de aceite, não issues de escolha reabertas:** provar predicate/matriz provisória de browsers e decode completo, JPEG, ownership/401/404/409, replay, fencing/leases/duplicatas/crash/broker perdido e shutdown; executar transferência real válida10e9 e benchmark representativo nos critérios aprovados. Nenhuma dessas evidências foi produzida nesta escrita.
- **OQ-1 documental resolvida:** versões escolhidas e peers/engines/disponibilidade documentais registrados no cache; bootstrap/compatibilidade real continuam gates, não falsamente executados.
- **OQ-3 autorização local resolvida:** MinIO AGPL, FFmpeg/libx264 GPL e Redis7.4.12 RSALv2/SSPLv1 nos limites aprovados, com fonte/notices; sem publicação/parecer jurídico, security certification ou compromisso fictício de patches futuros.

Gate B: direções e defaults aprovados documentalmente em **2026-11-29**, condições runtime preservadas. Gate C: resolução documental parcial, **validation dirty com 2 issues abertas (AMB-7/OQ-2)**. Gate D: não iniciado. Esta atualização não executa próximo estágio, não declara clean nem build/implementação da fase; testes futuros não executados não são, sozinhos, bloqueios documentais.
