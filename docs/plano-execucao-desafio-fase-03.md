# Plano de execução do desafio — Fase 03: Vídeos

**Data:** 2026-11-29
**Ferramenta escolhida:** GitHub Copilot no VS Code
**Status:** execuções, comprovações e DoD consideradas concluídas por declaração do responsável em 2026-12-03, sem resultados salvos ou verificação independente pelo assistente. Ver [registro de encerramento e limites da declaração](phases/phase-03-videos/progress.md#encerramento-declarado-pelo-responsável--2026-12-03). Os checkpoints e o checklist abaixo preservam o roteiro anterior; não são logs das execuções manuais. Contagens históricas não foram recalculadas.

## Revisão vigente — mínimo DESAFIO, 2026-12-03

Esta revisão aprovada substitui as obrigações futuras conflitantes das revisões abaixo, preservadas como histórico. Entregar as nove capacidades do [DESAFIO](../DESAFIO.md), não uma plataforma adicional de qualificação. A autorização offline permite implementar primeiro e validar depois; **não permite dispensar testes nem declarar a fase concluída**. Nesta passagem foram usados somente leitura/busca de fontes, edição documental e diagnósticos do editor: nenhum terminal, Docker, Node, SQL, teste, build, instalação ou Git.

- **Implementado em fonte, não testado nesta revisão:** módulo HTTP privado de vídeos, draft/título, multipart direto ao MinIO, completion/outbox, BullMQ/Redis, consumer separado e `bootstrapWorker → LeanMediaModule → LeanMediaProcessor`, finalização fenced no schema existente e GET/HEAD de stream/download/thumbnail. Ver [plano canônico](phases/phase-03-videos/phase-03-videos.md) e [instruções backend](../nestjs-project/CLAUDE.md).
- O [Compose](../nestjs-project/compose.yaml) seleciona [Dockerfile runtime](../nestjs-project/docker/worker/Dockerfile.runtime), worker 2CPU/2GiB/128 PIDs/concurrency1 e binds existentes para dados/scratch. API 0,5CPU/512MiB agora inicia por padrão com `npm run start`, com HTTP habilitado e dependências/env/migrations previamente preparados. Para manutenção/preflight/testes, selecionar serviços sem worker e definir explicitamente `NESTJS_API_COMMAND='tail -f /dev/null'`; não deixar API/worker concorrendo com suítes destrutivas. Ajuste somente em fonte, execução e comprovações adiadas pelo usuário; nenhuma nova validação/DoD. **Não chamar esse worker de desabilitado**: somente a composição/proveniência avançada legada continua desabilitada.
- MP4/H.264/yuv420p e JPEG são reutilizados por compatibilidade com constraints existentes, não exigências novas do desafio. O lean faz probe/validação de playback e decode do JPEG; **não faz decode integral do MP4**. Matriz exaustiva de codecs/crashes, decode integral obrigatório, proofs/registry durável, estimador adaptativo, transporte customizado, sandbox adicional e cadeia artesanal de proveniência não são gates mínimos desta revisão. Preservar autenticação, schema, outbox/retry/fence, limites de subprocesso e falha segura; não reativar protótipos para satisfazer requisitos extras arquivados.
- Capacidade lean é preflight instantâneo conservador: `5O + I + 2J + 1GiB` cabe em ambos os mounts medidos, com cap por arquivo via `prlimit` e monitoramento. **Não é quota total, reserva durável de processamento ou garantia CRF**; concorrentes podem consumir espaço e causar retry. Originais/reservas e objetos remotos incertos são retidos; reconciliação avançada fica posterior.
- **Blocker de relocação fechado em fonte:** busca exata não encontrou a antiga suíte integration-spec do registry; a [suíte prototype preservada](../nestjs-project/src/videos/processing-writer-registry.service.prototype-test.ts) e [config opt-in](../nestjs-project/test/jest-prototype-processing-registry.cjs) estão presentes. Regex padrão/integration inalterados no [manifest](../nestjs-project/package.json); sem exclusão ampla/skip. Isso não é execução de discovery/Jest. `processing_binding` não está mapeado pelo ORM; sua migration futura pertence só ao protótipo.
- **Limitações conhecidas:** freeze/crash de completion com HEAD ausente continua retido/503; reconciliador de sucesso remoto não está ligado automaticamente. Não afirmar recuperação de todos os crashes. Harnesses reais de browser/10GB ainda faltam; scripts existentes rejeitam descoberta vazia, não provam esses cenários. São pendências operacionais/de validação, sem ampliar a arquitetura mínima.
- **383/383 e 52/52 são baseline histórico SI-03.12**, não execuções do código atual. SI-03.13–16 têm fonte implementada e validação pendente; SI-03.17 não concluído. Não há novo aceite, novo `clean` documental ou freshness por mtime nesta passagem.

### Checklist exato de validação pendente — executar somente depois

Comandos abaixo são roteiro futuro **a partir da raiz do workspace**, não foram executados. Antes de qualquer `up`/teste, conferir processos pendentes e garantir exclusividade; testes são destrutivos. O executor fixa **DB_NAME=DB_DATABASE=streamtube_test_phase03_preflight_20261129**, `NODE_ENV=test`, bucket `streamtube-test` e credenciais fictícias: banco já criado/descartável e MinIO compatível precisam ser confirmados, nunca substituir banco/dados reais. O worker padrão usa o banco configurado no ambiente, não o banco do executor: **não deixá-lo consumir a infraestrutura dos testes**.

| Pendente | Comando / evidência exigida |
| --- | --- |
| Inventário de dados existentes, sem mudar mounts | `docker compose -f nestjs-project/compose.yaml ps -a -q minio`; usar o ID retornado em `docker inspect --format '{{json .Mounts}}' ID_CONFIRMADO`. `docker volume ls`; para CADA volume MinIO existente confirmado, `docker volume inspect VOLUME_CONFIRMADO` e `docker run --rm --read-only --user 0:0 --mount type=volume,src=VOLUME_CONFIRMADO,dst=/inherited,readonly,volume-nocopy --entrypoint /bin/sh streamtube-minio:phase03-local -c 'find /inherited -mindepth 1 -maxdepth 2 -print -quit'`. Substituir placeholders só pelos IDs/nomes existentes; nunca sondar nome inventado (criaria volume). Não inspecionar conteúdo de objetos/segredos. Entrada encontrada, erro ou timeout bloqueiam troca até decisão explícita; incluir volumes sem rótulo, não só os filtrados pelo script. |
| Binds reais antes de subir serviços | `PHASE03_MINIO_DATA_HOST_DIR="$PWD/data/minio" PHASE03_WORKER_SCRATCH_HOST_DIR="$PWD/data/scratch" PHASE03_TEST_FIXTURES_HOST_DIR="$PWD/data/fixtures" bash nestjs-project/docker/minio/preflight-mounts.sh`. Se usa outros paths, fornecer os caminhos reais canônicos já existentes sob /Users; não criar/migrar automaticamente. O script verifica bind anterior, volumes MinIO rotulados e probe UID1000/RW/seek. Inspecionar também volumes externos/sem rótulo e mounts do container existente; **parar se um volume populado seria ocultado**. Nunca usar prune/down -v/migração implícita. |
| Configuração e capacidade atuais | `docker compose -f nestjs-project/compose.yaml config` (não publicar saída com segredos); confirmar que MinIO /data, API/worker /admission/storage apontam ao MESMO diretório e scratch/fixtures aos diretórios reais. Medir free/VM/dispositivos/reservas/cópias antes de fixture/10GB; diretório existente não prova capacidade. |
| Afetados fonte + HTTP | `bash nestjs-project/docker/run-phase03-tests.sh affected` e depois `bash nestjs-project/docker/run-phase03-tests.sh command npm test -- --runInBand --testPathPatterns='worker-main\|media\|lean-'`; `bash nestjs-project/docker/run-phase03-tests.sh command npm run test:e2e -- --runInBand --testPathPatterns='videos'`. Confirmar descoberta não vazia e ausência da suíte futura na descoberta padrão, sem alterar regex. |
| Full + E2E + tsc + lint + build | `bash nestjs-project/docker/run-phase03-tests.sh full`. O script roda migrations SÓ no descartável, `npm test -- --runInBand`, `npm run test:e2e -- --runInBand`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, e imprime os cinco resultados. Exigir todos zero; lint tem --fix, revisar efeitos sem cosmética fora do escopo. Não rerodar falha até ficar verde sem diagnóstico. |
| OpenAPI atual | `bash nestjs-project/docker/run-phase03-tests.sh command npm run openapi:export`; conferir rotas/título e contratos herdados. Fonte Swagger não equivale a export atualizado. |
| Imagem e bootstrap reais | Após isolamento/env/migrations do banco de validação e preflight: `docker compose -f nestjs-project/compose.yaml build video-worker`; `docker compose -f nestjs-project/compose.yaml up -d db mailpit minio redis nestjs-api video-worker`; `docker compose -f nestjs-project/compose.yaml ps`; `docker compose -f nestjs-project/compose.yaml logs --tail=100 video-worker`. API ainda requer início explícito: `docker compose -f nestjs-project/compose.yaml exec -d nestjs-api npm run start:dev`. Conferir bootstrap vivo, caps reais, fila consumida e encerramento; logs/Running sozinhos não comprovam processamento. |
| Binários na imagem final | `docker compose -f nestjs-project/compose.yaml exec -T video-worker ffmpeg -version`; repetir com `ffprobe -version` e `prlimit --version`. Registrar imagem/pacotes reais e codec funcional com fixture; não exigir receita avançada desabilitada. |
| Fixture real pequena | Com usuário dono autenticado: create draft → assinar PUTs MD5 → enviar bytes DIRETO ao storage → completar202 → worker/fila reais → ready e metadados/JPEG válidos; mídia inválida → falha segura. Registrar IDs/tamanho/hash/tempo sem JWT/URLs/credenciais. Testes com SDK/runner simulados e ready seed não bastam. **Ainda não há harness integrado equivalente**; `test:phase03:media` é filtro de integrações existentes, não certificação desse fluxo. |
| Stream/download reais | No vídeo realmente processado, resolver GET/HEAD stream/download/thumbnail autenticados; seguir307 com o método correto e testar no storage200/206/416, Content-Range, bytes/hash e attachment. Uma reprodução/seek em browser identificado pode ser smoke simples, sem UI nova/matriz. E2E de redirect não prova bytes no destino. |
| 10GB sem travar | Uma fixture de vídeo válido **exatamente10.000.000.000 bytes**, multipart real150 partes, hash/integridade, ready/JPEG/stream/download; medir responsividade e recursos da API nas janelas completas contra baseline. Sem três repetições, workloads adicionais ou novos limiares sintéticos obrigatórios: demonstrar objetivamente “sem travar” do desafio. **Harness ainda ausente**; `bash nestjs-project/docker/run-phase03-tests.sh command env PHASE03_RUN_10GB=1 npm run test:phase03:load` só será executável após existir o teste real esperado pela config; opt-in/descoberta vazia não são sucesso. |

Falha de bootstrap, suíte, integridade ou capacidade bloqueia aceite e demanda correção delimitada. Documentação coerente e diagnósticos do editor não substituem nenhum item acima. O plano permanece aberto até evidência real e revisão final.

## Revisão anterior — 2026-11-30 (histórico, supersedida acima)

### Exceção operacional aprovada — 2026-12-01

O usuário autorizou continuar a implementação enquanto o Docker estiver indisponível e executar as validações posteriormente. Essa autorização substitui temporariamente a exigência de gates runtime verdes para começar o próximo incremento: testes podem ser escritos antes do código **sem RED executado**, e incrementos dependentes podem avançar em fonte. Não executar Node/npm no host como contorno, nem fabricar evidências. Builds, migrations executadas, testes afetados/completos, export OpenAPI, worker/mídia reais, browser e transferência10GB permanecem obrigatórios antes do aceite final.

SI-03.13 permanece não validado. SI-03.14 recebeu completion/outbox e componentes de fila/contexto worker em fonte, com revisão independente Needs-work e correções ainda não executadas; recuperação de completion ambíguo continua bloqueio. SI-03.15 tem núcleo local de mídia parcial, não integrado. **Contagem aceita permanece1/6**; nenhum código offline equivale a teste verde ou worker funcional. O progresso e as evidências de cada SI distinguem implementação de validação. Preservar todas as restrições de dados, recursos, quiescência e commits existentes.

Esta seção **substitui o roteiro operacional anterior abaixo**, preservado como histórico: suas tabelas de SIs, hipóteses ainda candidatas e instruções de aprovação/execução não são a fila ativa. O [plano canônico](phases/phase-03-videos/phase-03-videos.md) concentra os seis pacotes SI-03.12–17; não criar outro plano. Origem: [critérios obrigatórios do desafio](../DESAFIO.md) e simplificação expressamente aprovada pelo usuário nesta data.

- Preservar os **5/24 SIs históricos aceitos** e reaproveitar SI-03.4.2; não reimplementar fundações. Contagem separada: **1/6 pacotes ativos aceitos**, SI-03.12 após revisão Looks-good sem blockers. O bloqueio histórico de verificação SI-03.4.2 foi encerrado pela nova execução, não por reclassificar falhas antigas ou aceitar o antigo SI como sexto histórico.
- Sequência restante: **SI-03.13 upload HTTP → SI-03.14 completion/outbox/fila/contexto worker → SI-03.15 mídia → SI-03.16 leitura/pipeline/browser → SI-03.17 10GB/DoD/docs**. SI-03.12 concluído; SI-03.13 é o próximo, ainda pending.
- **Título obrigatório corrigido no SI-03.12:** entidade/draft/criação/status/DTO, migration aditiva1796068713423 e metadata do DTO compilado; trim,1–255, sem filename fallback. [Evidência aceita](phases/phase-03-videos/si-03.12-evidence.md):203 afetados, full383/383+E2E52/52, tsc/lint/build0 no runner2CPU/2GiB. Controller/ValidationPipe HTTP e schema exportado associado à rota ficam no SI-03.13, não entregues ainda.
- **FFmpeg/ffprobe Debian7:5.1.9-0+deb12u1 ARM64 selecionado**; libx264-164=2:0.164.3095+gitbaee400-3 e CA20250419~deb12u2, snapshot20261129T000000Z bookworm main+bookworm-security. Base oficial Node25.6.0-slim ARM64 manifestsha256:06c8c982e598590c074998abf000c67ffb20c17faa675e4b4cff5666b08c4ab0, Bookworm verificado. Pesquisa autenticou índices APT, simulou198 novos/0 upgrades e verificou hash do DEB FFmpeg; **não instalou/executou binários nem construiu worker**. Pins/proveniência/fontes e GAP Context7 exato no [cache](phases/phase-03-videos/library-refs.md). SI-03.15 retém instalação/build/bootstrap/capacidades/mídia real como gate runtime. Sem source-build próprio FFmpeg/x264 ou dois builds; MinIO preservado.
- Um único encode **MP4/H.264 8-bit/yuv420p/AAC-LC ou sem áudio/faststart**; adiar remux híbrido. Download da representação normalizada pronta satisfaz o desafio; não adicionar um segundo caminho de original. Preservar metadados exatos, constraints ready, decode integral e thumbnail real.
- Manter admission/ledger/fence/quiescência, ownership privado401/404/409, outbox transacional, IDs duráveis e retries básicos. Adiar estimador adaptativo, matriz exaustiva de crashes e cleanup avançado; conservar cleanup seguro mínimo pós-close e recuperação básica. Medir espaço/cópias/temporários/headroom por dispositivo, verificar capacidade conservadora antes de I/O, monitorar espaço e cancelar em pressão/ENOSPC/EIO. **Não substituir por 1,5×input, O≤I ou garantia de tamanho por CRF**; capacidade de saída sem justificativa segura bloqueia a execução, não autoriza ready truncado.
- **Runner de testes2CPU/2GiB separado comprovado no SI-03.12**, API runtime0,5CPU/512MiB inalterada; Argon2/assertions/timeouts intactos. Worker separado2CPU/2GiB/concurrency1 continua futuro; não confundir runner com worker.
- Testes afetados por incremento; **suíte completa unit/integração+E2E obrigatória no fechamento**, além de tsc/lint/build/bootstrap. Não exigir full a cada SI nem reinterpretar o full vermelho anterior como sucesso. Nada de testes concorrentes em infraestrutura compartilhada ou rerun até verde.
- Uma reprodução/seek em **um browser real identificado**, sem nova UI. **Uma transferência real de vídeo válido exatamente10.000.000.000 bytes**, com integridade, processamento até ready, thumbnail/stream/download e responsividade da API medida contra baseline nas janelas integrais. Manter limiares aprovados (10req/s, máximo20 inflight, p95≤baseline+100ms e≤300ms, p99≤1s, zero5xx/timeouts inesperados, RSS API≤baseline+100MiB); retirar três repetições e workloads extras obrigatórios.
- Autorização contínua já recebida: não pedir nova aprovação ordinária; parar apenas em bloqueio material. Nesta tarefa: **somente documentação canônica e aceite da evidência SI-03.12**, sem código/Compose/tasks/migrations/frontend, Node/npm/testes/instalações, escritas DB, commits/reset/troca de branch ou configuração global Docker.

O [validation atual](phases/phase-03-videos/validation.md) registra nova revalidação documental após seleção OQ-5 e refresh real da cadeia. Preservar tanto o clean/0 anterior quanto a passagem dirty/1 intermediária; nenhum deles é reescrito como execução diferente. Ausência de runtime FFmpeg/browser/10GB é gap de execução obrigatório, não pin documental desconhecido.

## Roteiro original — arquivado/superseded pela revisão acima

## 1. Objetivo e limites

Resolver o [DESAFIO.md](DESAFIO.md), entregando o backend da Fase 03: upload de até 10GB sem transportar o arquivo pela API, pré-cadastro como rascunho, processamento assíncrono em fila, worker separado, duração/metadados, thumbnail, URL única, streaming e download. Entregar também migrations, infraestrutura Docker, testes e documentação rastreável.

O fork e a branch dedicada já foram criados pelo usuário. Não recriar o repositório, trocar a branch automaticamente ou descartar alterações existentes.

**Este documento é um roteiro para conduzir o desafio. Não substitui os artefatos de research e planejamento exigidos pelo enunciado, nem autoriza pular suas etapas.** As escolhas técnicas abaixo são candidatas: precisam ser pesquisadas, justificadas e aprovadas antes da implementação.

Fora do escopo:

- Interface de vídeos no Next.js.
- Publicação, edição, categorias e listagens da Fase 04.
- Funcionalidades sociais, busca e sugestões.
- CDN, HLS/DASH e transcodificação multirresolução, salvo necessidade imprescindível de reprodução aprovada em decisão técnica.
- Exclusão de vídeos pelo usuário. Aborto de upload e limpeza técnica de temporários pertencem à confiabilidade desta fase.

Salvar este roteiro não inicia a execução da fase nem implica aprovação automática das decisões técnicas futuras.

## 2. Contexto observado no projeto

As observações abaixo foram levantadas por leitura do código durante o planejamento. Reconfirmar o estado antes da execução; não representam testes ou verificações de runtime realizados.

| Referência | Observação e consequência |
| --- | --- |
| [docs/project-plan.md](docs/project-plan.md#L67-L85) | Define as nove capacidades da Fase 03. Publicação e UI são fases posteriores. |
| [nestjs-project/package.json](nestjs-project/package.json) | Declara NestJS `^11.0.1`, TypeORM `^0.3.28` e Jest `^30.0.0`. Confirmar versões resolvidas no container e lockfile. `npm test` inclui unit e integração; lint usa `--fix`. |
| [nestjs-project/compose.yaml](nestjs-project/compose.yaml) | Serviços atuais: `nestjs-api`, `db` e `mailpit`. Storage, fila e worker ainda precisam ser adicionados. |
| [nestjs-project/Dockerfile.dev](nestjs-project/Dockerfile.dev) | Usa Node `25.6.0-slim` e mantém o container ativo com `tail`; não inicia o servidor automaticamente. |
| [nestjs-project/CLAUDE.md](nestjs-project/CLAUDE.md) | Comandos Node/npm e testes devem rodar dentro do container. Testes com infraestrutura compartilhada precisam ser serializados. |
| [nestjs-project/src/test/create-test-data-source.ts](nestjs-project/src/test/create-test-data-source.ts) | Usa o banco configurado e `synchronize: true` por padrão. A limpeza atual não contempla vídeos. Proteger dados existentes e atualizar a ordem de limpeza para as novas FKs. |
| [nestjs-project/src/channels/channels.service.ts](nestjs-project/src/channels/channels.service.ts) | A criação de canal já pertence a `ChannelsService`. Acrescentar consulta de canal por usuário nesse domínio, sem copiar regras para vídeos. |
| [nestjs-project/src/common/filters/domain-exception.filter.ts](nestjs-project/src/common/filters/domain-exception.filter.ts) | Preservar o envelope real `{ statusCode, error, message }`. |
| [nestjs-project/src/auth/auth.module.ts](nestjs-project/src/auth/auth.module.ts) | Reutilizar autenticação e guards globais existentes. |
| [docs/phases/phase-02-auth/phase-02-auth.md](docs/phases/phase-02-auth/phase-02-auth.md) | Referência do formato dos SIs, contratos e entregáveis. |
| [.claude/skills/plan-pipeline/SKILL.md](.claude/skills/plan-pipeline/SKILL.md) | Define pipeline, autoria dos artefatos, frontmatter, freshness e gates. |
| [.claude/skills/plan-test-specs/SKILL.md](.claude/skills/plan-test-specs/SKILL.md) | A etapa opcional de specs existe e também suporta backend. |
| [.claude/skills/testing-guide-nestjs-project/SKILL.md](.claude/skills/testing-guide-nestjs-project/SKILL.md) | Define testes por artefato: controllers via e2e; contratos externos com infraestrutura real. |

A disponibilidade de skills, rules e agentes nesta conversa não prova, por si só, que a adaptação para Copilot esteja versionada e reproduzível no fork. Verificar essa condição no preflight.

## 3. Etapa A — Preparação e portabilidade

- [ ] Conferir a branch atual, árvore de trabalho e origem em `dev`. Preservar o trabalho existente e registrar qualquer divergência do Git Flow.
- [ ] Consultar a documentação oficial do VS Code/GitHub Copilot para a versão utilizada e identificar os mecanismos de instruções, rules, skills, agentes e MCP.
- [ ] Reutilizar as skills originais quando oficialmente suportadas; adaptar instruções e agentes de leitura apenas onde necessário.
- [ ] Versionar a adaptação e um mapa original → equivalente. Evitar cópias divergentes da mesma regra ou skill.
- [ ] Comprovar descoberta de instruções, rules, skills e agentes. O pipeline deve despachar seus agentes internamente, sem exigir que o usuário os invoque manualmente.
- [ ] Configurar Context7 no mecanismo MCP oficial do VS Code, sem versionar segredos. Para acesso ao PostgreSQL, usar `psql` dentro do container `db`; DBCode e MCP de banco não são pré-requisitos deste roteiro.
- [ ] Comprovar funcionamento com uma consulta documental real via Context7 e uma consulta de leitura ao banco via `psql`. Consultar o schema real, sem inferi-lo apenas pelo código; usar `-X`, `-w`, `ON_ERROR_STOP=1` e transação `READ ONLY` para inspeções.
- [ ] Verificar dependências, readiness de PostgreSQL/Mailpit, migrations existentes, testes baseline, compilação e lint, sempre no container.
- [ ] Confirmar isolamento do banco de teste antes de executar suites que limpam tabelas ou usam `synchronize`. Não operar destrutivamente sobre dados do usuário.

**Adaptação aprovada em 2026-11-29:** substituir o acesso MCP ao Postgres por `psql` via Docker, mantendo Context7 via MCP. O [enunciado](../DESAFIO.md) menciona a portabilidade dos servidores MCP Postgres e Context7; esta substituição é uma divergência explícita aprovada pelo usuário, não comprovação de MCP de banco nem garantia de aceite pelo avaliador. Não alterar o enunciado para ocultar essa diferença.

**Networking:** serviços dentro do Compose usam nomes de serviço como host. O `psql` executado no container `db` pode usar o socket local do próprio PostgreSQL, sem endpoint público ou extensão adicional. O cliente MCP de documentação e o cliente de upload podem estar fora da rede Docker; seus endpoints precisam ser acessíveis a esses processos e documentados separadamente.

**Startup:** preflight de infraestrutura não inicia automaticamente o servidor. O Dockerfile atual mantém a API parada; testes podem inicializar a aplicação internamente. Iniciar servidor para smoke funcional somente na execução autorizada dessa etapa.

**Gate A:** fundação portada e verificada, Context7/MCP funcional, acesso ao PostgreSQL comprovado via `psql` e baseline registrada com banco de teste isolado. Falhas preexistentes viram bloqueios ou tarefas separadas; não misturar refatorações alheias ao desafio.

## 4. Etapa B — Research e decisões técnicas

- [ ] Executar `research` ou seu equivalente adaptado.
- [ ] Produzir o documento obrigatório de decisões em docs/decisions/, com o nome exigido pelo desafio: technical-decisions-phase-03-videos.md.
- [ ] Usar o formato existente de TDs: contexto/origem, opções, trade-offs, recomendação, decisão aprovada, bibliotecas e referências.
- [ ] Respeitar os campos de escopo e fase exigidos pelas skills, incluindo `scope_type: phase` e `related_phases: [3]`.
- [ ] Revisar as decisões com o usuário antes de consolidar o contexto.

### Decisões a fechar

| Tema | Alternativas e recomendação inicial | Pontos que precisam ficar explícitos |
| --- | --- | --- |
| Fila | Comparar BullMQ + Redis, RabbitMQ e SQS. Preferência inicial por BullMQ pela integração com jobs/retries e NestJS. | Versões, persistência, retry/backoff, retenção, jobs stalled e shutdown. Não escolher Bull antigo por familiaridade. |
| Storage | S3-compatible/MinIO é requisito, não escolha aberta. Avaliar AWS SDK v3 modular versus SDK MinIO. | Imagem/distribuição disponível, tag/digest reproduzível, bucket privado, chaves e permissões. |
| Upload | Multipart direto ao storage com URLs por parte. Comparar alternativas sem adotar passagem do arquivo pela API. | Limite em bytes, tamanho/máximo de partes, lotes de URLs, TTL, renovação, retomada, abort e ETags. PUT único não deve ser adotado para 10GB. |
| Worker | Container separado; candidato: Nest application context com módulos compartilhados necessários. | Sem bootstrap HTTP, Auth/Swagger ou consumers na API. Concorrência, limites e saúde do processo. |
| FFmpeg/ffprobe | Executar binários com `spawn` e argumentos, sem shell. | Versão, timeout, parsing robusto, curto/rotacionado/sem vídeo, formato de thumbnail e limpeza. Evitar wrappers sem manutenção confirmada. |
| Reprodução | URL opaca estável com UUID e restrição `UNIQUE`; candidato: redirecionar para GET assinado no storage com Range nativo. | URL estável não é URL assinada. Distinguir redirect da API de `206` no recurso final. Comparar proxy somente se necessário. |
| Formatos | Candidato: MP4 H.264/AAC com faststart e thumbnail JPEG. | Formatos/codecs realmente aceitos, validação do conteúdo e remux/normalização se necessários. Range não garante compatibilidade do codec. |
| Estados/acesso | Candidato: `draft → processing → ready/failed`, com estado da sessão de upload separado. | `ready` não significa `published`. Controle/upload e rascunho devem proteger o proprietário; aprovar acesso por link sem antecipar publicação. |
| Consistência | Candidato: transactional outbox, dispatcher resiliente e job determinístico por vídeo/geração. | DB, S3 e Redis não participam da mesma transação. Recuperar conclusão no storage antes do commit DB; chamadas/jobs repetidos devem ser idempotentes. |
| Recursos/cleanup | Concorrência inicial limitada e temporários em disco. | CPU/RAM/disco para 10GB, retenção, abort de multipart expirado, lifecycle, cleanup em falha/restart e limites de processamento. |
| Endpoints/CORS | Separar endpoint interno e público do storage. | Assinar para hostname correto, sem substituí-lo depois da assinatura; CORS e exposição de ETag quando necessário. |

Recomendação a aprovar para o limite: **10.000.000.000 bytes**, distinguindo GB de GiB. Tamanho de parte de 64MiB e concorrência cliente de 3 são apenas candidatos para avaliação documental e benchmark, não contratos definitivos.

Não acrescentar quotas, limite de duração, publicação ou exclusão como requisitos sem origem e decisão explícitas. Logs não devem expor JWTs, credenciais nem URLs pré-assinadas.

**Gate B:** decisões justificadas e aprovadas, com referências oficiais. As hipóteses deste roteiro não contam como research concluído.

## 5. Etapa C — Pipeline de planejamento

A pasta canônica será docs/phases/phase-03-videos/. Os nomes abaixo são destinos futuros, não artefatos já entregues.

| Ordem | Etapa | Artefato/resultado |
| --- | --- | --- |
| 1 | `plan-context` | context.md consolidando desafio, plano original, TDs, Fases 01–02, código e guia de testes. |
| 2 | `plan-validate` | validation.md com inconsistências, decisões faltantes e gaps de dependência. |
| 3 | `plan-resolve` | Decisões/contexto atualizados e library-refs.md com bibliotecas confirmadas. |
| 4 | Revalidar | Repetir resolve/validate até `status: clean`, sem fontes desatualizadas. |
| 5 | `plan-build` | phase-03-videos.md: primeiro Technical Specifications e revisão; depois SIs, Dependency Map e Deliverables. |
| 6 | `plan-test-specs`, quando aplicável | Specs de teste para SIs que exigirem cenários externos. Nenhum placeholder pendente antes de implementar. |

- [ ] Registrar fontes e mtimes reais; não fabricar freshness.
- [ ] Confirmar bibliotecas/versões via Context7 e registrar ID documental, versão, APIs relevantes, referência e data em library-refs.md.
- [ ] Para FFmpeg/ffprobe, documentar também versão do binário/imagem e fonte oficial. Se Context7 não cobrir um tópico, registrar a lacuna e a fonte complementar, sem alegar consulta inexistente.
- [ ] Mesmo com validação inicialmente limpa, gerar referências para as bibliotecas novas.
- [ ] Gerar o progresso no estágio previsto pelas skills e inicializar SIs como pendentes, nunca concluídos por estarem planejados.

### Technical Specifications obrigatórias

- **Data Model:** vídeo ligado ao canal, sessão multipart e outbox se aprovadas; tipos, FKs, índices, URL única, status, tamanho `bigint`, duração/metadados e representação JSON.
- **API Contracts:** rotas/métodos definidos após research, DTOs, status HTTP, envelope herdado, partes/ETags, assinaturas, idempotência e headers.
- **Authorization Matrix:** operações de controle, proprietário, acesso a estados não prontos e acesso ao vídeo pronto.
- **Error Catalog:** erros de domínio e mapeamento para `{ statusCode, error, message }`.
- **Events/Messages:** schema/versionamento, vídeo/geração/chave, retry/ack/falha, sem credenciais ou URLs assinadas.
- **Dependency Map e Deliverables:** requisito → TD → SI → teste/evidência → arquivo real.

Control plane candidato: criar sessão e vídeo rascunho; assinar lotes de partes; concluir após validar objeto/tamanho; abortar sessão; consultar status; resolver streaming, download e thumbnail. As rotas concretas serão aprovadas no plano canônico, não tratadas como existentes.

**Gate C:** validação documental limpa e atual, library refs com fontes/pins e lacunas reais discriminados, specs revisadas e todos os critérios de aceite cobertos por SIs e testes. Planejamento define receitas reproduzíveis de build, verificações de proveniência, contratos de interoperabilidade e admission de recursos; build/bootstrap, interop e benchmark são verificações obrigatórias dos SIs/entrega, **não provas exigidas antes de implementar**. Uma escolha material ainda indefinida (por exemplo, fonte/pin autenticável x264 ou política de reserva de saída) continua bloqueio documental; teste futuro ainda não executado, por si só, não torna a validação `dirty`.

**Ajuste aprovado pelo usuário em 2026-11-29:** desenvolver com fixtures pequenas **após Gate C**, preparando no plano um override Compose local do projeto com bind mounts configuráveis no host para MinIO/data, worker/scratch e test/fixtures sob a área `/Users` já compartilhada pelo Docker Desktop. Não alterar configurações globais do Docker Desktop, criar diretórios/mounts agora nem fazer prune/exclusões. A preparação atual é somente especificação; a configuração efetiva pertence ao SI de infraestrutura. Medir capacidade disponível dos mounts reais e da VM, contabilizando cópias, outputs, temporários e serviços por dispositivo antes dos testes pesados. O benchmark real de **10.000.000.000 bytes continua obrigatório antes da entrega**, nunca dispensado por fixtures pequenas ou espaço insuficiente.

## 6. Etapa D — Implementação SI a SI

Executar `implement` ou seu equivalente adaptado somente depois do Gate C. Esta decomposição será refinada pelo `plan-build` conforme as decisões aprovadas.

| SI proposto | Entrega e critérios centrais | Dependências |
| --- | --- | --- |
| SI-03.1 — Configuração/infra | Dependências confirmadas, namespaces/Joi/config exemplo, MinIO, fila e worker no Compose, bucket privado, volumes e healthchecks. Imagem worker com FFmpeg. | Gate C |
| SI-03.2 — Persistência | Entidades, repositories, FK canal, URL `UNIQUE`, migrations revisadas, consulta de canal no domínio correto e limpeza/isolamento dos testes afetados. | 03.1 |
| SI-03.3 — Storage adapter | Criar/assinar/listar/concluir/abortar multipart, HEAD, URLs GET, chaves, endpoint público/interno e integração real com MinIO. | 03.1 |
| SI-03.4 — Pré-cadastro/upload | Serviços de ownership, controllers finos, DTOs/erros/OpenAPI, rascunho imediato, lotes de URLs, limites e aborto. Não receber arquivo pela API. | 03.2 + 03.3 |
| SI-03.5 — Conclusão/fila | Validar objeto/partes/tamanho, persistir processing e agendamento durável, idempotência e resposta sem aguardar FFmpeg. Indisponibilidade da fila não pode perder o job. | 03.4 |
| SI-03.6 — Worker | Consumer delegando serviço, streaming para temporários, ffprobe, thumbnail, normalização aprovada e ready somente após outputs válidos. | 03.5 |
| SI-03.7 — Recuperação | Retries/backoff/falha terminal, transições condicionais, geração, restart/jobs duplicados, reconciliação e cleanup. | 03.6 |
| SI-03.8 — Leitura/stream/download | URL estável, matriz de acesso, assinaturas e inline/attachment, Range pela estratégia aprovada e tratamento de estados não prontos. | 03.2 + 03.3 + 03.4 |
| SI-03.9 — Fluxo/carga | Infra real, fixtures válidas/inválidas, falhas distribuídas, transferência real de 10GB e responsividade da API. | 03.5 + 03.6 + 03.7 + 03.8 |
| SI-03.10 — Fechamento | OpenAPI, documentação real, evidências/progresso, DoD, revisão dos critérios e preparação de PR para dev. | 03.9 |

Retries básicos pertencem aos SIs de fila e worker; SI-03.7 endurece e valida o comportamento, não deixa esses SIs inicialmente inseguros.

### Ciclo de cada SI

1. Escrever os testes relevantes primeiro e reproduzir a falha esperada.
2. Implementar o mínimo necessário, respeitando rules e separação de responsabilidades.
3. Executar testes relacionados, typecheck e lint; integrar os resultados dos subagents quando houver.
4. Atualizar progresso com status, comandos, resultados e impedimentos reais.
5. Fazer commit curto e focado na branch de trabalho, conforme autorização da execução.
6. Avançar somente quando os testes e critérios do SI estiverem verdes.

## 7. Orquestração por subagents

**Recomendação: paralelizar domínios independentes, mantendo o agente principal como coordenador dos gates, contratos, integração e verificação.** Não paralelizar apenas porque há vários SIs.

| Momento | Distribuição possível | Condição |
| --- | --- | --- |
| Discovery | Backend/infra e workflow/documentação | Leitura independente; essa exploração já foi realizada no planejamento. |
| Research | Até três pesquisas: fila; upload/storage; processamento/streaming | Mesma etapa research. Coordenador consolida trade-offs e decisões com o usuário. |
| Implementação | SI-03.2 persistência e SI-03.3 storage | SI-03.1 integrado e verde; contratos aprovados; arquivos distintos. |
| Implementação | SI-03.8 leitura versus SI-03.6–03.7 worker/recuperação | Dependências de cada ramo verdes e nenhuma disputa de ownership de arquivos. |
| Revisão | Segurança/autorização e rastreabilidade/cobertura | Revisões read-only sobre snapshot estável; correções integradas pelo coordenador. |

### Regras de delegação

- Cada despacho fornece objetivo, contratos aprovados, dependências, arquivos permitidos/proibidos, testes, critérios de aceite e relatório esperado.
- Agentes de leitura do pipeline são despachados internamente pela skill adaptada. Não exigir invocação direta pelo usuário.
- `Explore` é somente leitura. Implementação delegada exige agente com ferramentas de edição; na ausência dele, o coordenador implementa sequencialmente.
- O coordenador mantém ownership dos arquivos compartilhados: Compose, manifest/lockfile, `AppModule`, configuração global, helpers de teste e documentos canônicos/progresso.
- Não executar edição do mesmo arquivo, instalação de dependências ou lint com `--fix` simultaneamente na mesma árvore.
- Usar worktrees/ambientes isolados apenas quando necessários e autorizados; não trocar/resetar a branch do usuário.
- Testes com DB/fila/storage compartilhados permanecem serializados. `--runInBand` serializa um processo Jest, não vários processos disparados por agentes diferentes.
- Paralelizar testes externos somente com banco, namespace de fila e bucket/prefixo exclusivos, incluindo cleanup. O teste de 10GB exige execução exclusiva para não contaminar métricas.
- Revisar resumos/diffs, resolver conflitos e executar verificação integrada antes de liberar SIs dependentes.
- **Context → validate → resolve → build e gates de aprovação continuam sequenciais.** Paralelismo interno não permite saltar suas dependências.

## 8. Áreas de código e documentação

### Arquivos existentes a modificar ou reutilizar

- [nestjs-project/package.json](nestjs-project/package.json): dependências/scripts aprovados, preservando os comandos herdados.
- [nestjs-project/compose.yaml](nestjs-project/compose.yaml): storage, fila e worker separados.
- [nestjs-project/src/app.module.ts](nestjs-project/src/app.module.ts): registrar control plane de vídeos sem consumer do worker na API.
- [nestjs-project/src/config/env.validation.ts](nestjs-project/src/config/env.validation.ts): variáveis e validação de storage/fila/limites.
- [nestjs-project/src/database/data-source.ts](nestjs-project/src/database/data-source.ts): configuração de entidades/migrations conforme o padrão atual.
- [nestjs-project/src/channels/channels.service.ts](nestjs-project/src/channels/channels.service.ts): consulta de canal por usuário e responsabilidade do domínio.
- [nestjs-project/src/test/create-test-data-source.ts](nestjs-project/src/test/create-test-data-source.ts): limpeza child-first e configuração segura de teste.
- [nestjs-project/src/common/filters/domain-exception.filter.ts](nestjs-project/src/common/filters/domain-exception.filter.ts): reutilizar sem alterar o envelope herdado.
- [CLAUDE.md](CLAUDE.md), [nestjs-project/CLAUDE.md](nestjs-project/CLAUDE.md) e [nestjs-project/README.md](nestjs-project/README.md): módulos, endpoints, worker, fila, storage e comandos reais; atualizar equivalentes Copilot.
- [scripts/sync-openapi.sh](scripts/sync-openapi.sh): reutilizar quando necessário para a sincronização contratual existente, sem desenvolver UI.

### Novas áreas propostas

O plano canônico fechará caminhos exatos após o research: módulo de vídeos com entidades/repositories/DTOs/serviços/controllers; módulo storage; processamento e publicação de jobs; entrypoint separado do worker; configurações específicas; migrations; Dockerfile worker; testes unitários e de integração junto aos fontes, e e2e na área de testes existente.

Não criar estruturas apenas para antecipar funcionalidades das fases posteriores. Regras de negócio/ownership pertencem a services; controllers, guards e consumers delegam.

## 9. Estratégia de testes e evidências

| Camada/cenário | Verificação |
| --- | --- |
| Unit | Branches de serviço, estado, validações de domínio, parsing e configuração; mocks nas fronteiras adequadas. Não testar controllers isoladamente. |
| Banco real | FK, defaults, URL única, tipos/tamanho, transições, concorrência, outbox quando aprovada e regressão Fase 02. |
| Migrations | Up/down em banco descartável com `synchronize: false`; nunca reverter banco real para testar. |
| MinIO real | Multipart/ETags, lotes, expiração/renovação, assinatura para endpoint correto, conclusão/tamanho, abort e proteção por proprietário. |
| Broker/worker real | Fixture conhecida → ready, duração/dimensões e thumbnail decodificável; inválido → failed; curto/rotacionado; jobs repetidos; kill/restart; indisponibilidade de fila; cleanup. |
| HTTP e2e | JWT, ownership, ValidationPipe, envelope herdado, rascunho imediato, conclusão assíncrona e repetição idempotente. |
| Streaming | Seguir resolução/redirect e testar o destino: `206`, `Content-Range`, bytes corretos, range inválido `416`, HEAD e acesso sem Range. Não chamar redirect de `206`. |
| Download | `Content-Disposition: attachment`, tamanho e bytes corretos. |
| 10GB/performance | Upload multipart real no limite exato aprovado, rejeição acima do limite, conclusão, processamento e responsividade da API durante transferência. |

### Evidência de 10GB

- Gerar fixture sob demanda, sem versionar arquivo gigante nem bufferizar o arquivo inteiro no cliente/API.
- Usar vídeo válido se o cenário comprovar também processamento; teste apenas de metadados/tamanho não substitui transferência real.
- Registrar tamanho, checksum quando aplicável, conclusão no storage, thumbnail/estado final, tempos, memória, CPU e disco da API/worker.
- Medir chamadas concorrentes à API e comparar com baseline. Definir limiar objetivo no research antes do benchmark, sem atribuí-lo ao enunciado como requisito original.
- Separar suites rápidas com fixtures pequenas do teste de carga reproduzível de 10GB, obrigatório antes da entrega.
- Reservar espaço para original, temporários e outputs; execução exclusiva e sem carga de outros agentes.

### Comandos de verificação

Executar a partir da pasta backend. Comandos Node/npm sempre dentro do container; os comandos abaixo são instruções para a execução futura, não evidências de execução neste planejamento.

- Infraestrutura: `docker compose config`, `docker compose ps` e `docker compose exec db pg_isready -U streamtube`; verificar também readiness funcional de storage/broker após sua escolha.
- Inspeção do banco: `docker compose exec -T db psql -X -w -U streamtube -d streamtube -v ON_ERROR_STOP=1 -P pager=off -c "BEGIN READ ONLY; SELECT current_database(), current_setting('transaction_read_only'); SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog', 'information_schema') ORDER BY table_schema, table_name; COMMIT;"`. Essa leitura não executa migrations nem comprova isolamento dos testes.
- Migrations: `docker compose exec nestjs-api npm run migration:run`, no estágio apropriado e banco correto.
- Suíte completa unit/integração: `docker compose exec nestjs-api npm test -- --runInBand`.
- Integração: `docker compose exec nestjs-api npm run test:integration`.
- E2E: `docker compose exec nestjs-api npm run test:e2e -- --runInBand`.
- Typecheck: `docker compose exec nestjs-api npx tsc --noEmit`.
- Lint: `docker compose exec nestjs-api npm run lint`; revisar alterações automáticas e excluir cosmética fora do escopo.
- Build: `docker compose exec nestjs-api npm run build` e bootstrap efetivo do worker, verificando FFmpeg/ffprobe e assets no container final.
- OpenAPI: `docker compose exec nestjs-api npm run openapi:export`; revisar o diff e preservar contratos herdados.

## 10. Fechamento e checklist de aceite

- [ ] Research com decisões resolvidas e justificadas, sem tratar recomendações deste roteiro como escolhas já confirmadas.
- [ ] Contexto, validação `clean`, referências de bibliotecas, plano com SIs/specs e progresso na pasta canônica.
- [ ] Upload real até 10GB sem transportar o arquivo pela API e rascunho criado no início.
- [ ] Fila, storage e worker reais subindo via Compose.
- [ ] Migration e entidade ligadas ao canal, URL única e ciclo técnico refletido no banco.
- [ ] Metadados, thumbnail, streaming e download funcionais e testados.
- [ ] Suíte relevante e completa, typecheck e lint verdes; build/worker verificados.
- [ ] Documentação de IA, OpenAPI e instruções de execução coerentes com arquivos e comportamentos existentes.
- [ ] Portabilidade Copilot versionada e demonstrável, com workflow e artefatos equivalentes.
- [ ] Matriz requisito do desafio → TD → SI → teste/evidência → código, sem itens obrigatórios descobertos.
- [ ] Revisão final de diff, segredos, conflitos e scope; commits na branch de trabalho e PR para `dev`, nunca commit direto em `main`.

**Conclusão da fase exige evidências.** `clean` certifica coerência documental verificada, não runtime; SI concluído, teste verde e biblioteca/binário executável exigem suas provas específicas. Não confundir referência de fonte/metadados OCI com imagem construída. Se Context7/documentação, acesso ao banco via `psql` ou infraestrutura estiverem indisponíveis, registrar o bloqueio e interromper somente o gate afetado. Testes de build/interop/10GB ainda não executados permanecem aceite obrigatório dos SIs/entrega, não bloqueios documentais artificiais.
