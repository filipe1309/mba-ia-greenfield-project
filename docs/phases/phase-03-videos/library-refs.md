---
libs:
  "@nestjs/bullmq":
    version: "12.0.2"
    context7_id: "/nestjs/docs.nestjs.com"
    fetched_at: "2026-11-29"
  bullmq:
    version: "6.7.10"
    context7_id: "/taskforcesh/bullmq"
    fetched_at: "2026-11-29"
  ioredis:
    version: "5.11.1"
    context7_id: null
    fetched_at: "2026-11-29"
  Redis:
    version: "7.4.12-bookworm"
    context7_id: "/redis/docs"
    fetched_at: "2026-11-29"
  "@aws-sdk/client-s3":
    version: "3.1180.0"
    context7_id: "/aws/aws-sdk-js-v3"
    fetched_at: "2026-11-29"
  "@aws-sdk/s3-request-presigner":
    version: "3.1180.0"
    context7_id: "/aws/aws-sdk-js-v3"
    fetched_at: "2026-11-29"
  "MinIO Community":
    version: "RELEASE.2025-10-15T17-29-55Z"
    context7_id: "/minio/minio"
    fetched_at: "2026-11-29"
  FFmpeg:
    version: "7:5.1.9-0+deb12u1"
    selection_status: "selected-Debian-arm64-runtime-gate-SI-03.15"
    context7_id: "/websites/ffmpeg_documentation"
    fetched_at: "2026-11-30"
  libx264:
    version: "libx264-164=2:0.164.3095+gitbaee400-3"
    selection_status: "selected-Debian-arm64-no-custom-source-build"
    context7_id: null
    fetched_at: "2026-11-30"
  "@nestjs/core":
    version: "11.1.16-inherited"
    context7_id: "/nestjs/docs.nestjs.com"
    fetched_at: "2026-11-29"
  "Node.js":
    version: "25.6.0-slim-bookworm-arm64-manifest-pinned"
    context7_id: "/nodejs/node"
    fetched_at: null
  Docker:
    version: "20.10.23-daemon-previous-observation"
    context7_id: "/docker/docs"
    fetched_at: "2026-11-29"
  Go:
    version: "1.24.8-linux-arm64-official-archive-selected-not-built"
    context7_id: null
    fetched_at: "2026-11-29"
  Debian:
    version: "bookworm-slim-snapshot-20261129T000000Z-selected-not-built"
    context7_id: null
    fetched_at: "2026-11-29"
  TypeORM:
    version: "0.3.28-inherited"
    context7_id: "/typeorm/typeorm"
    fetched_at: "2026-11-30"
  PostgreSQL:
    version: "17.11-previous-observation"
    context7_id: "/websites/postgresql"
    fetched_at: null
  "@nestjs/jwt":
    version: "^11.0.2-manifest-range"
    context7_id: null
    fetched_at: null
sources_mtime:
  docs/decisions/technical-decisions-phase-03-videos.md: "2026-11-30T20:22:50+00:00"
  nestjs-project/Dockerfile.dev: "2026-11-29T20:50:17+00:00"
---

# Library references — selected dependencies

## Revisão vigente — 2026-11-30: OQ-5 selecionada, runtime pendente

Prevalece a [revisão dos TDs](../../decisions/technical-decisions-phase-03-videos.md): **FFmpeg/ffprobe Debian7:5.1.9-0+deb12u1 ARM64**, sem build próprio. BullMQ6.7.10/ioredis5.11.1/AWS3.1180.0/TypeORM0.3.28/MinIO preservados. Source-build9.1/x264, dois builds próprios FFmpeg, remux híbrido, estimador adaptativo, três browsers/três transferências/workloads extras abaixo são **arquivo histórico**, não requisitos ativos. A seleção pesquisada foi fornecida pelo coordenador e lida integralmente; esta edição não repete pesquisa/runtime.

### Pins e proveniência da pesquisa OQ-5

