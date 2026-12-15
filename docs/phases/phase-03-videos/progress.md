# phase-03-videos — Progress

**Status:** concluído por declaração do responsável; sem resultados de execução arquivados.

## Revalidação após review — tipagem e worker — 2026-12-14

**Resultado deste reparo:** typecheck, testes completos, lint, build Nest, imagem runtime e processamento real do worker aprovados no cenário autorizado. A API foi executada com `npm run start:prod`, após autorização explícita: seu startup padrão `npm run start` falhou por limite de heap durante a compilação no container de 512 MiB. O startup padrão da API permanece uma tarefa separada; este registro não certifica esse comando, a fase inteira, browser, 10GB ou crash recovery.

**Revisão executada:** branch `feature/video-worker-typing`, checkout compartilhado sem worktree, HEAD `df8f9f96e4a8c1df61d5d57d99650eaaef2e2202`, com alterações não commitadas. SHA-256 do patch `git diff -- nestjs-project`: `284e2006f77f74833fb5a4b507877960a759c69d59ffcce71bd3cf9ea6bbc4d5`, idêntico antes/depois do full final e da checagem de lint sem mutação. Os resultados pertencem a HEAD + esse patch, não a um novo commit. Durante essa revalidação, não houve commit, push, PR ou reenvio.

**Isolamento:** projeto Compose exclusivo `streamtube-worker-review-20261214`, banco `streamtube_test_phase03_preflight_20261129` e bucket `streamtube-test`. O usuário autorizou previamente os diretórios descartáveis `$HOME/streamtube-worker-review-20261214/minio`, `/scratch` e `/fixtures` sob essa mesma raiz. Binds existentes e 430 volumes Docker foram inventariados somente em leitura, incluindo volumes sem rótulos; não foram reutilizados, migrados ou excluídos dados anteriores. `.env` de teste ignorado pelo Git. API ociosa e worker parado durante os executores; Node/npm/Jest/tsc somente em containers, testes e migrations serializados.

**Ambiente medido:** Linux ARM64 nos containers, Node 25.6.0, npm 11.8.0, TypeScript 5.9.3, Nest 11.1.16, TypeORM 0.3.28, Jest 30.3.0, ts-jest 29.4.6, AWS S3 SDK 3.1180.0, BullMQ 6.7.10, ioredis 5.11.1 e Redis 7.4.12. Worker/executor com UID 1000, 2 CPU e 2 GiB; worker com 128 PIDs. FFmpeg/ffprobe `5.1.9-0+deb12u1`, prlimit/util-linux 2.38.1. Hosts internos `db`, `redis`, `minio`. Context7 não tinha todas as versões exatas consultadas; discrepâncias foram registradas e as APIs relevantes conferidas no código instalado, sem atualizar dependências.

### Correções e falhas preservadas

O baseline reproduziu 19 diagnósticos TypeScript e os três bloqueios de build previstos em `docs/plano-correcao-tipagem-video-worker.md` (plano local, não incluído nestes commits). Lookup do runtime passou a ser explicitamente tipado, preservando a referência opcional usada por sinais; regressões exercitam sinais durante startup/runtime em contexto Nest real. Doubles de mídia/storage e spies das transações mantêm contratos, overloads e transações PostgreSQL reais, inclusive a compilação do protótipo.

Foram corrigidas falhas observadas dos testes: fechamento de contexto Nest após initializationPromise rejeitada, EOF do FakeResponse sem relaxar `close`, respostas one-shot que vazavam entre testes e fechamento de permit com ownership incerta. A ampliação de conformidade de lint foi autorizada: 2.894 erros iniciais, dos quais 2.535 de formatação, exigiram um lote mecânico e correções tipadas/controle de cleanup. O diff backend final contém 99 arquivos, em grande parte por formatação; não houve waiver, exclusão de suítes, alteração de strictness, dependências, schema/migrations, limites ou ativação dos protótipos avançados.

O primeiro smoke real completou o upload, mas ficou `processing`, com fence/attempt zero; o primeiro shutdown retornou 143 e não é evidência de encerramento normal. A investigação reproduziu a causa no produtor BullMQ: `skipWaitingForReady: true` combinada com `enableOfflineQueue: false` fazia INFO preceder readiness e rejeitava a inicialização com `Stream isn't writeable and enableOfflineQueue options is false`. Após autorização adicional, somente a opção de skip foi removida, preservando os timeouts, fila e contratos; integração agora cria o produtor por `service.start()`, publica e verifica seu próprio job, sem depender exclusivamente de uma Queue previamente pronta injetada por `attach()`.

| Execução | Resultado observado | Evidência |
| --- | --- | --- |
| Baseline tsc | Exit 2; 19 diagnósticos | `baseline-tsc.log` |
| Lint inicial | Falha por heap no container da API; 2.894 erros na execução de 2 GiB | Logs iniciais de lint e `full-first.log` |
| Full anteriores | Falhas preservadas; depois 83 suítes/917 testes + 5 suítes/96 E2E aprovados, antes da correção BullMQ | `full-first.log`, `full-second.log`, `full-final.log` |
| Startup padrão da API | Falhou por heap na compilação; `dist` reconstruído antes do startup compilado autorizado | `runtime-bootstrap.log`, `runtime-api-rebuild.log` |
| Primeiro smoke | Timeout em processing, sem consumo; dados preservados | `runtime-smoke.log`, `runtime-stalled-db.txt`, `runtime-stalled-queue.json` |
| Readiness RED | Nova integração falhou pelo erro de INFO/readiness; runner exit 1, sem OOM. Executor próprio foi parado após confirmar a falha porque a conexão rejeitada permaneceu aberta | `producer-readiness-red.log` |
| Readiness GREEN e regressões finais | Exit 0; 4 suítes/22 testes; lint dos dois arquivos exit 0 | `producer-green.log` |
| Full final no patch identificado | 83 suítes/918 testes: 59 suítes unitárias e 24 de integração; E2E separado: 5 suítes/96 testes; todos aprovados | `full-producer-final.log` |
| Gates agregados finais | `full=0 e2e=0 tsc=0 lint=0 build=0`; executor exit 0, OOM false | `full-producer-final.log` |
| Lint final sem `--fix` | Exit 0; 237 arquivos, zero erros/avisos | `lint-producer-final.json` |
| Build da imagem runtime final | Exit 0 | `worker-producer-image-build.log` |

A contagem de casos unitários/integração é agregada pelo Jest padrão; a separação acima é de arquivos de suítes, extraída dos PASS do log, não uma contagem inventada de casos por camada. A suíte futura do registry não foi executada como produção; permaneceu incluída no typecheck, com sua execução opt-in e dependência de schema futuro preservadas.

### Comandos e comprovação operacional

Os comandos abaixo foram executados na raiz do checkout; `environment.sh` configura exclusivamente o ambiente descartável. O full existente executa migrations/discovery, `npm test -- --runInBand`, `npm run test:e2e -- --runInBand`, `npx tsc --noEmit`, `npm run lint` e `npm run build`. O lint sem mutação foi executado em container de 2 GiB, sem alterar o limite da API:

```bash
source "$HOME/.copilot/session-state/78bd6550-fe08-48eb-9fe1-21e262ad4b3d/files/review/environment.sh"
bash nestjs-project/docker/run-phase03-tests.sh command npm test -- --runInBand --testPathPatterns='^/home/node/app/src/processing/processing-queue.integration-spec.ts$'
bash nestjs-project/docker/run-phase03-tests.sh full
docker run --rm --cpus=2 --memory=2g --user 1000:1000 --workdir /home/node/app \
  --mount "type=bind,source=$PWD/nestjs-project,target=/home/node/app" \
  --entrypoint /bin/sh nestjs-project-nestjs-api \
  -c 'npx --no-install eslint "{src,apps,libs,test}/**/*.ts" --format json'
docker compose -f nestjs-project/compose.yaml build video-worker
export NESTJS_API_COMMAND='npm run start:prod'
docker compose -f nestjs-project/compose.yaml up -d db mailpit minio redis nestjs-api video-worker
REVIEW_RUNTIME_EVIDENCE_DIR="$REVIEW_EVIDENCE_DIR/runtime-producer-final" \
  bash "$REVIEW_EVIDENCE_DIR/runtime-smoke.sh"
docker compose -f nestjs-project/compose.yaml stop video-worker
```

O comando da integração acima foi o RED antes da remoção da opção; o GREEN final executou também `processing-queue|worker-runtime|outbox-dispatcher`. API compilada serviu o contrato HTTP real, sem segundo servidor por `exec`, mantendo 0,5 CPU/512 MiB e `OOMKilled=false`.

**Imagem efetivamente executada:** `sha256:d4251888866a1ca28cadb26a6a0d6cbfa10b7addcde2bb45feff9667462a1ae3`, construída pela receita `Dockerfile.runtime` selecionada no Compose. Bootstrap Running/PID 2040, zero reinícios, UID 1000, 2 CPU/2 GiB/128 PIDs e zero eventos OOM. Running sozinho não foi usado como prova de consumo.

**Smoke novo, sem seed:** registro 201, confirmação de email 204, login 200, upload-session 201 (`draft`, uma parte), assinatura 200, PUT de bytes direto ao MinIO 200 e completion 202. Vídeo `8b7f4f7b-9215-4236-8c30-176eadd53591` chegou a `ready` em 17 segundos; duração 1 s, metadata presente, playback/thumbnail persistidos, fence 1, execution_attempts 1 e outbox terminal em `2026-12-15 00:30:49.307579+00`. Job `video-8b7f4f7b-9215-4236-8c30-176eadd53591-g1` encontrado pela API pública BullMQ, `completed`, attemptsMade 1; mantido para evidência.

GET e HEAD autenticados de stream/download/thumbnail retornaram 307; storage retornou 200 com bytes reais. Playback MP4 H264/yuv420p validado por ffprobe e decodificado por FFmpeg; JPEG decodificável; download idêntico ao stream e com Content-Disposition attachment. Range retornou 206, exatamente 128 bytes, `Content-Range: bytes 0-127/28088`.

| Arquivo | Bytes | SHA-256 |
| --- | --- | --- |
| Fixture original `review-smoke.mp4` | 31.183 | `bade1725892b0ce8a82fb7906eb22f2c02b18f0abf5aaa4002ad134d7558dbd8` |
| Playback/stream/download | 28.088 | `f4efd3cbb59b823eb27275690deab69e525601a47afe4d0486b79833d0d3cd93` |
| Thumbnail JPEG | 8.588 | `5e2d5a656efe0cd85b66db9f9eb0edab7fc13f063a33105561db4b48864406ff` |

**Shutdown final:** `stop video-worker` exit 0; 1 segundo; container exit 0, OOM false, Running false, PID 0 e zero reinícios. `docker top` confirmou container sem processos em execução; a coleta anterior não continha FFmpeg residual. Esse resultado substitui somente a tentativa falha deste reparo, não registros históricos.

Após a coleta, os demais serviços somente desse projeto Compose foram parados, com exit 0 e nenhum container próprio ainda Running. Diretórios, volumes e dados de validação foram preservados; arquivos temporários de login, confirmação por email e URLs assinadas foram removidos por nome, sem limpeza global.

**Local das evidências:** `$HOME/.copilot/session-state/78bd6550-fe08-48eb-9fe1-21e262ad4b3d/files/review/`; execução operacional final em `runtime-producer-final/` (`smoke.log`, `runtime-db.txt`, `runtime-queue.json`, `playback-probe.json`, `inspect-start.txt`, `inspect-shutdown.txt`, versões, logs e bytes). Patch/hashes finais em `code-producer-final.patch`, `code-producer-before-full.sha256` e `code-producer-after-full.sha256`. Respostas de autenticação/URLs assinadas são temporárias privadas e não entram no Git nem neste documento. Horário local 2026-12-14, com logs dos containers em UTC 2026-12-15.

**Limites preservados:** sem nova certificação do startup padrão da API, OpenAPI atualizado, harness integrado/browser/10GB, quota total/reserva durável de processamento ou recovery conclusivo de completion ambíguo. Avisos de audit de dependências no build não foram tratados como auditoria de segurança nem resolvidos por troca de versões. Não recalcular os SIs/aceites históricos abaixo nem transformar este smoke pequeno em aceite de toda a fase.

## Encerramento declarado pelo responsável — 2026-12-03

Após a publicação do ajuste operacional da API, o responsável informou ter realizado manualmente as execuções e comprovações e solicitou considerá-las feitas, esclarecendo que não salvou os resultados. As pendências de execução são consideradas encerradas por essa declaração, não por nova execução ou auditoria do assistente. O último commit publicado nesta conversa foi `aead7c0c93252a9cc246c8ff339fa06a86d4951b`; não foi informado o SHA exato efetivamente executado.

Não foram fornecidos comandos, códigos de saída, contagens, logs, hashes de arquivos, configuração do ambiente ou resultados individualizados. Não atribuir a essa declaração números históricos de testes, um novo veredito documental `clean`, criação de harnesses ausentes ou resolução das limitações técnicas conhecidas. A DoD foi declarada atendida pelo responsável, sem comprovação arquivada para verificação independente.

Este registro prevalece sobre as menções de execução pendente abaixo, preservadas como histórico do trabalho do assistente. Contagens antigas de SIs aceitos e evidências históricas não foram recalculadas nem transformadas em resultados novos.

## Histórico anterior à declaração de encerramento