| Insumo | Valor verificado/selecionado em2026-11-30 |
| --- | --- |
| Runtime API observado | Debian12/bookworm,linux/arm64,Nodev25.6.0; FFmpeg não instalado |
| Base worker selecionada | node:25.6.0-slim ARM64, manifestsha256:06c8c982e598590c074998abf000c67ffb20c17faa675e4b4cff5666b08c4ab0 |
| Config digest Node | sha256:ab88c5b734a9ee9945cedb581066f5a450f65f0a4e13dd6a63134519f816b568; cinco layers-base coincidem com API; manifest puxado/inspecionado |
| Pacote FFmpeg/ffprobe | ffmpeg=7:5.1.9-0+deb12u1,ARM64 |
| x264/CA | libx264-164=2:0.164.3095+gitbaee400-3; ca-certificates=20250419~deb12u2 |
| Snapshots | [Debian](http://snapshot.debian.org/archive/debian/20261129T000000Z) bookworm main; [Debian security](http://snapshot.debian.org/archive/debian-security/20261129T000000Z) bookworm-security main |
| Bookworm InRelease SHA256 | 77737fa4b34f2693e982cc9ee35736816c35a7778fc2d326cc1bbf5b301fe1aa |
| Security InRelease SHA256 | 8484c032e0481c530f85a48ac1dce3d18d55441fce29c3e20b4b9ef7f51e94be |
| Keyring da base SHA256 | 506b815cbb32d9b6066b4a2aa524071e071761e7e7f68c3ac74f3061ba852017 |
| DEB FFmpeg SHA256 real | 7890aeb19a94d73e5d9281afa5ca07005804c1fca4f10791f4f2ce0df741b610; download tmpfs/hash conferido, não executado |
| DEB x264 SHA256 do índice | 95475856611f971affe2dfaccc85253d1c6bb2fcb1d67c3147b32021cf304b8e; não alegar hash de download conferido |
| Simulação APT no Node exato | 198 novos,0 upgrades,0 removidos,22 não atualizados; registros Inst ordenados SHA25626c1172bd831031764b31f07791e3b00dcb3c1b5a518894f751e3c1a4f1260c4 |
| Manifesto base ordenado SHA256 | 014a9905bdf371978db9b3da31e22dde8c8590ec63f0081c23b4edc814ff09df |

APT update autenticou ambos repositórios com keyring da base. Exceção `check-valid-until=no` restrita às entradas snapshot, **sem desligar assinatura/hash**. Bootstrap HTTP autenticado porque base carece de CA, posterior HTTPS após instalação autenticada de CA; nunca trusted=yes/allow-unauthenticated. Instalação futura sem recommends deve reter InRelease/Packages/keyring/hashes DEB e manifesto instalado completo. Bibliotecas libavcodec59/libavdevice59/libavfilter8/libavformat59/libavutil57/libpostproc56/libswresample4/libswscale6=7:5.1.9-0+deb12u1; libsdl2-2.0-0=2.26.5+dfsg-1. Closure completa emitida na evidência de pesquisa, resumo/digest retidos aqui; **não confundir simulação completa com closure instalada comprovada**. Há dependências desktop/device substanciais: lean elimina compilação artesanal, não promete codec-only mínimo.

### Documentação consultada e cobertura exata

| Consulta efetiva em2026-11-30 | Solicitado → servido | Complemento/limite |
| --- | --- | --- |
| Context7 /websites/ffmpeg_documentation | 5.1.9 → current | GAP explícito; não docs5.1.9 exatas |
| Context7 /docker/docs | digest pinning/APT → documentação corrente | Não documentação exata daemon20.10.23 |

Fonte oficial exata Debian [build rules](https://sources.debian.org/src/ffmpeg/7%3A5.1.9-0%2Bdeb12u1/debian/rules/) declara GPL/libx264; [encoders](https://sources.debian.org/src/ffmpeg/7%3A5.1.9-0%2Bdeb12u1/doc/encoders.texi/) cobre AAC nativo/aac_low,MJPEG,x264 preset/CRF; [ffprobe](https://sources.debian.org/src/ffmpeg/7%3A5.1.9-0%2Bdeb12u1/doc/ffprobe.texi/) JSON/show_entries/show_streams/show_format; [MOV muxer](https://sources.debian.org/src/ffmpeg/7%3A5.1.9-0%2Bdeb12u1/libavformat/movenc.c/) faststart segunda passagem movendo moov. Pesquisa também inspecionou registros AAC/MJPEG/libx264,decoders H264/HEVC/VP9 e filtros scale/format/fps/transpose/flips/setsar/select/thumbnail/audio-resampling. **Declarações de fonte/pacote, não testes de capacidades executáveis**; SI-03.15 verifica toda matriz aprovada, inclusive VP8/áudio opcionais, no binário real.

Manifesto DEB contém ffmpeg/ffprobe/ffplay/qt-faststart, nenhum executado. Debian identifica binários GPLv2+, sem combinação nonfree; reter fontes/notices exatos FFmpeg/x264/dependências, não certificação jurídica/security/manutenção. Pacote inclui protocolos de rede: manter spawn nativo sem shell, paths/args locais fixos, pipes limitados/drenados, deadlines/cancelamento/close-before-cleanup, restrição de protocolos/entrada local e sandbox de rede runtime; worker usa nomes internos de serviço.

**Gates SI-03.15 pendentes:** instalar/construir uma vez na base pinada, reter closure instalada/proveniência e digest final da imagem worker, inspecionar buildconf/encoders/decoders/filtros reais e executar bootstrap/probe/encode/decode/JPEG/integração real sob admission. Não há pacote instalado, smoke/binário executado ou mídia qualificada nesta pesquisa. Browser SI-03.16 e uma transferência válida10e9 SI-03.17 continuam pendentes. Sem dois builds próprios FFmpeg/x264. Histórico abaixo preserva datas/fetches antigos, não se passa por consulta nova ou pin ativo.

## Cache anterior — histórico, não nova seleção ou execução

## Evidence boundary and freshness

**Revisão vigente do peer — aprovação2026-11-29, refresh documental posterior:** TD-01 seleciona **ioredis5.11.1** no lugar de6.1.0; **BullMQ6.7.10 e TypeORM0.3.28 permanecem**. Evidência da thread principal: tentativa de instalação das cinco versões inicialmente aprovadas falhou **ERESOLVE** pelo peerOptional `ioredis:^5.0.4` do TypeORM0.3.28; `npm view` confirmou peer e optional, engine ioredis5.11.1 **Node>=12.22** e peerOptional BullMQ6.7.10 **ioredis>=5**. `npm install --dry-run --save-exact` das cinco versões com5.11.1 resolveu **44 added / 1 changed**, sem alterar manifest/lock, sem force/legacy-peer-deps. São resultados relatados da execução no container na thread principal, **não comandos reexecutados nesta tarefa**, instalação concluída ou sucesso runtime. O pin6.1.0 fica histórico/rejeitado; BullMQ5 não é selecionado. Registry: [TypeORM0.3.28](https://registry.npmjs.org/typeorm/0.3.28), [ioredis5.11.1](https://registry.npmjs.org/ioredis/5.11.1), [BullMQ6.7.10](https://registry.npmjs.org/bullmq/6.7.10).

**Context7 reconsultado nesta tarefa:** `/typeorm/typeorm`, versão solicitada/servida **0.3.28**, fonte exata [query-result caching](https://github.com/typeorm/typeorm/blob/0.3.28/docs/docs/query-builder/6-caching.md), confirma ioredis como driver de cache Redis (`ioredis`/`ioredis/cluster`), **não suporte a ioredis6** nem habilitação desse cache no projeto. O peer opcional participa da resolução quando ioredis está presente, mesmo sem escolher query-cache Redis. Fetch UTC em precisão dia2026-11-30; aprovação continua2026-11-29. Refresh autorizado em ordem **TD→cache→contexto→validação→plano→specs**, somente documentação e stamps reais via Perl stat. Instalação efetiva/regressão/bootstrap/interoperabilidade continuam pendentes no SI-03.1; não retomar SI nesta tarefa. Registros anteriores abaixo preservados como histórico, não nova pesquisa/execução nem seleção6.1.0 vigente.

**Estado vigente — aprovação explícita2026-11-29:** usuário selecionou a receita/pins/flags e a política numérica exata da pesquisa suplementar abaixo, materializados nas Revisions TD-04/07/08/12. **AMB-7/OQ-2 resolvidas somente documentalmente**; a validação subsequente decide clean/dirty. x264/MinIO/Go oficiais+SHA são transporte/integridade pinados, **não autoria PGP**; FFmpeg fingerprint **FCF986EA15E6E293A5644F10B4322F04D67658D8** e autenticação apt InRelease→Packages→.deb são requisitos fail-closed dos SIs antes de aceitar, ainda não executados. Nenhuma nova pesquisa externa nesta resolução: complementos oficiais e mismatches Context7 abaixo são registros da pesquisa anterior, não fetch novo. Go archive oficial ARM64 substitui o índice OCI Go como receita ativa; esse índice permanece evidência histórica.

**Refresh explícito autorizado:** cache anterior mtime23:53:49Z superava stamps23:41:23Z do contexto/validação. Usuário autorizou continuação com regeneração/releitura dos insumos aprovados, não confiança silenciosa no contexto stale. Ordem de refresh: TD→cache→contexto→validação, mtimes locais reais por stat; fetch day não é stamp. Herança e fontes não alteradas preservadas. Somente documentos autorizados, sem SI/plano/Compose/código/install/build/test/commit ou alteração global Docker.

Cache do **conjunto selecionado** nos 12 TDs, incluindo dependências herdadas efetivamente relevantes e bases da cadeia candidata; não é inventário de alternativas. Não selecionar SDK MinIO, Execa, RabbitMQ/SQS ou BullMQ5 por aparecerem no ledger histórico. Fonte de decisão: [TDs da fase](../../decisions/technical-decisions-phase-03-videos.md). Cada seção distingue **selected candidate / documentary evidence / runtime unverified**; herdado observado anteriormente não é reconfirmado nesta resolução.

Pesquisa externa anterior relatada por subagents/thread principal preservada como histórico, não nova execução de readers. Nesta atualização houve consulta Context7 **/docker/docs**, current, sobre bind mounts; detalhes e mismatch de versão abaixo. `fetched_at` usa precisão de **dia** (2026-11-29), sem inventar hora; `null` significa referência herdada sem novo fetch identificado. `context7_id: null` significa complemento oficial sem consulta Context7 específica, não consulta fictícia. Registry/source/OCI são metadados remotos, não `mtime` de arquivos nem lock instalado. `sources_mtime` acompanha somente o TD que contribui a seleção; **sem contexto/self/ciclo de mtimes**. Contexto acompanha TD/roteiro/cache; validação acompanha TD/cache/contexto após as escritas finais.

**Não executado:** instalação de pacotes, pull/build de imagens, novo runtime MinIO/FFmpeg/Redis/BullMQ, testes de interop, autenticação PGP, capacidade de disco VM, transferência10GB ou benchmark. `/usr/local/bin/docker` e daemon20.10.23/Linux aarch64/4CPU/8,23GB RAM foram observados em pesquisa readonly; host80GiB livres **não mede VM**. Nada neste cache é certificação de segurança, manutenção ou parecer jurídico. Falhas de compatibilidade/aceite bloqueiam entrega; parar e consultar usuário antes de fallback/downgrade.

## Context7 coverage — exact-version GAPs

| ID efetivamente consultado | Solicitado | Servido | Complemento / limite |
| --- | --- | --- | --- |
| /taskforcesh/bullmq | 6.7.10 | current | Registry exato e migration v5→v6 oficial; não docs exatas Context7 |
| /nestjs/docs.nestjs.com | 11.1.16 | current | Standalone/lifecycle e peers @nestjs/bullmq12.0.2 oficiais |
| /aws/aws-sdk-js-v3 | 3.1180.0 | current | Registry dos dois módulos e dist exata do presigner lida na pesquisa |
| /minio/minio | release2025-10-15 | current | Release/commit e arquivos oficiais exatos |
| /websites/ffmpeg_documentation | 9.1 | current | Release/tar.xz/asc e fonte9.1; não binário |
| /redis/docs | 7.4.12 | current | LICENSE exata7.4.12 e registry OCI oficial |
| /docker/docs | bind mounts, sem versão após rejeição de `version: current` | current/main | Desktop compartilha paths nativos do host; volumes ficam no armazenamento Docker/VM. Docs correntes **não são documentação exata do daemon20.10.23**; validar mounts/Compose/caps no SI. |
| /typeorm/typeorm | 0.3.28 | 0.3.28 | Reconsulta do peer revision: driver de query-cache Redis, não declaração de suporte ioredis6. PeerOptional^5.0.4 confirmado pelo registry na thread principal. |

Todos os seis lookups frescos têm **GAP de documentação exata**; complemento oficial reduz incerteza documental, não demonstra runtime. Referências herdadas Node/TypeORM/PostgreSQL abaixo conservam seus limites históricos.

### @nestjs/bullmq

**Selected candidate:** 12.0.2, TD-01/06, sem instalação nesta fase.
**Documentary verified:** [registry exato HTTP200](https://registry.npmjs.org/@nestjs/bullmq/12.0.2) aceita Nest10|11|12 e BullMQ3|4|5|6. Nest11.1.16 + BullMQ6.7.10 é combinação declarada, não teste. Context7 Nest current não é documentação exata do adapter12.0.2.
**Runtime unverified:** DI/module/bootstrap/worker standalone e integração v6 devem passar antes da entrega.

### bullmq

**Selected candidate:** 6.7.10, TD-01/05/06.
**Documentary verified:** [registry HTTP200](https://registry.npmjs.org/bullmq/6.7.10), Node≥14.18 e peer ioredis≥5 opcional; ioredis explícito é requisito operacional do backend Redis. [Migration v5→v6](https://docs.bullmq.io/guide/migrations/migrate-from-v5-to-v6): sem `Queue.client/getBackend`, `waitUntilReady` retorna `Promise<void>`, await `Worker.resume`, sem `Job.discard` (`UnrecoverableError`), repeat legado removido em favor de Job Schedulers. [Retries](https://docs.bullmq.io/guide/retrying-failing-jobs): 5 tentativas transitórias, exponencial5s/jitter0,5 conforme TD; erro permanente não retenta. [Connections](https://docs.bullmq.io/guide/connections): worker maxRetriesPerRequest null, produtor finito. [Shutdown](https://docs.bullmq.io/guide/workers/graceful-shutdown): close aguarda conclusão, orçamento externo60s/grace90s. Retenção complete24h/1000 e failed7d/10000 é lazy/count, não janela garantida da outbox.
**Runtime unverified:** ACK ambíguo, broker perdido, leases/fencing, cancelamento e integração Nest não testados. Publicação finita por ciclo, intenção outbox até terminal com ciclos reconciliados; nunca infinite hot loop.

### ioredis

**Selected candidate:** **5.11.1** explícito, revisão TD-01 aprovada; não tratar peer opcional como backend dispensável. BullMQ6.7.10/TypeORM0.3.28 mantidos.
**Documentary verified:** [registry5.11.1](https://registry.npmjs.org/ioredis/5.11.1), Node≥12.22; `npm view` na thread principal confirmou compatibilidade declarada com peerOptional TypeORM^5.0.4 e BullMQ≥5. Dry-run exato das cinco versões resolveu44 added/1 changed sem alterar manifest/lock. Nenhum Context7 específico de ioredis; consulta TypeORM exata confirma driver de query-cache, não suporte6.
**Historical/rejected pin:** 6.1.0/[registry anterior](https://registry.npmjs.org/ioredis/6.1.0), Node≥20, era seleção anterior; ERESOLVE TypeORM^5.0.4 motivou substituição explícita. Engine satisfeita e peer BullMQ≥5 isoladamente não bastavam para o grafo herdado completo. Não fallback automático nem upgrade ORM/BullMQ5.
**Runtime unverified:** instalação efetiva, conexão Redis7.4.12, shutdown, opções produtor/worker e regressão; Node25.6 observado anteriormente satisfaz engine declarado, dry-run não prova teste dessa combinação.

### Redis

**Selected candidate:** **7.4.12-bookworm**, autorizado explicitamente para validação sob **RSALv2/SSPLv1**, não AGPL.
**Documentary verified:** [tag oficial HTTP200](https://hub.docker.com/v2/repositories/library/redis/tags/7.4.12-bookworm), índice OCI **sha256:6b645a37f49b0546582468706b32e71a8b7fbb5ba4583d0f9e27a8004716b738**, linux/amd64 e linux/arm64/v8. [LICENSE7.4.12](https://raw.githubusercontent.com/redis/redis/7.4.12/LICENSE) complementa Context7 current; não aplicar licença de outra versão. Dedicado noeviction/AOF, sem perda silenciosa da intenção durável.
**Runtime unverified:** imagem não puxada/rodada, persistência, memória, ACL/conexões e comportamento de pressão não testados. Índice confirmado não é digest de imagem final de worker/MinIO.

### @aws-sdk/client-s3

**Selected candidate:** 3.1180.0, TD-02/03/05/10/11/12.
**Documentary verified:** [registry exato HTTP200](https://registry.npmjs.org/@aws-sdk/client-s3/3.1180.0), Node≥20. CreateMultipartUpload/UploadPart/ListParts paginado/CompleteMultipartUpload/AbortMultipartUpload/HeadObject são control plane; bytes nunca passam na API. UploadPart recebe **ContentMD5**; [integridade AWS](https://docs.aws.amazon.com/sdkref/latest/guide/feature-dataintegrity.html): WHEN_REQUIRED não define política explícita de integridade. Manifesto congelado e geometria exata, HEAD final e SHA-256 streaming worker são requisitos aprovados. [Complete](https://docs.aws.amazon.com/AmazonS3/latest/API/API_CompleteMultipartUpload.html) pode reportar erro em HTTP200; timeout/NoSuchUpload requer reconcile/HEAD, não sucesso presumido. [Abort](https://docs.aws.amazon.com/AmazonS3/latest/API/API_AbortMultipartUpload.html) com writes em voo pode requerer repetição.
**Runtime unverified:** interop do build MinIO selecionado, MD5 ausente/incorreto, paginação, complete ambíguo/HEAD/abort e cleanup. ETag é opaco, não hash total.

### @aws-sdk/s3-request-presigner

**Selected candidate:** 3.1180.0, TD-02/03/10/11.
**Documentary verified:** [registry HTTP200](https://registry.npmjs.org/@aws-sdk/s3-request-presigner/3.1180.0), Node≥20; dist exata lida na pesquisa complementa [fonte oficial current](https://github.com/aws/aws-sdk-js-v3/tree/main/packages/s3-request-presigner). **getSignedUrl recebe signableHeaders: new Set(['content-md5'])**, associado a command ContentMD5; não existe signedContentMD5. Header precisa ser enviado pelo cliente e verificado no destino. PUT900s; GET/HEAD300s distintos; não reescrever origem assinada. HEAD próprio ignora Range na aplicação; GET malformed/multiple Range400 de domínio, range válido206/416 storage. Attachment assinado no destino, não só no307.
**Runtime unverified:** assinatura efetiva content-md5, origin/CORS, GET/HEAD/Range/headers e expiração MinIO; falha para e exige escolha do usuário, sem fallback.

### MinIO Community

**Selected candidate:** RELEASE.2025-10-15T17-29-55Z, commit **9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a**, TD-04.
**Documentary verified:** [release oficial](https://github.com/minio/minio/releases/tag/RELEASE.2025-10-15T17-29-55Z) publicada2025-10-16, archived:true, assets vazios/source-only. [go.mod](https://raw.githubusercontent.com/minio/minio/9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a/go.mod), [Dockerfile](https://raw.githubusercontent.com/minio/minio/9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a/Dockerfile), [LICENSE](https://raw.githubusercontent.com/minio/minio/9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a/LICENSE) e [COMPLIANCE](https://raw.githubusercontent.com/minio/minio/9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a/COMPLIANCE.md): Go1.24/toolchain1.24.8, CGO0, trimpath/tags kqueue; Dockerfile FROM minio/minio:latest não fornece base final pinada. AGPL autorizada só local com fonte/notices; fonte arquivada não é manutenção certificada.
**Runtime unverified / OQ-2/4:** cadeia completa/proveniência/digest final/build ARM64/bootstrap, CORS efetivo e multipart/MD5/Range/HEAD/abort/stale cleanup. Quay401 histórico não prova ausência de imagem; não propor tag antiga como substituto seguro.

### FFmpeg

**Selected candidate:** **9.1**, incluindo ffprobe; upstream build a verificar, TD-07/08/09/12.
**Documentary verified:** [download oficial](https://ffmpeg.org/download.html), 9.1 Gauss2026-11-20; [tar.xz](https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz) e [asc](https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz.asc) HTTP200. SHA-256 streaming calculado **1a4d394ae63d190a526cd052eb4415c156b5c5e2df37efab41a7de0b8fde2433**, **não autenticado por PGP**. Fonte lista libx264/aac/mjpeg e scale/thumbnail/transpose/setsar/format/yadif/zscale; lista de fonte não comprova binary build. [ffprobe](https://ffmpeg.org/ffprobe.html), [faststart](https://ffmpeg.org/ffmpeg-formats.html#MOV_002fMPEG_002d4_002fISOMBFF-muxers), [filtros](https://ffmpeg.org/ffmpeg-filters.html), [legal](https://ffmpeg.org/legal.html). Input aprovado MP4/MOV/Matroska/WebM H264/HEVC/VP8/VP9 áudio opcional AAC/PCM/Opus/Vorbis; v1 rejeita HDR/interlaced com aprovação explícita. Output MP4/H2648bit420/AAC-LC ou sem áudio/faststart, stereo, híbrido com decode integral inclusive remux. Probe30+60/stdout1MiB/stderr64KiB; thumbnail min(1,D/2), fallback primeiro decodificável,640x360/q3/30s/2MiB. Sem quota input de duração/resolução/FPS; predicate/browser matrix provisória exige especificação/verificação.
**Runtime unverified / OQ-2:** autenticar PGP, construir binary ARM64 com encoder/filtros, validar mídia/JPEG e pin x264; GPL local com fonte/notices e sem enable-nonfree/publicação. Alternativa histórica9.0.3 Lei2026-11-28 também teve fonte/asc HTTP200 e hash ca9648b3add91f598ae8fecdddc18d8e58adc210efff22fd14a3ed39664aa7da, mas **não selecionada**, não fallback autorizado.

### libx264

**Selected dependency:** encoder externo exigido pelo encode FFmpeg9.1, commit **b35605ace3ddf7c1a5d67a2eb553f034aef41d55**/archive SHA **cd71a7515b0e9a012e1ac9b1f8415bebcaf6fc97d4db32286642ac4c0fbe24f9**/receita selecionados por aprovação explícita2026-11-29, não construídos; TD-08/contexto refletem a seleção. Origem oficial+integridade fixada não autentica autoria PGP.
**Research evidence 2026-11-29, agora selecionada:** upstream oficial VideoLAN, commit completo **b35605ace3ddf7c1a5d67a2eb553f034aef41d55**, API **165**, arquivo-fonte SHA-256 **cd71a7515b0e9a012e1ac9b1f8415bebcaf6fc97d4db32286642ac4c0fbe24f9**, calculado anteriormente em duas transferências HTTPS independentes sem salvar arquivo. Receita/fontes/limites abaixo; aprovação atual seleciona candidato, não autentica autoria PGP nem executa build.
**Runtime unverified:** encoder/config/licença reportada pelo binário e build reproduzível ARM64 não demonstrados. GPL local com fonte/notices permanece autorizado; sem enable-nonfree/publicação.

### @nestjs/core

**Selected inherited:** 11.1.16 registrado no ledger/preflight; manifest mantém ^11.0.1, não nova instalação.
**Documentary evidence:** Context7 requested11.1.16 servedcurrent; [standalone](https://docs.nestjs.com/standalone-applications) e [lifecycle](https://docs.nestjs.com/fundamentals/lifecycle-events) para root nativo sem HTTP, createApplicationContext e shutdown hooks. Payloads não recebem guards/pipes HTTP automaticamente.
**Runtime unverified for this phase:** worker separado e caps/drain60/grace90/cancel5; baseline anterior de API não prova worker novo.

### Node.js

**Selected inherited:** 25.6.0, observação anterior somente.
**Documentary inherited:** Context7 histórico /nodejs/node serviu25.9.0 para pedido25.6.0 (mismatch); [child_process25.6.0](https://nodejs.org/download/release/v25.6.0/docs/api/child_process.html), [fs25.6.0](https://nodejs.org/download/release/v25.6.0/docs/api/fs.html) e [crypto25.6.0](https://nodejs.org/download/release/v25.6.0/docs/api/crypto.html) sustentam spawn/streams/hash/UUID nativos. Sem wrapper extra e sem host Node/npm/Python.
**Runtime unverified for new stack:** engines dos pacotes declarados satisfeitos no papel, não validação de execução. Subprocessos sem shell/URLs arbitrárias, pipes drenados e cleanup pós-close; hash streaming sem buffer10GB.

### Docker

**Selected inherited environment:** daemon20.10.23 Linux aarch64/4CPU/8,23GB RAM observado readonly na pesquisa; versão Compose não reconfirmada.
**Documentary evidence:** [Compose resources](https://docs.docker.com/reference/compose-file/container-spec/), [stop grace](https://docs.docker.com/reference/compose-file/services/#stop_grace_period). Nova consulta efetiva Context7 **/docker/docs** em2026-11-29: [Bind mounts](https://docs.docker.com/engine/storage/bind-mounts/) e [fonte oficial current/main](https://github.com/docker/docs/blob/main/content/manuals/engine/storage/bind-mounts.md). Docker Desktop executa daemon em VM Linux e compartilha transparentemente paths nativos do host via bind mounts; named volumes usam diretórios geridos no armazenamento Docker (VM no Desktop). Mount liga o host **do daemon**, não cliente remoto; paths locais deste Desktop sob `/Users` são a direção autorizada, não prova de mount criado. Bind é RW por padrão e pode modificar host; exigir origem existente e restringir RW/RO conforme TD-12. A primeira chamada com `version: current` retornou **Invalid version**, sem evidência; a chamada sem versão retornou docs correntes. **Mismatch:** não documentação exata do daemon20.10.23 nem prova de suporte de flags/Compose instalados; não copiar opção nova de CLI sem validar no SI. Caps worker2CPU/2GiB/128PID/threads2/filter1/concurrency1 e grace90s são defaults aprovados, não limites efetivos medidos.
**Runtime unverified for this phase:** build/pull/caps/mounts e capacidade dos filesystems host/VM. Override local futuro do projeto para MinIO/data, worker/scratch e test/fixtures configuráveis, sem mudança global Docker Desktop e sem criação agora. Medir mount real e reservar por dispositivo, sem multiplicar espaço livre quando data/scratch/fixtures estão no mesmo filesystem; named volumes/builds/overlay continuam no orçamento VM. Host80GiB histórico não é prova de disponibilidade atual ou VM. Benchmark3x/10req/s/max20inflight/p95≤baseline+100ms E≤300ms/p99≤1s/zero5xx-timeouts/RSS≤+100MiB e transferência real10e9 continuam obrigatórios na entrega, não executados.

## Receita/proveniência — especificação de planejamento, não build executado

**Registro histórico anterior à pesquisa suplementar/aprovação.** Frases de falta de pin/fingerprint/receita abaixo descrevem aquela passagem, **não seleção ativa**. Insumos/receita agora pesquisados e explicitamente aprovados, OQ-2 encerrada documentalmente nos TDs/contexto; checagens executadas/build/runtime continuam gates dos SIs.

- **MinIO source-only mantido:** extrair a fonte do commit9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a da releaseRELEASE.2025-10-15T17-29-55Z. Receita deverá verificar correspondência release/commit e integridade de fonte/dependências (`go.mod`/`go.sum`), construir com Go1.24.8-bookworm pelo índice OCI registrado, `CGO_ENABLED=0`, `-trimpath -tags kqueue`, registrar argumentos/metadata de release e empacotar binário + LICENSE/COMPLIANCE/fontes/notices na base Debian pinada. Dockerfile upstream `FROM minio/minio:latest` **não** é receita final reproduzível. Não há asset/imagem final/digest MinIO criado ou autenticado por este registro.
- **FFmpeg/ffprobe9.1:** fonte/tar/asc e SHA-256 já registrados, mas hash calculado não autentica PGP. Receita deve escolher identidade/fingerprint de signatário por fonte oficial autenticável, verificar assinatura antes do build, fixar toolchain/pacotes/dependências e flags/config para libx264/aac/mjpeg e filtros necessários, GPL com notices/fontes e sem enable-nonfree. Ainda falta receita completa do worker; índice de base Debian não fixa todos os pacotes/toolchains.
- **Lacuna real x264 / OQ-2:** nenhuma versão/commit exato, fonte autenticável escolhida, assinatura/hash ou receita exata x264 foi confirmada. A menção ao encoder na fonte FFmpeg e a autorização GPL não escolhem um pin. **Não inventar versão, commit, hash ou chave nem fechar OQ-2 com promessa de checar depois.** Definir esses insumos no planejamento; geração do digest final, build ARM64 e verificação de binários/encoders/filtros/bootstrap pertencem aos SIs.
- **Aceite obrigatório posterior:** registrar fontes e verificações de origem, toolchains/pins/configure/build logs, licenças/notices, arquitetura/digests finais, versões/buildconf/capacidades dos binários e testes reais de mídia/MinIO. Aprovação documental não certifica segurança/manutenção ou interoperabilidade. OQ-4 está resolvida **somente por especificação dos testes TD-02/03/10**, execução ainda pendente.

### Go

**Historical OCI build candidate:** 1.24.8-bookworm, não selecionado como receita ativa; aprovação escolhe archive oficial Go1.24.8 nativo ARM64 com SHA abaixo. Paridade histórica, não certificado mantido.
**Documentary verified:** [registry OCI oficial HTTP200](https://hub.docker.com/v2/repositories/library/golang/tags/1.24.8-bookworm), índice **sha256:4ed690d6649d63c312b99a6120025ec79ce3b542968a37da53d6236c7c61a848**, linux/amd64 e linux/arm64/v8.
**Runtime unverified / OQ-2:** não puxado/construído, cadeia final e proveniência/segurança não certificadas; não confundir índice de base com digest MinIO final.

### Debian

**Selected build recipe:** bookworm-slim pelo índice abaixo + snapshot apt20261129T000000Z/raízes/flags da receita aprovada, não imagem MinIO/worker pronta; autenticação/closure/build/digest finais não executados.
**Documentary verified:** [registry OCI oficial HTTP200](https://hub.docker.com/v2/repositories/library/debian/tags/bookworm-slim), índice **sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e**, linux/amd64 e linux/arm64/v8.
**Runtime unverified / OQ-2:** sem pull/build, sistema/patches/pacotes finais/digest worker ainda não certificados.

### TypeORM

**Selected inherited:** 0.3.28, TD-05, sem nova instalação.
**Documentary inherited:** lookup histórico /typeorm/typeorm0.3.28 exato; [transactions](https://typeorm.io/docs/advanced-topics/transactions/), manager transacional exclusivo. Outbox e vídeo/session na mesma transação, sem lock DB durante storage/broker/FFmpeg.
**Peer revision documentary evidence:** registry/`npm view` na thread principal: peerDependencies `ioredis:^5.0.4`, peerDependenciesMeta `ioredis.optional:true`; conflito real com6.1.0 mesmo sendo opcional. Context7 reconsulta `/typeorm/typeorm` solicitada/servida0.3.28 confirma ioredis como driver Redis de query-cache, sem afirmar suporte6 ou uso desse cache aqui. ioredis5.11.1 satisfaz peer; dry-run exitoso não instala nem certifica runtime. ORM0.3.28 preservado, sem force/legacy-peer-deps.
**Runtime unverified for this phase:** migrations/CAS/lease/fence/outbox/recovery novos; baseline anterior não os prova.

### PostgreSQL

**Selected inherited:** 17.11 anteriormente observado; sem nova consulta de dados nesta resolução.
**Documentary inherited:** /websites/postgresql17.11 servido17 (major, não patch); [SELECT/locks17](https://www.postgresql.org/docs/17/sql-select.html) para claims SKIP LOCKED curtos. Outbox terminal+7d e perdedores sem lease+24h não dependem da retenção da fila.
**Runtime unverified for this phase:** constraints, concorrência CAS, fencing, crashes e DB descartável de testes; nenhuma operação de dados executada aqui.

### @nestjs/jwt

**Selected inherited:** manifest **^11.0.2**, versão instalada exata não reafirmada nesta resolução; guards customizados herdados, não novo framework auth.
**Documentary inherited:** [TDs auth](../../decisions/technical-decisions-phase-02-auth.md); sem nova consulta Context7/registry para JWT neste lote. Contrato401 auth,404 não dono/inexistente,409 dono/estado; auth antes de inspecionar existência, bytes só ready, replay por manifesto.
**Runtime unverified for new endpoints:** autorização/erros e comportamento de URLs bearer emitidas; logout não revoga instantaneamente assinatura até expiração.

## Pesquisa suplementar AMB-7/OQ-2 — 2026-11-29, receita/política agora aprovadas

**Escopo histórico da pesquisa:** naquela passagem somente cache foi escrito e AMB-7/OQ-2 permaneceram abertas; na resolução atual usuário aprovou integralmente a proposta exata e TD/contexto são atualizados. Nenhum código, instalação, build, pull, alteração Docker/Desktop/Compose, alocação de diretório/fixture ou commit. Fontes foram transferidas apenas por pipelines HTTPS para leitura/hash, sem persistência de artefatos; git ls-remote sem clone. Firecrawl/GnuPG indisponíveis então, sem autenticação executada. Curl/git/jq/tar/gzip/shasum anteriores não são novas consultas agora; falha Packages.xz por ausência xz e caminho build.sh404 não foram prova de sucesso. Receita ancora Makefile/helper reais. Termos “proposta/pendente” nos registros históricos abaixo descrevem o momento da pesquisa; **estado ativo é selected/approved/not-built**, não autenticação/runtime certificado.

### Context7 — três consultas relevantes, sem quarta consulta

| ID | Versão solicitada | Servida / limites | Complemento exato consultado |
| --- | --- | --- | --- |
| `/websites/ffmpeg_documentation` | 9.1 | current, **não documentação exata9.1**; trecho genérico CRF não é prova específica x264 | Tar9.1: configure, muxer MOV e relatório de progress; fonte x264 do commit abaixo. |
| `/golang/go` | 1.24.8 | go1.25.0, **mismatch explícito** | [Documentação CLI na fonte go1.24.8](https://github.com/golang/go/blob/go1.24.8/src/cmd/go/alldocs.go): readonly, buildvcs, module authentication e mod verify. |
| `/redis/docs` | 7.4.12 | current, **não documentação exata7.4.12** | [Configuração Redis7.4.12](https://github.com/redis/redis/blob/7.4.12/redis.conf); recomendações numéricas abaixo são nossas, não defaults oficiais. |

FFmpeg requer headers/library x264 e `--enable-libx264`; CRF é controle de qualidade, não teto de bytes. Fonte9.1 confirma `faststart` como segunda passagem que desloca o moov, e progress com `total_size`/`out_time_us` podendo ser `N/A`. Redis current confirma `noeviction` retornar erro de escrita sob maxmemory e buffers AOF/replicação fora da comparação de eviction. Trechos Redis Enterprise do resultado **não** fundamentam limites para Community7.4.12. Todas as evidências são documentais, não runtime.

### OQ-2: pin x264 oficial pesquisado e explicitamente selecionado

| Insumo | Evidência reproduzível |
| --- | --- |
| Origem | [Página oficial VideoLAN x264](https://www.videolan.org/developers/x264.html) aponta para [repositório videolan/x264](https://code.videolan.org/videolan/x264); upstream Git HTTPS: `https://code.videolan.org/videolan/x264.git`. Não usar mirror terceiro ou branch master como pin. |
| Ref observada | `git ls-remote` retornou stable **b35605ace3ddf7c1a5d67a2eb553f034aef41d55**; master/HEAD **0480cb05fa188d37ae87e8f4fd8f1aea3711f7ee**. Refs são observação de2026-11-29, não pins móveis da receita. |
| Commit proposto | [Commit completo](https://code.videolan.org/videolan/x264/-/commit/b35605ace3ddf7c1a5d67a2eb553f034aef41d55), [API oficial](https://code.videolan.org/api/v4/projects/videolan%2Fx264/repository/commits/b35605ace3ddf7c1a5d67a2eb553f034aef41d55): created_at **2025-06-08T16:24:23.000+00:00**, título **i8mm & neon hpel_filter optimization**. Não alegar ser release nova/manutenção certificada. |
| Artefato exato | [Arquivo-fonte tar.gz por commit](https://code.videolan.org/videolan/x264/-/archive/b35605ace3ddf7c1a5d67a2eb553f034aef41d55/x264-b35605ace3ddf7c1a5d67a2eb553f034aef41d55.tar.gz). SHA-256 calculado e repetido: **cd71a7515b0e9a012e1ac9b1f8415bebcaf6fc97d4db32286642ac4c0fbe24f9**. Congelar URL+hash; mudança futura dos bytes de archive exige revisão, não atualizar checksum automaticamente. |
| Versão real da fonte | [Header exato](https://code.videolan.org/videolan/x264/-/blob/b35605ace3ddf7c1a5d67a2eb553f034aef41d55/x264.h): `X264_BUILD 165`. [version.sh](https://code.videolan.org/videolan/x264/-/blob/b35605ace3ddf7c1a5d67a2eb553f034aef41d55/version.sh) sem histórico Git em archive gera point version **0.165.x**, não revision r inventada. Registrar commit/hash no manifesto externo de proveniência mesmo se string do binário não o contiver. |
| Autenticação | [Endpoint de assinatura do commit](https://code.videolan.org/api/v4/projects/videolan%2Fx264/repository/commits/b35605ace3ddf7c1a5d67a2eb553f034aef41d55/signature) retornou404. Não foi estabelecida assinatura/fingerprint oficial verificável desse artefato. **HTTPS + commit + SHA-256 observados oferecem transporte identificado e integridade fixada, não assinatura criptográfica de autoria**; dois downloads do mesmo upstream não são âncoras independentes de confiança. |

**Política de origem explicitamente aprovada:** x264 pin oficial Git+archive SHA-256 com distinção de autenticidade, não prova PGP inexistente na pesquisa. No SI baixar com falha HTTP/pipe propagada, verificar SHA antes de extrair, objeto Git/HEAD/tree/conteúdo tracked conferidos sem stable móvel; tree não autentica autor. Se política futura exigir autoria assinada de toda fonte, este candidato não a satisfaz: reabrir/consultar usuário, sem chave/fallback fabricado.

### FFmpeg9.1: identidade oficial encontrada; PGP não executado

- [Release verification oficial](https://ffmpeg.org/download.html#release-verification) publica **FFmpeg release signing key <ffmpeg-devel@ffmpeg.org>**, RSA2048, fingerprint completo **FCF986EA15E6E293A5644F10B4322F04D67658D8**. [Chave oficial](https://ffmpeg.org/ffmpeg-devel.asc) acessível; identidade não inferida de keyserver/UID/short key ID.
- [Tar9.1](https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz) reconfirmado por hash streaming: **1a4d394ae63d190a526cd052eb4415c156b5c5e2df37efab41a7de0b8fde2433**, igual ao registro anterior. [Assinatura correspondente](https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz.asc) é o insumo da verificação futura; **não houve `gpg --verify`**, logo não registrar Good signature/PGP autenticado.
- Receita SI proposta: keyring isolado; inspecionar chave com `gpg --batch --with-colons --show-keys`, exigir fingerprint primário exato acima antes de importar. Verificar tar/hash e `gpg --batch --status-fd 1 --verify` com assinatura e tar exatos; exigir exit0 e `VALIDSIG` vinculada ao fingerprint primário pinado, rejeitando bad/expired/revoked/erro. UID textual ou `GOODSIG` sozinho não basta. A confiança inicial é fingerprint publicado pelo site oficial via TLS, não web-of-trust independente certificada nesta pesquisa.
- Chave de **tags Git** publicada na mesma página é outra, **DD1EC9E8DE085C629B3E1846B18E8928B3948D64**; não usá-la como chave do tar. Página também oferece assinaturas PQ e declara GnuPG incapaz de verificá-las atualmente: proposta usa a assinatura PGP tradicional, **sem alegar verificação PQ** nem adicionar Sequoia/toolchain novo.

### Go1.24.8 nativo: toolchain fixo e checksums oficiais

[JSON oficial de downloads](https://go.dev/dl/?mode=json&include=all) consultado em2026-11-29 para **go1.24.8**; checksums abaixo são **publicados pelo fornecedor**, não hashes calculados dos archives nesta passagem:

| Artefato oficial | Bytes publicados | SHA-256 oficial |
| --- | ---: | --- |
| [Linux ARM64](https://dl.google.com/go/go1.24.8.linux-arm64.tar.gz) | 74.938.272 | 38ac33b4cfa41e8a32132de7a87c6db49277ab5c0de1412512484db1ed77637e |
| [Linux AMD64](https://dl.google.com/go/go1.24.8.linux-amd64.tar.gz) | 78.694.215 | 6842c516ca66c89d648a7f1dbe28e28c47b61b59f8f06633eb2ceb1188e9251d |
| [Fonte Go](https://dl.google.com/go/go1.24.8.src.tar.gz) | 30.797.581 | b1ff32c5c4a50ddfa1a1cb78b60dd5a362aeb2184bb78f008b425b62095755fb |

**Receita alternativa recomendada, não substituição já aprovada do índice Go OCI:** builder Debian pinado + archive oficial **linux-arm64** verificado pelo checksum acima; execução nativa Linux ARM64 dentro Docker, não Go/macOS host, QEMU ou compilador de arquitetura adivinhada. `GOTOOLCHAIN=local`, versão exata go1.24.8, `GOOS=linux`, `GOARCH=arm64`, `CGO_ENABLED=0`, `GOWORK=off`; não autoatualizar toolchain. Go1.24.8 é paridade histórica da fonte MinIO, não declaração de suporte de segurança atual.

`GOPROXY=https://proxy.golang.org`, `GOSUMDB=sum.golang.org`, sem exclusões privadas/GONOSUMDB para essas dependências públicas. Download de módulos seguido de `go mod verify`; manifesto e checksums devem permanecer byte-idênticos antes/depois, e build com `-mod=readonly`. Fonte Go1.24.8 distingue **go.sum/checksum database** (hashes de módulos; sumdb usa registros autenticados) de **mod verify** (detecta cache modificado após download); este último isoladamente não autentica autores. Archive principal Go com SHA oficial via HTTPS tampouco equivale a PGP. Falha de checksum/sumdb/toolchain bloqueia SI, sem `GOSUMDB=off`, `go mod tidy` corretivo ou download de versão nova silencioso.

### MinIO: fonte e metadados exatos para receita própria

- [Archive oficial por commit](https://codeload.github.com/minio/minio/tar.gz/9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a): SHA-256 calculado **45521908307306e925c98d629e1c17d78c8b72b6ee242b1bfb1409f7d8ee5841**. Transporte upstream+checksum, **sem PGP/autoria autenticada alegada**.
- [Manifesto de módulos exato](https://raw.githubusercontent.com/minio/minio/9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a/go.mod) SHA-256 calculado **673f06144e90bc045f0a20050d2874c52e551be5bfbd70dff6e76b66da0db702**; [checksums exatos](https://raw.githubusercontent.com/minio/minio/9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a/go.sum) **86e062349c7abdce0465561bb409d410a95b00b0969ba05d5fb5f2e3550a5cd4**. Fonte declara go1.24.0/toolchain1.24.8, não obriga geração de código/tool installs para o build de arquivos já gerados.
- [Makefile real](https://github.com/minio/minio/blob/9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a/Makefile) e [gen-ldflags real](https://github.com/minio/minio/blob/9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a/buildscripts/gen-ldflags.go) lidos: helper consulta Git para commit/time e injeta GOPATH/GOROOT. **Archive sem .git não pode usar esse helper inalterado**; Makefile também contém tooling/lint externos não necessários à receita própria. Não executar Makefile inteiro nem inventar sucesso.
- Proposta determinística: build direto `go build -mod=readonly -trimpath -buildvcs=false -tags kqueue` com toolchain nativo fixo; ldflags explícitos baseados nos símbolos confirmados: `-s -w`, Version **2025-10-15T17:29:55Z**, CopyrightYear **2025**, ReleaseTag **RELEASE.2025-10-15T17-29-55Z**, CommitID completo acima, ShortCommitID **9e49d5e7a648**, GOPATH/GOROOT fixos do builder. Manifesto identifica **build próprio**, não binário oficial. Sem relógio atual, Git describe móvel, geração/tidy/tool-install ou `FROM minio/minio:latest`. Preservar fonte/notices/AGPL/COMPLIANCE e hashes de dependências; comparar dois builds limpos no SI, não prometer bit-identidade já obtida.

### Cadeia C nativa proposta: snapshot Debian exato, não apt móvel

Base candidata já documentada: Debian bookworm-slim índice **sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e**. Proposta **ARM64 nativa**, mesmo digest de base builder/runtime; nenhum pull executado. [Snapshot Debian](https://snapshot.debian.org/archive/debian/20261129T000000Z/dists/bookworm/Release), suite bookworm/main, timestamp **20261129T000000Z**, Release **12.15** (Date2026-07-11). [InRelease](https://snapshot.debian.org/archive/debian/20261129T000000Z/dists/bookworm/InRelease) com envelope PGP presente; **assinatura ainda não executada**.

[Índice Packages.gz ARM64](https://snapshot.debian.org/archive/debian/20261129T000000Z/dists/bookworm/main/binary-arm64/Packages.gz): **11.940.185 bytes** conforme Release, SHA-256 publicado no Release e calculado iguais: **aee1ed47a695b38ecc6283e3952e8c3e18682cf7b2558ec62460a95c6d0b193b**. Pacotes raiz abaixo são valores **lidos do índice**, não downloads de .deb autenticados:

| Pacote | Versão exata | SHA-256 .deb reportado no índice |
| --- | --- | --- |
| gcc-12 | 12.2.0-14+deb12u1 | d4f6bc31cefeb188eddc7e0f738f51c12f863cd03502935c388a9f305f558996 |
| binutils | 2.40-2 | 546129bb85470fa3b5398d7429cd87c5353ab47f37e9d5e28abc57e6923a24fa |
| libc6-dev | 2.36-9+deb12u14 | 8bc395bf2ee9939f1a6ae395f974cffdcf541d98f99adfe89ce7e4bef36d159e |
| make | 4.3-4.1 | 7ef5f5c0e3f909c811f941598107119af0a0554641b5cc590f584cea6a55d204 |
| pkgconf | 1.8.1-1 | e51f35ecd6a544e072c758f060c7724344b513869b6514d1a493fa14429777b0 |
| xz-utils | 5.4.1-1+deb12u1 | c75a1418753c03c3f8c544222381102da317bc42b251a12f46ad0227964a8830 |
| curl | 7.88.1-10+deb12u15 | 880d20cb636d2c36b2f57c58ab284b442a1680365b488d3e696c147c4d84ef25 |
| ca-certificates | 20230311+deb12u1 | 0d5f444f594e48c1e16a41d8fc628a09b24c658916a1274025c2330f2a802bed |
| gnupg | 2.2.40-1.1+deb12u2 | d3f860cf16da5d61875a324859045fd1f4a888ed0ddef55d7e9f977dd729a76e |
| debian-archive-keyring | 2023.3+deb12u2 | f699e2f88dca05212f2a452b58475f2993cb6993dfbafb1d0205a3291eb8b4b8 |

**Receita SI, não instalação agora:** fonte apt única no snapshot exato, raiz por versão acima, `--no-install-recommends`; compilador explícito `CC=gcc-12`, `AS=gcc-12`, binutils nativos. Usar confiança do keyring Debian da base pinada para verificar InRelease→hash de Packages→hash .deb, incluindo **fechamento transitivo** e alterações de pacotes-base. [Modelo apt-secure](https://manpages.debian.org/bookworm/apt/apt-secure.8.en.html) autentica o arquivo de índices, não assinaturas individuais de cada .deb. Registrar versões/URLs/hashes de todos os pacotes resolvidos e runtime ELF; reproduzir a mesma closure no segundo build. Snapshot+índice congelado define o universo, mas **closure instalada/runtime não foi resolvida ou testada agora**. Sem repositório rolling, upgrade irrestrito, trusted=yes, AllowUnauthenticated ou downgrade silencioso. Se snapshot antigo exigir exceção de Valid-Until, restrita à fonte congelada, mantendo assinatura/hash; não desligar verificação global. Incompatibilidade base/snapshot exige revisão explícita, não repo extra automático.

**x264/FFmpeg proposta de build:** prefixo fixo `/opt/media`; x264 `--prefix=/opt/media --enable-static --disable-cli --disable-opencl --bit-depth=8 --chroma-format=420`, build paralelo2, headers/lib estática/pkg-config próprios. Essas flags restringem **encoder de saída**, não matriz de entrada; desabilitar OpenCL evita dependência GPU implícita. [Configure x264 exato](https://code.videolan.org/videolan/x264/-/blob/b35605ace3ddf7c1a5d67a2eb553f034aef41d55/configure) confirma flags e ARM64 usando o compilador como assembler: **não precisa adicionar NASM/x86, Clang, gas-preprocessor ou desabilitar NEON no caminho nativo Linux ARM64**.

FFmpeg9.1 configure proposto: `--prefix=/opt/media --cc=gcc-12 --pkg-config=pkgconf --pkg-config-flags=--static --enable-gpl --enable-libx264 --disable-autodetect --enable-static --disable-shared --disable-doc --disable-ffplay --disable-network --disable-indevs --disable-outdevs --disable-x86asm`; `PKG_CONFIG_LIBDIR=/opt/media/lib/pkgconfig`, sem paths extras do host. Usar pkgconf explicitamente evita depender de um executável pkg-config não incluído nos pacotes raiz. Manter decoders/muxers/filtros internos necessários, AAC/mjpeg nativos e swscale/swresample; sem libx265/libvpx/libopus/zimg como novas dependências implícitas. Não selecionar zscale para SDR nem yadif para input interlaced rejeitado. Flags confirmadas na fonte9.1, **combinação não compilada**; GPL sem enable-nonfree. Estático aqui significa bibliotecas FFmpeg/x264, **não garantia de ELF totalmente estático/glibc embutida**; verificar loader/closure runtime.

Builds em paths fixos sob `/build`, `LC_ALL=C`, `TZ=UTC`, `SOURCE_DATE_EPOCH=1795132800` (2026-11-20T00:00:00Z, epoch determinístico da receita, **não timestamp de commit inferido**); `CFLAGS=-O2 -ffile-prefix-map=/build=. -fdebug-prefix-map=/build=.`, registrar flags finais adicionadas pelo configure. MinIO usa `GOROOT=/usr/local/go`, `GOPATH=/build/gopath`. Sem `-march=native` ou autodetecção de libs externas; registrar compiler/assembler/linker versões e configure/buildconf. Fonte de x264 por archive sem Git usa point version0.165.x deliberadamente, proveniência externa guarda pin completo. Binários ffmpeg/ffprobe e biblioteca x264, licenças/notices, fontes exatas e manifesto/SBOM acompanham imagem própria. SI deve verificar dois builds limpos, hashes e digest final, ARM64, encoders libx264/aac/mjpeg, decoders da matriz, scale/transpose/setsar/format, faststart, probe/decode/JPEG e interop MinIO. Ausência dessas execuções futuras **não é falta de pin de planejamento**; divergência/checagem de origem falha bloqueia SI e volta ao usuário.

### AMB-7: capacidade e estimativa — proposta exata selecionada por aprovação

**Fatos:** CRF23 não garante bitrate/bytes de output; `faststart` desloca dados no arquivo e não exige sempre outra cópia completa. Proposta reserva contingência de cópia completa mesmo assim, sem alegar alocação real inevitável. `total_size` de progress pode ser N/A; usar também stat do output e espaço disponível do filesystem real. [Node fs/statfs herdado25.6.0](https://nodejs.org/download/release/v25.6.0/docs/api/fs.html#fspromisesstatfspath-options) oferece `bavail`/`bsize`; não confundir blocos livres reservados ao root com disponibilidade do UID non-root. Capacidade real exige teste posterior host/container/UID; sem inferir de RAM.

**Estimador proposto, versão explícita para aprovação:** $I$ = bytes exatos do input; $D>0$ segundos; $W,H_v,f$ = geometria/FPS reais finitos, não quotas. $b_s$ = bitrate do stream de vídeo válido; se indisponível usar $8I/D$ (inclui áudio/padding e tende a superestimar). $a=128000$ bit/s com áudio normalizado, zero sem áudio. $M=64\,MiB$ é margem fixa de mux/metadata, não limite de vídeo.

$$
b_0=2\max(b_s,\;0{,}20\,W H_v f),\qquad
O_{encode,0}=\left\lceil1{,}02\frac{D(b_0+a)}8\right\rceil+M
$$

$$
O_{remux,0}=\lceil1{,}02I\rceil+M
$$

**0,20 bit/pixel/frame, fator2, margem2% e64MiB são heurísticas conservadoras propostas, não constantes oficiais nem limites matemáticos CRF/H.264.** Não assumem $O\le I$, não alteram CRF23/preset/qualidade nem adicionam VBV/maxrate/quota de duração/resolução/FPS. Se FPS/bitrate/geometria não forem utilizáveis, orçamento de estimativa é indeterminado: não inventar zero; realizar sondagem prevista/revisar capacidade antes de claim, sem nova rejeição permanente de formato por essa inferência.

**Reserva por dispositivo proposto:** $R=I+O+T+H$ é decomposição por papel; multiplicar cada cópia realmente coexistente no dispositivo certo. Scratch: input $I$ + output $O$ + contingência faststart $O$ + JPEG máximo2MiB. Storage: original $I$ + playback $O$ + contingência multipart/complete $I$ + JPEG; fixture cliente $I$ separada. Em um único filesystem, pior envelope inicial vazio **$4I+3O+4MiB$**, antes de demais serviços/headroom. Não afirma MinIO copiar sempre partes para outro original; contempla esse pico até medi-lo. Peak medido/etapas sem coexistência podem reduzir reserva posteriormente com evidência, não por pressuposto.

**Headroom candidato:** por dispositivo uma vez, $H_{host}=\max(5GiB,10\%F_{0})$ e $H_{VM}=\max(1GiB,10\%F_{0})$, com $F_0$ = disponibilidade medida ao iniciar a janela; nunca somar duas vezes H ou F entre mounts do mesmo dispositivo. Serviço/log/AOF/DB/build são envelopes separados medidos, não disco ilimitado escondido em H. São propostas de margem operacional, sem pré-alocação física e sem teto de objetos armazenados.

**Admission/re-reserva proposta:** medir disponibilidade atual e identidade real de cada dispositivo, reservar atomicamente **crescimento ainda não materializado** + reservas ativas não materializadas + H. Arquivos já existentes já reduziram F: não subtrair suas reservas integrais outra vez. Conservar contabilização persistente/lease/fence e reconciliar bytes alocados; snapshots APFS, named volumes/overlay e imagem sparse Docker podem consumir o mesmo host indiretamente. Não tratar device IDs host/Linux como números diretamente comparáveis; mapear origem/mount e dependência de armazenamento real no SI.

A cada progress e por timer1s mesmo sem progress, medir bytes escritos $S$, timestamp válido $t$ e F atual. $b_{obs}$ em bit/s de mídia é o máximo das amostras válidas $8\Delta S/\Delta t$ entre reports com $\Delta t>0$ e da média $8S/t$ com $t>0$; $r_{write}$ é bytes/s de relógio real medido pelo timer, não esse bitrate de mídia. Proposta atualizar monotonicamente $O(t)=\max(O_{anterior},O_0,\lceil1{,}02[S+2b_{obs}(D-t)/8]\rceil+M)$, usando $0\le t\le D$ e amostras válidas; sem timestamp válido conservar reserva/projeção anteriores e monitorar crescimento real, sem dividir por zero ou perder enforcement. Stat prevalece sobre progress N/A, nunca somar S outra vez à reserva total. Pedir extensão antecipada quando reserva restante ficar abaixo de $\max(64MiB,2r_{write}\cdot5s)$; próximo envelope cresce pelo maior entre64MiB e25% do O reservado, ou pela projeção se maior. Extensão inclui cópias/temporários futuros nos dispositivos envolvidos; não é quota de output.

Se não houver extensão segura, **pausar novas admissions**, cancelar processamento conforme TERM→KILL5s/close, marcar **failed com motivo recuperável de capacidade/resource-exhausted**, manter original e intenção/histórico duráveis, limpar só output parcial após close e conforme fence/lease. Reprocessamento somente após nova admission/capacidade; não ampliar automaticamente número de retries já aprovado. Não manter ready truncado, não apagar original/vencedor, não mudar para bitrate inferior nem rejeitar input por quota nova. Medição periódica não impede corrida com alocação externa/rajada/mux final: tratar ENOSPC/EIO/cancelamento explicitamente, inclusive entre último progress e finalização/upload. Watchdog120s/deadline max(600,20D) existentes continuam vigentes, sem pausa infinita de FFmpeg mascarada.

**Alternativas descartadas como recomendação:** $O=I$ ou40GB fixos não cobrem encode/duplicação; hard maxrate/output quota reduziria previsibilidade de qualidade e acrescentaria comportamento não autorizado. Estimativa dinâmica preserva CRF e fail seguro, mas não promete capacidade para qualquer mídia nem benchmark já satisfeito.

### Dois estágios e envelopes da proposta aprovada

| Estágio | Proposta concreta / motivo | Limite da evidência |
| --- | --- | --- |
| Desenvolvimento pequeno | Seleção de fixtures reais **5–30s, até64MiB**, incluindo remux/encode/corrupção; um job. **Disponibilidade VM inicial alvo≥3GiB**, mas exigir fórmula por dispositivo + crescimento dos serviços + H; 3GiB nunca substitui cálculo. Reservar envelope agregado inicial **1GiB** para crescimento não-mídia VM (AOF/DB/logs temporários), ajustado por medição. | Seleção de testes, **não nova quota de input da API**. Não gerar fixture, alocar espaço ou afirmar VM atual suficiente. Builds não competem com benchmark e têm seu próprio preflight. |
| Fixture10e9 futura no host | Override local opt-in já autorizado para data/scratch/fixtures, sem Desktop global; medir antes de gerar. Para remux $I=10e9$, $O_0=10.267.108.864$: mídia≈**70.801.326.592 bytes +4MiB** no pior envelope4I+3O, mais H/serviços/reservas. | Encode recalcula por bitrate/geometria/D e pode exigir muito mais; não impor10GB output nem dizer que fixture fronteira substitui workload representativo. Named volumes/builds continuam na VM e também podem consumir host. |

**df host readonly executado nesta passagem:** `df -k` no workspace e `/Users` retornou o mesmo **/dev/disk3s5**, Available **87.694.288 KiB =89.798.950.912 bytes ≈83,6318GiB**, mount Data. Isso é disponibilidade naquele instante, não compromisso/reserva APFS nem mount container operacional. Hhost candidato10%=**8.979.895.092 bytes arredondados para cima**. Exemplo remux mídia+H≈**79,785GB incluindo4MiB**, deixando≈**10,014GB antes de novos serviços/builds/reservas**; não declarar teste viável apenas por essa conta. 40GB/80GiB históricos não são budgets finais. Host filesystem compartilhado não pode receber três budgets de83,6GiB.

RAM Docker **12,54GB/4CPU** é informação fornecida pelo usuário nesta solicitação, **não reobservada nesta passagem**; registros anteriores de8,23GB em cache são históricos, não a memória atual. Nenhuma configuração global alterada. Propostas para o único stack local:

| Serviço | Cap memória candidato | CPU candidato | Rationale / não garantia |
| --- | ---: | ---: | --- |
| Worker | **2GiB já aprovado** | **2 já aprovado** | Concurrency1, threads2/filter1, não reduzir nem escalar. |
| API | **512MiB** | **0,5** | Control plane sem bytes; RSS benchmark≤baseline+100MiB continua critério adicional, não substituído pelo cap. |
| Redis | **256MiB** | **0,25** | Propor maxmemory **96MiB**, noeviction/AOF já decididos;160MiB restantes para overhead/COW/buffers, sem garantia de rewrite/retention caber. Medir INFO memory/persistence e OOM; outbox preservada, não evict jobs. |
| MinIO | **1GiB** | **1** | Multipart concorrência3 exige streams/backpressure; cap é hipótese de validação local, não promessa de10GB caber em RAM ou throughput suficiente. |

Soma desses quatro caps **3,75GiB/3,75CPU**, não soma do stack inteiro: DB/Mailpit/kernel/page-cache/gerador e outros containers continuam fora desse subtotal e precisam ser medidos;12,54GB não equivale a12,54GiB nem memória livre. CPU cap é teto, não reserva de núcleo. Envelopes/caps, maxmemory, intervalos/margens e falha recuperável são **propostas que exigem aprovação explícita antes de TD/contexto**; nenhum limit foi aplicado. Se o cap candidato provocar falha de aceite, medir e retornar ao usuário, não aumentar Desktop ou quota silenciosamente.

### Estado histórico da pesquisa e perguntas respondidas

- **Insumos factuais encontrados:** commit/API/artefato/hash x264, fingerprint oficial FFmpeg, Go oficial SHA por arquitetura, archive/manifestos MinIO, snapshot/versões/índice Debian e flags da fonte. Receita reproduzível é desenho documentado, **não build bit-reproduzível comprovado**.
- **Lacuna factual de autenticidade remanescente:** assinatura/fingerprint oficial verificável de x264 proposto **não estabelecida** (endpoint404 não demonstra ausência universal). Não alegar PGP de MinIO/Go; política pode aceitar transporte+integridade ou exigir outra cadeia. Se exigir assinatura de autor para toda fonte, a pesquisa atual não a satisfaz.
- Closure instalada/base/runtime ELF, assinaturas executadas, build ARM64/digests finais, mounts/UID/free real, pressão Redis/MinIO e benchmark são **gates de SI/entrega**, não pins fictícios nem bloqueios documentais por execução futura ausente. Especificar checagens obrigatórias/fail fechado é necessário; executá-las antes do SI não foi autorizado.
- **Pergunta1 — proveniência:** aprovar receita nativa ARM64/pins pesquisados, PGP FFmpeg e cadeia apt assinada obrigatórias no SI, aceitando x264/MinIO/Go oficial por HTTPS+commit quando aplicável+SHA fixo **sem chamar isso autoria PGP**, ou exigir assinatura de autor de todas as fontes e manter essa lacuna aberta?
- **Pergunta2 — recursos:** aprovar estimador/reserva dinâmica/falha recuperável sem quota nova, H e estágios propostos, API512MiB/Redis256MiB(maxmemory96MiB)/MinIO1GiB e CPUs candidatos, mantendo worker2CPU/2GiB e benchmark10GB, ou ajustar valores/política?

**Desfecho vigente2026-11-29:** ambas as perguntas receberam aprovação explícita do usuário nesta continuação: receita nativa/pins/fontes oficiais+hash com limites de autenticidade, PGP FFmpeg e apt autenticada obrigatórios nos SIs; estimador/reserva dinâmica/falha recuperável/estágios/H/envelopes da proposta exata. API512MiB/Redis256MiB(maxmemory96MiB)/MinIO1GiB/worker2CPU2GiB, CPUs e demais valores da proposta selecionados, não aplicados nem atribuídos ao enunciado. Resolução documental de AMB-7/OQ-2 materializada nos TDs/contexto, **veredito somente pela validação sequencial**. Readers emulados diretamente, sem despacho externo. Gate C ainda aguarda specs/build do plano/revisão; nenhum plano/SI gerado, nenhuma implementação ou prova runtime executada. Stamps serão refreshed após escritas reais, com nota de regeneração explícita acima.