**Ajuste operacional2026-12-03 — fonte somente:** Compose passa a iniciar a API com `npm run start` por padrão, sem alterar Dockerfile.dev, limites, dependências ou migrations. Manutenção/preparação de testes exige `NESTJS_API_COMMAND='tail -f /dev/null'` e seleção explícita sem worker. Instruções de startup atualizadas; nenhuma execução, teste, build, migration ou comprovação runtime nesta alteração, conforme solicitado pelo usuário. Aceites/DoD e evidências históricas abaixo permanecem inalterados.
**Revisão vigente2026-12-03 — mínimo DESAFIO:** fluxo principal implementado em fonte e pronto para validação, **não plano finalizado/aceito**. Este adendo prevalece sobre checkpoints/estados conflitantes abaixo, preservados como histórico. SI-03.13–16 têm fonte presente/validação pendente; SI-03.17 segue aberto, inclusive harnesses integrado/browser/10GB. Worker lean selecionado no Compose/Dockerfile.runtime/bootstrapWorker; só o protótipo avançado permanece desabilitado. Gate mínimo e [checklist único com comandos](../../plano-execucao-desafio-fase-03.md#checklist-exato-de-validação-pendente--executar-somente-depois) substituem extras futuros antigos, sem dispensar full/E2E/tsc/lint/build/bootstrap/mídia/10GB/stream-download reais. Completion freeze/crash+HEAD ausente pode reter503, reconciliador não automático; sem promessa de recovery completo. Nenhum comando/runtime/teste/Git nesta passagem documental;383/383+52/52 são baseline histórico, não nova execução. Sem novo clean/freshness/aceite;1/6 ativos e5/24 históricos preservados.

**Relocação do registry — fechamento em fonte2026-12-03:** a busca exata do arquivo antigo integration-spec retornou ausente; apenas a suíte futura prototype-test foi preservada, com config/script opt-in e regex padrão/integration inalterados. Fecha o blocker de remoção do checkpoint anterior, **não comprova discovery/Jest verde**. [Adendo e histórico da falha de edição](si-03.15-evidence.md#correção-delimitada-do-blocker-de-descoberta). Diagnósticos editor não são runtime.

**Checkpoint anterior de edição2026-12-03 (supersedido somente quanto à relocação):** a cópia/config/script existiam, mas tentativas anteriores de remoção não haviam confirmado ausência. Esse impedimento foi posteriormente encerrado pela busca de fonte acima; nenhum resultado de teste antigo foi reclassificado.
**Checkpoint vigente2026-12-03 — mínimo DESAFIO, offline:** composição padrão agora usa LeanMediaModule/processador lean com schema existente; protótipos avançados preservados, mas fora dessa composição, e processing_binding NÃO mapeado. Supersede somente as alegações históricas de worker padrão desabilitado/MediaProcessor ausente/entity global à frente do schema abaixo. Suíte futura do registry isolada pelo sufixo específico prototype-test e config/script opt-in guardados; descoberta padrão/integration inalterada, sem exclusão ampla/skip de testes de produção. Testes do bootstrap verificam boundary Nest lean, sucesso/erro e ownership, não rejeição padrão por provider ausente. Usuário adiou todas as validações: nenhum comando/runtime/teste/build/SQL/Git nesta correção; sem novo aceite/DoD. [Evidência vigente](si-03.15-evidence.md#estado-vigente--mínimo-desafio-2026-12-03).
**Checkpoint2026-12-01 — continuação até finalizar autorizada:** integração offline adicional presente (caps locais, registry privado, transporte worker-owned e pipeline em fonte), mas **plano não finalizado**. Delegações de integração/harness/estimador interrompidas por falhas de rede; arquivos parciais preservados, sem presumir conclusão. WorkerMediaModule recusa ativação; Td12ProcessingEnvelope ainda recusa estimativa somente por HEAD, pois o encode exige probe confiável. Coluna processing-binding requer migration gerada por CLI ainda não executada; pin autenticado do fornecedor prlimit e qualificação nativa pendentes. Não houve runtime, tsc/lint/build/testes/browser/10GB nem novos aceites. Continuação exige concluir staging/probe→admission/pipeline e restaurar execução para gates finais; autorização contínua não dispensa esses bloqueios.
**SIs históricos:** 5/24 completed (ledger preservado)
**Pacotes ativos:** 1/6 completed; SI-03.13–16 implementados em fonte/validação pendente; SI-03.17 aberto. Estados detalhados abaixo são checkpoints históricos, não novo aceite.

**Execution mode:** contínuo, autorizado pelo usuário (“pode seguir o plano até finalizar”). Revisão2026-11-30 já aprovada; afetados por incremento e full obrigatório ao fechar, sem confirmação ordinária entre SIs; interromper por bloqueio material.

## Revisão anterior — 2026-11-30 e checkpoints seguintes (histórico supersedido pelo adendo2026-12-03)

**Contagens separadas:**5/24 é exclusivamente histórico aceito. **Pacotes ativos:1/6 aceito — SI-03.12**, código implementado e revisão Looks-good sem blockers. Bloqueio histórico de verificação SI-03.4.2 fechado pela nova execução/revisão de criação; não acrescenta sexto aceite histórico nem conclui o antigo SI-03.6. Nenhum teste executado nesta edição documental, resultados antigos não reclassificados.

O [plano vigente](phase-03-videos.md) substitui a fila futura03.4.3–11 sem apagar histórico. OQ-5 **selecionada**: Debian FFmpeg7:5.1.9-0+deb12u1 ARM64,Node25.6.0-slim Bookworm/digest e snapshot/pins no [cache](library-refs.md); índices autenticados/simulação/hash DEB não são instalação/smoke. [Validação](validation.md) registra nova revisão após freshness real; clean original e dirty1 intermediário preservados. Runtime SI-03.15/browser/10GB/DoD final pendentes. Próximo pacote SI-03.13, sem execução nesta tarefa.

### SI-03.12 — Runner, título obrigatório e baseline

- **Status:** completed — aceito após revisão Looks-good, sem blockers.
- **Tests:** evidência existente aceita:203/203 afetados;único full40suítes383/383+E2E3suítes52/52;tsc/lint/build exit0. Inspect/cgroup2CPU/2GiB/UID1000,API0,5CPU/512MiB inalterada; sem mudar Argon2/assertions/timeouts. [Evidências](si-03.12-evidence.md). Nada reexecutado nesta edição.
- **Observations:** título explícito trim1–255 entidade/draft/criação/store/status/DTO e migration aditiva1796068713423,backfill legado+UUID seguro,seis anteriores intactas; metadata OpenAPI DTO compilado validada. HTTP/ValidationPipe/schema exportado com rota ficam SI-03.13. Full364/369 anterior preservado como falha; nova verificação fecha bloqueio SI-03.4.2/B01 no escopo criação, sem aceitar HTTP ou outro SI histórico. Segurança registrada:principal READONLY0tabelas,descartável7migrations0reservas0vídeos,API tail,sem resíduos/10GB/commit.

### SI-03.13 — Upload HTTP direto e rascunho

- **Status:** in_progress — não aceito/não completo; bloqueio de execução Docker.
- **Retomada2026-12-01:** overlay do executor medido100%/0KiB disponíveis; probe novo sem rede/mounts ficou created/PID0, removido por identidade própria. Executor tardio de tooling continua running; stop e única escalada kill retornaram255, sem encerramento confirmado. Nenhum teste/gate novo aprovado. Inspect+cgroup2CPU/2GiB/UID1000 confirmado; API tail0.5CPU/512MiB intacta. READONLY principal0tabelas,descartável7migrations/0reservas/0vídeos. DTO/migration do usuário relidos e não editados. Requer recuperação operacional/capacidade e reconciliação do executor antes de qualquer novo runner; sem prune/volumedelete/restart global.
- **Tests:** RED comportamental comprovado:5 títulos inválidos esperavam400/receberam404 antes das rotas. Tentativa HTTP posterior falhou no hook bootstrap5000ms; sem GREEN. Novas verificações pararam no preflight Docker de volume read-only antes de criar executor; typecheck via API também ficou preso sem resultado. Nenhum timeout/assertion/auth/cap alterado; nenhuma suíte full reexecutada. [Evidência](si-03.13-evidence.md).
- **Observations:** implementação parcial create/title/sign/list/renew/resume/abort/status, DTOs/OpenAPI fonte, opt-in AppModule com mount explícito medido e overlay existente-only separado. Spec upload adotado para revisão ativa. Pendentes execução afetados/integração, tsc/lint/build/exportação OpenAPI/revisão; aborto com URLs emitidas retém reserva e503 por falta de prova externa de quiescência. Não avançar SI-03.14.

### SI-03.14 — Completion, outbox, fila e contexto worker

- **Incremento offline2026-12-01 — reconciliação básica de sucesso remoto, NÃO verificada:** store possui claim completing/draft/manifesto/geração/tamanho + lease lógica expirada, SKIP LOCKED/LIMIT1/token60s; reconciliador até10 sessões distintas/ciclo/sem overlap, heartbeat15s joined antes do finish existente, polling serial30s somente por run explícito. HEAD identidade/size/metadata exatos + ETag opaco não vazio permite completed+processing+uma outbox; ausente/ambíguo/divergente mantém intenção/manifesto/draft/reserva, sem Complete/abort/delete/release ou falsa quiescência por expiry. Testes iniciais escritos antes do código, complementares na revisão; todos **NÃO executados**. Módulo injetável separado sem HTTP/Auth/hooks, não importado na API/worker; **automação runtime continua desabilitada até composição/ownership/validação**. Fecha apenas lost-ACK SUCCESS em fonte; **freeze-before-send/HEAD ausente e Finding1 continuam blockers**. Diagnósticos editor6TS sem erros reportados não são compile. Zero terminal/runtime/SQL/Git/migrations; planos superiores preservados;1/6/não aceito. [Código, testes e limites atuais](si-03.14-evidence.md#reconciliação-básica-de-completion--2026-12-01-fonte-somente). Afirmações abaixo de reconciler ausente descrevem o checkpoint anterior, supersedido apenas neste recorte de fonte.
- **Revisão independente2026-12-01: Needs-work.** Findings2–5 receberam correções em fonte **não verificadas**: Redis transitório preserva consumer/reparo com restart serial30s; retry TOCTOU até3 reinspeções de identidade; preflight durável não consumidor valida binding/reconcilia exhausted antes de permit e claim revalida/incrementa sob lock; ownership/watchdog/handlers cobrem startup parcial e tentativas de teardown limitadas. Finding1 **continua blocker**: somente erro adapter explicitamente pre-send permite unfreeze fenced; freeze→crash e send ambíguo continuam retidos503, sem falso quiescence. Heartbeat completion15s com token vivo/join antes de finish e limites SQL locais acrescentados em fonte; sweeper/reconciliação conclusiva ausentes. Novos testes escritos primeiro e **NÃO executados** pela autorização offline; diagnósticos editor não são compile. Zero terminal/runtime/SQL/migration; DTO protegido/plano superior preservados; nenhuma aceitação/avanço SI15. [Correções, arquivos e limites](si-03.14-evidence.md#correções-da-revisão-independente--2026-12-01--fonte-somente).
- **Status:** in_progress — core completion→outbox + dispatcher/transporte/stores de execução/contexto worker fail-closed implementados em fonte offline; não aceito/não completo. Aprovação explícita do usuário em2026-12-01 permite continuar implementação com Docker indisponível e adiar TODA execução runtime, inclusive RED, afetados/full/tsc/lint/build/migrations. Não transforma SI-03.13 em aceito nem altera1/6.
- **Tests:** completion anterior e testes iniciais contrato/dispatcher/stores/serviço/worker/lifecycle escritos antes das respectivas implementações; cobertura adicional heartbeat/transporte acrescentada depois dos helpers, sem RED observado. Todos **NÃO executados**; sem RED/GREEN. Diagnósticos editor14TS anteriores +22TS novos sem erro reportado não são tsc/lint/build nem prova DI/SQL/SDK. [Evidência offline](si-03.14-evidence.md).
- **Observations:** claims SKIP LOCKED/lease60/heartbeat15, ciclos finitos10/reconcile30, jobId determinístico/payloadv1/BullMQ fail-fast/reparo inclusive dispatched e retry terminal sem apagar história. Store videos mantém orçamento durável≤5/fence/backoff5s/jitter0,5. Serviço agora exige preflight durável→admission→claim revalidado; consumer somente no contexto separado. **Entrypoint padrão e composição ausente recusam antes de DB/Redis**; nenhum noop/ready falso, consumer na API ou serviço Compose funcional. Admission física/binding ao fence/media commit/cancelamento real/caps ainda não implementados. Context7 TypeORM0.3.28 exata; BullMQ6.7.10/Nest11.1.16 retornaram current, discrepância registrada e APIs locais consultadas sem execução. Heartbeat completion agora em fonte/não qualificado; reconciler e crash ambiguity permanecem blockers. Runtime/full/tsc/lint/build/E2E202 e nova revisão pós-correções pendentes. SI-03.15–17 futuros;1/6 permanece. [Detalhes e limites](si-03.14-evidence.md).

### SI-03.15 — Mídia empacotada, encode único e JPEG

- **Correção mínima2026-12-03 — fonte NÃO verificada:** suíte PostgreSQL futura preservada/renomeada para [prototype-test](../../../nestjs-project/src/videos/processing-writer-registry.service.prototype-test.ts), fora dos regex padrão/integration sem alterá-los. Script test:prototype:processing-registry/config exclusivos exigem ALLOW_PROCESSING_REGISTRY_PROTOTYPE=1, NODE_ENV=test e DB_NAME=DB_DATABASE com prefixo streamtube_test_; beforeAll falha claramente sem processing_binding antes de cleanup, nunca cria schema/skip. Migration CLI futura/constraints/mapeamento privado continuam pré-requisitos somente desse protótipo. Testes worker-main cobrem bootstrap lean com Nest/context/runtime simulados, sucesso/erro/cleanup; guarda de composição ausente só no helper. Zero comandos/runtime/Docker/Node/SQL/testes/build/install/Git, migrations/DTO/deps/lock/código de produção intactos. Validações adiadas, sem aceite/DoD;1/6 e5/24 preservados. [Detalhes e supersessão do estado antigo](si-03.15-evidence.md#estado-vigente--mínimo-desafio-2026-12-03).

- **Batch4 transporte worker-owned SOURCE OFFLINE2026-12-01 — fonte parcial/NÃO verificada/NÃO integrada:** handler HTTP/HTTPS próprio com S3 privado maxAttempts1, pools exclusivos e correlação AsyncLocalStorage por comando exato armado antes do send; nenhuma dependência transitive importada/global patch/private SDK field. Body estático≤64MiB, resposta backpressure≤1MiB, erros sanitizados; SDK settle somente sela aquisição, observer exige request.close e response.close ou request failure+close, não abort/destroy/finish/socket-close. Cancel pós-headers/resposta tardia e close worker aguardam transport real; pool keepalive pode continuar sem writer, sem inferir remoção remota. Missing instrumentation rejeita unknown, slot retido até closes; port sender aditivo permite uploader usar mesmo par sender/observe, ainda sem permit adapter/MediaProcessor/wiring. Testes fonte iniciais escritos primeiro + complementos revisão, TODOS NÃO executados (SDK real/kernel fakes; concorrência2/pool/late acquisition/cancel/ordens close). Context7 AWS3.1180.0→current/Node25.6.0→25.6.1 GAP, locais S3 3.1180.0/Smithy4.14.2/typesNode22.19.15 lidos. Zero terminal/runtime/SQL/Git/deps/DTO/migrations/media/Compose/plano superior; clientes API intactos. Registry schema NÃO migrado/register disabled e worker disabled preservados, runtime/revisão independente/DoD pendentes, Needs-work/1/6+5/24 sem aceite. [Código, testes e limites exatos](si-03.15-evidence.md#batch4--transporte-worker-owned-source-offline2026-12-01).

- **Batch3 registry SOURCE OFFLINE2026-12-01 — fonte/NÃO deployable/NÃO aceita:** entity ResourceReservation recebe processing_binding JSONB privado nullable/select:false/version1/MAX32768; sem migration manual/histórica alterada. Validador fechado limitado + store videos-owned stage com NOVAS reservas dedicadas/full envelope conservador antes de source/probe/claim, remeasurement aliases/ledger total retido, locks devices sorted (mesma chave admission)→video→outbox→reservas sorted, SQL2s/5s/fences/leases rechecados. Register preIO roles fixos/caps/paths/keys/MIME/metadata, source pré-claim, bindExecution exato one-way, UploadId-before-parts, observações explícitas uncertain/settled/close/complete, heartbeat vivo com avanço fences; sem release/shrink/rebind/ready/proof desserializado. Concurrency1/um JPEG remoto, primary+fallback locais continuam alocados, faststart mesmo produtor playback/contabilidade2O. Testes unit/DI/DB fonte escritos primeiro (suplementares na revisão), TODOS NÃO executados; Context7 TypeORM0.3.28 exato. **BLOCKER:** entity/schema deliberadamente fora de sync; gerar CLI migration aditiva, revisar/aplicar/up-down-reapply/schema/DB/DoD antes de deploy, sem synchronize. Módulo opt-in inerte/register recusa, não importado API/worker; nenhum runtime habilitado. Full envelope exige O justificado antes de probe; top-up dinâmico não implementado. Permits/receipt preclaim trusted binding/transport observer/MediaProcessor/ownership/requalificação/runtime/revisão ainda pendentes; ledger retido, Needs-work,1/6+5/24 intactos. Zero terminal/Docker/Node/npm/SQL/build/test/install/mídia/cleanup/Git; DTO/migrations/deps/upperplan/media batches preservados. [Contrato, protocolo, testes e blocker](si-03.15-evidence.md#batch3--registry-durável-source-offline2026-12-01). Menções históricas abaixo a registry ausente estão supersedidas somente pela fonte desabilitada, não por persistência deployable.

- **Batches1–2 offline2026-12-01 — fonte implementada/NÃO verificada:** corrigido spread de encode por deriveCommand trusted emitido/autenticado, timeout somente menor e argv/cap preservados. Regressão compõe source issuer+LocalMediaFiles+MediaCore+MediaProcess reais com kernel/spawn/SDK/DB simulados; não mídia runtime. normalize exige alocação MP4/JPEG explícita; writers usam /usr/bin/prlimit com soft:hard iguais antes de FFmpeg shellfalse, sem fallback uncapped, mantendo CRF23/codecs/protocolos/deadlines/TERM→KILL/close ownership e qualificação completa. Projeção corrigida scratch I+2O+2J/storage2I+2O+2J, rounding por arquivo/parte e metadata limitada explicitamente fornecidos; sem admission/permit real. Pesquisa local não contém supplier/version/hash exatos de prlimit: receita exige pin+SHA sem defaults, falha fechado; nenhum pin inventado/build alegado. Testes principais escritos primeiro, suplementares em revisão, TODOS NÃO executados; Context7 Node25.6.0→25.6.1/util-linux2.38.1→2.38/Docker20.10.23→current, gaps registrados. Zero terminal/runtime/SQL/Git/DTO/migrations/manifests/Compose/plano superior; worker desabilitado. Registry durável/transport observer/admission/MediaProcessor/sandbox/build/cap-hit/DoD/revisão pendentes, Needs-work/sem aceite,1/6 e5/24 intactos. [Arquivos, fórmulas e blockers](si-03.15-evidence.md#integração-batches12--2026-12-01-implementada-em-fonte-e-não-verificada). Supersede somente os limites fonte anteriores, não sua ausência de validação runtime.

- **Integridade dos proofs offline2026-12-01 — Needs-work, correções em fonte NÃO verificadas:** dois blockers endereçados: qualificação MP4/JPEG agora liga dev/ino/size/mtimeNs/ctimeNs+SHA256 incremental antes/depois de decode/probe/inspeção; finalizador exige identidade qualificada igual ao binding privado do uploader e SHA igual ao upload autenticado (hex→base64 explícito). Source receipt recebe identidade de fstat no handle antes de close, emitida somente após settlement; normalize exige receipt exato+mesmo permit/execution, revalida identidade/digest antes/depois de probe/encode e ao emitir resultado, que carrega referência EXATA do original consumido. Finalizador recusa receipt novo/copied/mesmos bytes com identidade diferente antes de DB; CAS/fence/schema existentes preservados, sem migration nova. Regressões principais escritas primeiro, complementos em revisão, **TODAS NÃO executadas**; composição real dos emissores/core/adapter/uploader/finalizer com kernel/SDK/runner/DB simulados, não mídia/DB/transporte reais. Context7 Node25.6.0→25.6.1: GAP de patch registrado. Somente12TS+evidência/progress, zero comandos/runtime/SQL/Git/deps/DTO/migrations/plano superior; diagnósticos editor não são compile/teste. Trusted ownership exclusivo contínuo/admission/issuer durável/observer/watchdog/requalificação pós-restart e nova revisão/DoD continuam gates; **worker desabilitado, Needs-work/sem aceite,1/6 e5/24 intactos**. [Arquivos, evidências e gaps atuais](si-03.15-evidence.md#integridade-dos-proofs-do-finalizador--2026-12-01-fonte-não-verificada). A suficiência dos proofs de path/size do checkpoint abaixo está supersedida por esta correção fonte, não por validação runtime.

- **Finalizador offline2026-12-01 — desenho VERIFIED, fonte implementada/NÃO verificada:** a alegação histórica abaixo de blocker de schema está **SUPERSEDIDA e corrigida**: payload+fence monotônico+attempt bastam, sem UUID novo/receipt persistido separado. MediaCore autentica resultado exato process-local congelado; original calcula SHA256 incremental e emite receipt autenticado execution-bound, sem aceitar string livre. Dois uploads autenticados pelo mesmo permit/tuple/session/path/role/bytes/registrations atuais. Serviço videos-owned faz snapshot antes de locks, transação limitada vídeo→outbox e CAS final processing/fence/attempt/lease>clock_timestamp; persiste metadata/duration/bytes/keys/SHA e terminal outbox atomicamente. Replay exato sem writes, stale/novo vencedor não sobrescrito; commit ambíguo reread mesmo fence/candidato, sem fail/delete/release. Todas reservas retidas; worker segue desabilitado. Testes principais escritos primeiro, complementos na revisão, **NENHUM executado**; units de autenticidade + PostgreSQL fonte CAS/rollback/duplicatas/stale/expiry/SHA/tamper/ACK/snapshot. Context7 TypeORM0.3.28 exata; diagnósticos editor não são compile/runtime. Sem terminal/Docker/Node/npm/SQL/build/test/install/mídia/cleanup/Git/migrations/DTO/deps/plano superior. Issuer físico/registro durável/observer/transporte/composição/requalificação pós-restart e DoD/revisão continuam pendentes; **Needs-work/sem aceite,1/6 e5/24 intactos**. [Código e limites atuais](si-03.15-evidence.md#finalizador-com-schema-existente--desenho-verified-2026-12-01).

- **Nota histórica:** o próximo item descreve a decisão anterior, agora rejeitada pelo arquiteto; não é requisito vigente nem impedimento do finalizador existente.

- **Finalização ready offline2026-12-01 — BLOQUEADA POR SCHEMA, fallback explícito aplicado:** claim não tem token de execução; lease_token da outbox é do relay e não pode ser reutilizado. Ledger não persiste binding/receipt bucket/key/attemptId/outbox/token/ETag/MIME/metadata; ports register/record ainda sem issuer durável. Sem migration autorizada/gerada, **nenhum ready store/ACK novo foi implementado**. Somente uploader agora autentica objeto exato emitido via WeakMap privado, mesmo permit/binding e check atual da registration, abort/deadline antes/depois; sessionId/MIME/metadata congelada no receipt. Isso é upload proof process-local, não decode nem durabilidade pós-restart ou CAS DB. Unit fonte escritos primeiro e caracterizações DB de geração stale/vencedor/rollback metadata adicionadas, **NÃO executadas**; matriz ready/idempotência/token pendente explicitamente, sem testes fictícios. Context7 TypeORM0.3.28 exata; editor3TS sem erros reportados, não compile/teste. Zero comandos/runtime/SQL/Git/DTO/deps/migrations/store/worker/plano superior; worker desabilitado, reservas intactas,1/6 e5/24 inalterados. [Arquivos, invariantes e gaps exatos](si-03.15-evidence.md#finalização-ready--inspeção-offline-e-bloqueio-de-schema-2026-12-01).

- **Revisão transferência/uploader2026-12-01: Needs-work; três findings endereçados em fonte NÃO verificada.** Source revalida fence após `record` antes de retornar artefato. Observer de close rejeitado marca imediatamente incerteza/close desconhecido e aborta controller SDK mesmo com send pendente, mas aguarda ambos, sem inferir close por aborto. Monitor periódico permanece/rearma após falha local e durante cleanup AbortMultipartUpload até send/observer finais, depois para e aguarda check em voo; deadline absoluto original preservado. Regressões escritas antes dos fixes, complemento de rearmamento na revisão, **NÃO executadas**: record revoga fence; observer rejeita com send deferred e sinal abortado antes de settlement; fence revogado durante abort deferred, send/close em ambas as ordens sem record/settlement prematuros. Quatro TS + evidência/progress somente; zero comandos/runtime/SQL/testes/build/installs/Git, sem deps/DTO/migrations/plano superior alterados. Editor4TS sem erros reportados não é compile/teste. Sem delete/release/ready, FULL claim/incerteza preservados. Nova revisão/runtime/DoD e blockers de produção continuam pendentes; **Needs-work/sem aceite**,1/6 e5/24 intactos. [Findings, arquivos e gaps](si-03.15-evidence.md#revisão-de-transferência-e-uploader--2026-12-01-fonte-não-verificada). Checkpoints abaixo preservam o estado anterior, supersedido somente neste recorte.

- **Upload de artefatos SOURCE ONLY2026-12-01:** [WorkerArtifactUpload](../../../nestjs-project/src/storage/worker-artifact-upload.ts) e [testes](../../../nestjs-project/src/storage/worker-artifact-upload.spec.ts) novos; testes principais escritos primeiro, extras na revisão, **todos NÃO executados**. Permit externo deve registrar binding/cap/fence antes de qualquer I/O e persistir UploadId antes de partes; observer trusted de transporte deve confirmar closes reais independentemente de SDK settlement, **sem issuer/observer de produção neste recorte**. Chave interna por vídeo/geração/fence/tentativa/nonce, nomes locais fixos, Complete IfNoneMatch, um buffer≤64MiB/read≤1MiB/concurrency1, caps antes de read/send, ContentLength/MD5 por parte/SHA256 incremental, geometria e HEAD tamanho/ETag/metadata/ContentType exatos; receipt candidato para commit futuro, não ready. Abort somente após closes conhecidos/fence vivo e falha local pré-Complete; qualquer incerteza retém FULL claim, sem delete/release/prova por timeout/NoSuchUpload/expiry. Cap externo não é admission/bound O/físico. Context7 AWS3.1180.0→current/Node25.6.0→25.6.1, cruzado com declarações locais. Zero runtime/terminal/SQL/Git/deps/migrations/DTO/worker/plano superior; primitive de source/storage service intactos. Runtime/DoD/revisão, issuer/observer, limites físicos/composição/ready e SI14 ambíguo permanecem blockers;1/6 e5/24 inalterados. [Evidência precisa](si-03.15-evidence.md#upload-multipart-limitado-de-artefatos--2026-12-01-source-only). Menções abaixo a upload ausente são checkpoints anteriores, supersedidos somente neste recorte de fonte não integrado.
- **Transferência limitada SOURCE ONLY2026-12-01:** [WorkerSourceTransfer](../../../nestjs-project/src/storage/worker-source-transfer.ts) novo, opt-in/não registrado: permit trusted injetado deve registrar writer/reserva dedicada/fence duravelmente antes de I/O; GET IfMatch/identidade/ContentLength200 exatos para input.media exclusivo0600 em workspace privado. Streaming com backpressure/short writes/MD5 incremental e cap antes de cada write; chunk excedente/truncamento/falha nunca retorna artefato. Espera open/send/write/handle close/Readable close/monitor; abort/timeout não prova quiescência, falha/close/registro incerto retém toda reserva e parcial, sem cleanup/release/ready. Testes iniciais escritos primeiro, extras na revisão, **todos NÃO executados**. Context7 Node25.6.0→25.6.1/AWS3.1180.0→current, cruzado com declarações locais; editor2TS sem erros reportados não é compile/teste. Sem issuer/ledger de produção, upload multipart ou teto de outputs FFmpeg/faststart/JPEG; cap é input lógico, não bound físico/O. Worker continua desabilitado, sem MediaProcessor/integração. Zero terminal/runtime/SQL/Git/deps/migrations/DTO/plano superior;1/6 e5/24 intactos. [Escopo e blockers precisos](si-03.15-evidence.md#transferência-limitada-do-original--2026-12-01-source-only).
- **Capacidade determinística SOURCE ONLY2026-12-01:** [projeção pura e helper de requisito](../../../nestjs-project/src/processing/processing-resource-projection.ts) adicionados após [testes escritos primeiro, NÃO executados](../../../nestjs-project/src/processing/processing-resource-projection.spec.ts). Somente fórmulas exatas TD12 de cópias por dispositivo (scratch I+2O+2MiB/storage2I+O+2MiB/fixture opcional I), H/serviços uma vez e crescimento não materializado; O explicitamente fornecido, **não estimado/não garantido/não admitido**. Override ativo adia estimador adaptativo; heurística histórica CRF não vira bound. Blocker produção: envelope justificado e teto pre-write real em todos sinks locais/remotos, extensão atômica/fence antes de exceder, cancelamento/close com retenção em incerteza e backing host/VM medido. Polling/TERM não limitam rajadas. Sem provider/permit, ledger/worker/core/DTO/migrations/Compose/plano superior alterados; zero comandos/runtime/Git. [Evidência e blockers precisos](si-03.15-evidence.md#projeção-determinística-de-capacidade--2026-12-01-source-only). Fonte não verificada, sem aceite;1/6 e5/24 inalterados.
- **Revisão independente2026-12-01: Needs-work; dois findings endereçados em fonte NÃO verificada.** Contexto obrigatório signal/deadline absoluto/guard chega a todas as fases filesystem e thumbnail, com checks entre reads/boxes e fechamento aguardado de handles próprios. Read/open/stat/close bloqueado continua pending até settlement/close; nenhuma race libera ownership, watchdog externo confiável continua necessário. Orçamento encode20×duration sem teto acidental de timer: deadline inteiro seguro e timers encadeados≤2147483647ms, sem clamp/quota nova; soma/overflow não representável falha. Regressões principais escritas primeiro, casos de borda adicionais em revisão, todos NÃO executados (inclusive >limite/cleanup e read bloqueado até read+close). Apenas diagnósticos editor, não compile/teste; zero terminal/runtime/Git. DTO/migrations/plano superior/worker/admission preservados; nova revisão/DoD/runtime pendentes, sem aceite/Looks-good,1/6 inalterado. [Correções e gaps](si-03.15-evidence.md#correções-da-revisão-independente--2026-12-01--fonte-não-verificada).
- **Status:** in_progress — núcleo local parcial em fonte, não integrado/não verificado/não aceito; autorização offline2026-12-01. Duas delegações interrompidas por falhas de rede; arquivos parciais preservados, sem presumir conclusão dos agentes.
- **Tests:** not run. Regressões escritas antes das correções locais de cancelamento de guard, sinais após exit, matriz/ângulo, streams extras, leituras parciais, estrutura JPEG e comandos de decode; sem RED/GREEN. Diagnósticos editor do diretório media sem erros reportados, não tsc/lint/testes.
- **Incremento offline:** módulos locais media-core/commands/process/probe/files/resource-guard e testes presentes; guard de monitoramento não substitui admission conservadora. Sem provider de produção, download/upload S3, commit ready, composição worker habilitada, receita Docker qualificada ou mídia executada. Diagnósticos do editor sem erros reportados não são tsc/lint/testes. [Limites do incremento](si-03.15-evidence.md).
- **Revisão local fonte anterior:** espera por guard cancelável mesmo sem cooperação; nenhum TERM/KILL após exit, mantendo ownership até close; matriz coerente com ângulo; cardinalidade exata do playback sem persistir evidência auxiliar; leitura completa limitada e JPEG com scan/EOI; decode rejeita streams vazios. Node25.6.0 oficial e FFmpeg upstream n5.1.9 consultados então; Context7 serviu versões diferentes e fonte Debian exata ficou bloqueada. Sem revisão independente naquele checkpoint; parecer Needs-work posterior e correções fonte registrados acima, ainda sem execução/aceite. [Arquivos, testes e GAPs](si-03.15-evidence.md#revisão-local-delimitada--fonte-somente).
- **Packaging SOURCE ONLY2026-12-01:** [receita worker](../../../nestjs-project/docker/worker/README.md) adicionada após contrato estático shell escrito primeiro, **não executado**. Base ARM64 Node25.6.0-slim/digest e snapshot/pins exatos do cache; cadeia APT assinada/hashes fechados, receita de retenção closure/fontes/notices/URIs, UID1000 e entrypoint incondicionalmente desabilitado. Sem app/deps/Compose/MinIO/DTO/migrations/plano superior alterados. Context7 Docker20.10.23→current, incompatibilidade documental explícita; compatibilidade real não provada. Zero terminal/runtime/build/test/install/SQL/mídia/limpeza/Git; nenhuma closure instalada, digest final, smoke ou caps efetivos alegados. [Evidência e gates](si-03.15-evidence.md#empacotamento-delimitado--2026-12-01-source-only). Permanece parcial/não aceito1/6.
- **Observations:** OQ-5 seleção concluída; pacote FFmpeg/ffprobe Debian7:5.1.9-0+deb12u1 ARM64,sem build próprio x264/FFmpeg. Instalação/build worker/digest final/closure instalada/capacidades/smoke real pendentes, não questão de pin. MP4/H2648bit/yuv420p/AAC-LC/faststart,metadata/JPEG/constraints ready preservados. Capacidade conservadora por dispositivo,monitoramento/ENOSPC/cancelamento/close obrigatórios,sem1,5I/O≤I; estimador adaptativo/crashmatrix/cleanup avançados adiados.

### SI-03.16 — Leitura privada, pipeline real e um browser

- **Status:** in_progress — incremento independente ready-only autorizado offline2026-12-01, fonte parcial/não verificada/não aceita; SI15 continua bloqueado, contagem1/6 inalterada.
- **Tests:** serviço/signing/DI/harness HTTP escritos antes da implementação e **NÃO executados**. HTTP usa DB descartável/JWT/throttler/SDK reais; ready seed somente teste, sem objetos/mídia/qualificação. Diagnósticos editor9TS sem erro reportado não são tsc/lint/build/testes. Sem RED/GREEN/bootstrap/SQL executado. [Evidência e gates](si-03.16-evidence.md).
- **Incremento fonte:** seis GET/HEAD canônicos owner-only;401/404/409/307, no-store, assinatura300s por método, Range GET único400 se inválido e206/416 somente storage, HEAD ignora Range; playback inline/download attachment normalizado/JPEG sem original. Filename NFC/sanitizado/ASCII fallback+UTF-8; seleção explícita keys privadas sem projetar metadata/sessão; URLs estáveis existentes por video.id preservadas. Provider/controller registrados no VideosModule opt-in, sem ligar AppModule/runtime.
- **Capacidade:** plano vigente exige envelope justificado antes do claim; ledger upload2I+2MiB e guard não o fornecem, estimativa histórica não é teto CRF. Nenhuma suposição O≤I/1,5I/quota nova ou provider MediaProcessor: worker segue desativado. Nenhum terminal/runtime/Docker/Node/npm/SQL/build/test/install/mídia/limpeza/Git; DTO/migrations/Compose/plano superior preservados. Context7 Nest11.1.16/Swagger11.4.2/AWS3.1180.0 serviu current, cruzado com declarações locais e discrepância registrada.
- **Observations:** leitura em storage real200/206/416/HEAD/headers/hash/expiração, fault HTTP503/throttle/AppModule, export OpenAPI/revisão independente/full DoD, pipeline real e um play/seek browser identificado continuam pendentes; sem frontend nem matriz três browsers.

### SI-03.17 — Uma transferência real10GB, regressão integral e docs

- **Status:** pending
- **Tests:** not run.
- **Observations:** consolida03.10/03.11; uma transferência válida exata10e9 com hashes/integridade/ready/JPEG/stream/download e responsividade da API sob caps inalterados. Retira três repetições/workloads extras; full unit/integração+E2E/tsc/lint/build/bootstrap no fechamento continuam obrigatórios, sem rerun até verde.

## Ledger histórico — resultados preservados; fila futura superseded

Os cinco `completed` abaixo continuam aceitos. SI-03.4.2 e sua instrução de não avançar03.4.3 descrevem o checkpoint anterior **bloqueado então, verificação fechada agora via SI-03.12**; seus resultados originais abaixo não mudam. Continuação ativa é SI-03.13 pending, não03.4.3 ou o antigo SI-03.6. Entradas `pending` restantes são escopo histórico reagrupado, não outros19 pacotes ativos. Não apagar falhas nem alegar que simplificação sozinha as resolveu.

### SI-03.1 — Instalar dependências e validar configuração

- **Status:** completed
- **Tests:** 33 afetados passando; full174 unit/integration+52 E2E; tsc/lint/build exit0. Migration regression3 testes duas vezes. Descoberta24 arquivos incluindo ambos SI-03.1; guardas rejeitam mídia/browser vazios e load sem opt-in. Verificação READ ONLY mantém banco principal0 tabelas e nenhum Jest/server restante. Revisão Looks-good; fontes18/18 mtimes reais coincidentes. [Evidências](si-03.1-evidence.md).
- **Observations:**
	- Usuário aprovou ioredis5.11.1 no lugar de6.1.0 após ERESOLVE do peerOptional TypeORM^5.0.4; BullMQ6.7.10/Nest11.1.16/TypeORM0.3.28 preservados, cadeia documental atualizada antes da instalação, sem force/legacy-peer-deps.
	- Usuário autorizou correção mínima do teste herdado de migrations: serializar drops CASCADE para remover deadlock observado na primeira full. Migrations históricas/banco principal intactos; duas regressões e full final passaram.
	- Warnings herdados pg concurrent-query/Node localstorage permanecem fora do escopo. Builds MinIO/FFmpeg, runtime interop/browser e benchmark real10GB continuam pendentes; rejeições de suites futuras não são qualificação. Sem commit/reset/troca de branch/alteração global DockerDesktop.

### SI-03.2 — Construir MinIO e preparar storage/broker Docker

- **Status:** completed
- **Tests:** Dois builds finais limpos com binário/closure idênticos e metadados divergentes explicados/revisados; mounts UID1000/RW/seek e negativos passando; MinIO privado/health, Redis AOF/noeviction/persistência e caps comprovados. Full174+52/tsc exit0; lint/build exit0 com heap tooling364MiB dentro do cap512MiB. READ ONLY principal0 tabelas, API tail sem Jest/server. Revisão Looks-good. [Evidências](si-03.2-evidence.md).
- **Observations:**
	- Execução SI-03.2 iniciada após aprovação. Usuário pediu criação explícita de data não versionado na raiz: data/minio, data/scratch e data/fixtures criados e ignorados. Override/preflight continuam existente-only/sem migração/sem alterar Desktop global.
	- Receita/chain e fail-closed corrigidos e verificados; localtag seleciona build1. Tooling-only heap explícito resolve OOM automático sem alterar cap. Bind real worker/test, multipart/browser/10GB continuam nos SIs seguintes.
	- Autorização contínua já recebida; avançar SI-03.3 sem nova confirmação. Nenhum commit ou alteração global Desktop.

### SI-03.3 — Persistir vídeo, sessão, outbox e reservas
- **Status:** completed
- **Tests:** TDD23 negativos reproduzidos,66 afetados passando; full229 unit/integration+52 E2E, tsc/lint/build exit0. Up/down/reapply e schema-diff read-only com exceção exata de introspecção demonstrada; FK compostas/metadata/privacidade/geometry/deadline passando. Revisão final Looks-good. [Evidência e reparos](si-03.3-review-fixes-evidence.md).
- **Observations:** Usuário autorizou somente reparo down() de índice da migration nova já executada no descartável; demais correções em migration aditiva CLI. Históricas preservadas, principal READ ONLY0 tabelas/API tail. Timeout herdado de auth investigado sob cap0,5CPU, um rerun integral sem alteração passou. SI-03.3.1 segue em modo contínuo.

### SI-03.3.1 — Reservar crescimento de upload e fixtures
- **Status:** completed
- **Tests:** TDD inicial6 falhas e negativos adicionais; full259 unit/integration+52 E2E; tsc/lint/build exit0. Concorrência PostgreSQL/statfs real, CAS/quiescência/TTL/UID/migration up-down-reapply passando. Revisão Looks-good, nenhum blocker. [Evidências](si-03.3.1-evidence.md).
- **Observations:** Fundação opt-in,2I+2MiB/upload eI/fixture; ledger global cobra crescimento não materializado e margem uma vez/device. Expiry não libera writers incertos. Migration CLI aditiva permite fixture pré-vídeo sem excluir dados. Create/sign/abort reais, capacityadapter de storage remoto e provas de reconciler permanecem para próximos SIs. Principal0 tabelas/API tail/caps intactos.

### SI-03.4.1 — Implementar adapter S3 de controle
- **Status:** completed
- **Tests:** TDD30 falhas iniciais +5 regressões de fechamento; MinIO real MD5/paginação64MiB+3bytes/private/CORS/métodos passando. Full305 unit/integration+52 E2E; tsc/lint/build exit0. Revisão final Looks-good após reparar quiescência do harness. [Evidências](si-03.4.1-evidence.md).
- **Observations:** Adapter controle-only opt-in; clients interno/público independentes. Todo writer PUT rastreado antes de I/O, finally/drain e release somente com closure/cleanup comprovados; falha retém claim. Sem controllers/worker/browser10GB, sem migration. Principal0 tabelas/API tail/caps preservados.

### SI-03.4.2 — Criar rascunho e recuperar iniciação
- **Status:** in_progress — implementação presente; bloqueado no aceite, pendente de revisão principal
- **Tests:** Histórico SI:RED3/GREEN83. Continuação B01 autorizada:RED determinístico5 falhas/17 pass, GREEN9 suítes/132 afetados; discovery40; tsc/lint/build exit0. **Full único atual364/369 (39/40 suítes), exit1 auth setup/reset5s e teardown; E2E único52/52, exit0.** Sem rerun até verde; DoD full continua bloqueado. [Evidências, medições e bloqueios](si-03.4.2-evidence.md).
- **Observations:** Draft/initiating durável antes de MinIO, admission2I+2MiB em binds reais, recuperação lease/CAS/status whitelist/ownership; sem controllers/signparts/worker/migration. B01 reparado reutilizando fence monotônico existente: proof snapshot de identidade/fence antes de reconciliar, validação sob lock/CAS, sem invalidar claim do writer por nova operação. Só reconciler interno confiável, nunca cliente. B02: runner serial descartável real0.5CPU/512MiB; full1291/2093 períodos throttled, OOM0; workloads externos apenas observados. Isolamento de VM não comprovado; proposta janela dedicada sem alterar caps/env/auth. Principal READ ONLY0 tabelas, descartável0 reservas/vídeos, seis migrations/manifest/lock/Compose hashes preservados, API tail. **Pendente revisão principal,5/24 mantido, não avançar SI-03.4.3.**

### SI-03.4.3 — Assinar e retomar partes
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.4.4 — Abortar sessão e reconciliar uploads expirados
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.4.5 — Expor controle de upload e status
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.5.1 — Concluir multipart com intenção atômica
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.5.2 — Publicar outbox e reparar broker
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.5.3 — Expor conclusão assíncrona
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.6 — Preparar runtime separado do worker
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.7.1 — Construir FFmpeg/ffprobe autenticados
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.7.2 — Validar probe e subprocessos limitados
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.7.3 — Reservar recursos por dispositivo
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.7.4 — Gerar e validar playback híbrido
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.7.5 — Gerar JPEG determinístico
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.7.6 — Processar com fence e retries duráveis
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.7.7 — Reconciliar crashes e limpar perdedores
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.8 — Resolver stream, download e thumbnail
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.9 — Validar interop e reprodução real
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.10 — Medir transferência real10GB
- **Status:** pending
- **Tests:** not run
- **Observations:** none

### SI-03.11 — Fechar documentação e regressão integral
- **Status:** pending
- **Tests:** not run
- **Observations:** none
