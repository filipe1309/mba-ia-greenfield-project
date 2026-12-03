# Preflight do desafio — Fase 03

**Data:** 2026-11-29

**Status vigente:** Gate A previamente verificado no roteiro adaptado; Gate B com direções aprovadas; Gate C **bloqueado por 2 escolhas/especificações materiais abertas (`AMB-7`, `OQ-2`)**. OQ-4 documentalmente resolvida, interop runtime não verificada. Gate D não iniciado. Fixtures pequenas permitidas após Gate C; bind mounts host em override local futuro autorizados, sem alterar Docker Desktop global. Testes10GB continuam obrigatórios na entrega e gated por orçamento medido; último espaço observado de11,29GB na VM não comprova orçamento global.

**Roteiro:** [plano-execucao-desafio-fase-03.md](plano-execucao-desafio-fase-03.md).

Este registro contém evidências da tentativa de execução e a aprovação posterior das direções técnicas. Não substitui os artefatos canônicos de research, contexto, validação, plano ou progresso de SIs. A aprovação condicional de direção não comprova implementação, runtime nem resolução das lacunas técnicas.

## Verificações executadas

| Verificação | Resultado observado |
| --- | --- |
| Branch atual | `feature/f3-upload-video-processing`; preservada, sem checkout, reset ou commit. |
| Árvore inicial | Apenas o roteiro não rastreado. Seu conteúdo foi preservado. |
| HEAD | `7ddc013`, documentação do desafio da Fase 03. |
| Origem Git Flow | Não existe ref `dev`, local ou remota disponível. `git merge-base --is-ancestor dev HEAD` falhou com código 128. `origin/main` é ancestral de HEAD, verificado com código 0. Não foi criada branch para encobrir a divergência. |
| VS Code instalado | `1.135.0`, commit `08d4889f9ec4a1685d257b9b95de036c8e1ce1e5`, arquitetura `arm64`. |
| Compose | `docker compose -f nestjs-project/compose.yaml config --quiet` terminou com código 0. Não prova readiness dos serviços. |
| Docker | Contexto `default`. `docker version --format '{{.Server.Version}}'` falhou: daemon inacessível em `unix:///var/run/docker.sock`. |
| Customizações rastreadas | 6 arquivos de agentes, 23 arquivos de skills e 17 rules em `.claude/`; nenhum arquivo rastreado em `.github/` ou `.vscode/`. A ausência dessas duas pastas não prova incompatibilidade. |
| Context7 | Uma conexão falhou ao iniciar, com código 127. A conexão alternativa resolveu `/microsoft/vscode-docs` e respondeu à consulta sobre descoberta de customizações e configuração MCP. Portanto, houve consulta documental real, mas não foi demonstrada configuração reproduzível no fork. |
| DBCode | A listagem retornou somente uma conexão chamada `FC - PGVector`, sem vínculo confirmado com StreamTube. A consulta de conexão padrão do workspace retornou `undefined`. Nenhuma consulta SQL foi feita ao banco não identificado. |

## Retomada após disponibilização do Docker

Em 2026-11-29, o usuário informou que iniciou o Docker e autorizou a criação das branches necessárias ao Git Flow.

| Verificação/ação | Evidência atual |
| --- | --- |
| Docker | Daemon acessível, versão `20.10.23`. Bloqueio inicial de acesso ao daemon resolvido. |
| Refs remotas | A consulta a `origin` não encontrou `dev`; `upstream` possui `dev` em `0b82246`. Essa ref foi buscada sem alterar a árvore de trabalho. |
| Base do upstream | `upstream/dev` é ancestral de HEAD; comparação `upstream/dev...HEAD` retornou `0 42`. Não foi necessário merge ou rebase. |
| Git Flow local | Criada `dev` a partir de `main` em `8459b2f`. `git merge-base --is-ancestor dev HEAD` terminou com código 0. A base de integração contém o estado atual de `main`, em vez de retroceder à base mais antiga do upstream. |
| Branch de trabalho | Mantida `feature/f3-upload-video-processing`, sem checkout, reset, rebase ou commit. Nenhum push foi realizado. |
| Infraestrutura | Executado `docker compose -f nestjs-project/compose.yaml up -d --build`. PostgreSQL e Mailpit ficaram `healthy`; o container da API ficou em execução com o comando herdado `tail`, sem iniciar servidor HTTP. |
| PostgreSQL | `pg_isready -U streamtube` respondeu `accepting connections`. Isso comprova readiness, não inspeção do schema nem isolamento de testes. |
| Mailpit | Endpoint `http://localhost:8025/livez` consultado com `curl --fail`; código 0. Healthcheck do container também ficou saudável. |
| Runtime | Dentro do container: Node `v25.6.0`, npm `11.8.0`. |
| Dependências/configuração local | Antes da inicialização, as pastas de dependências e o arquivo de ambiente do backend estavam ausentes. Não houve instalação ou criação de configuração nesta retomada. |
| DBCode | Reconsultado: conexão padrão do workspace continua `undefined`; apenas `FC - PGVector` está cadastrada, sem identificação confirmada como banco deste projeto. |

Naquela retomada, Docker e a base Git Flow local deixaram de bloquear a execução. O acesso MCP ao banco e a confirmação de isolamento dos testes ainda estavam pendentes, além das verificações de portabilidade e baseline. A substituição do acesso ao banco foi aprovada posteriormente, conforme o registro abaixo.

## Substituição aprovada: PostgreSQL via psql

Em 2026-11-29, o usuário aprovou usar `psql` dentro do container `db` em lugar de DBCode/MCP de banco, mantendo Context7 para documentação. O [roteiro](plano-execucao-desafio-fase-03.md) foi ajustado; o enunciado original foi preservado. Essa adaptação não comprova o funcionamento de MCP Postgres nem garante equivalência para a avaliação do desafio.

Documentação consultada via Context7: ID `/websites/postgresql`, [psql do PostgreSQL 17](https://www.postgresql.org/docs/17/app-psql.html) e [BEGIN](https://www.postgresql.org/docs/17/sql-begin.html). Confirmados o uso de `-X`, execução não interativa via `-c` e transação `READ ONLY`.

Consulta executada com `docker compose -f nestjs-project/compose.yaml exec -T db psql -X -w -U streamtube -d streamtube -v ON_ERROR_STOP=1 -P pager=off`, contendo apenas leitura de identidade, versão, catálogo de tabelas e nomes de bancos, entre `BEGIN READ ONLY` e `COMMIT`. Código de saída 0.

| Evidência | Resultado |
| --- | --- |
| Banco e papel | `streamtube`, `streamtube`. |
| PostgreSQL real | `17.11 (Debian 17.11-1.pgdg13+2)`. |
| Modo da transação | `transaction_read_only = on`. |
| Tabelas fora dos schemas de sistema | Nenhuma retornada. Não foram presumidas tabelas existentes pelo código. |
| Bancos não template | `postgres` e `streamtube`; nenhum banco descartável de teste existente foi identificado. |

**Acesso ao banco comprovado via psql.** Nenhum dado pessoal foi consultado, nenhuma tabela foi alterada e nenhuma migration foi executada. A ausência de tabelas não autoriza executar testes destrutivos no banco principal. Gate A continua pendente de isolamento de teste, dependências/configuração, baseline e demonstração de portabilidade.

## Segurança do banco de teste

A inspeção de [create-test-data-source.ts](../nestjs-project/src/test/create-test-data-source.ts) confirmou:

- O banco vem de `DB_DATABASE`, com fallback `streamtube`; não de `DB_NAME`.
- `synchronize` é `true` por padrão.
- `cleanAllTables()` executa `DELETE` sobre tokens, canais e usuários.

A inspeção de [migrations.integration-spec.ts](../nestjs-project/src/database/migrations.integration-spec.ts) confirmou `DROP TABLE ... CASCADE` no início da suíte, incluindo a tabela de migrations.

**API parada não torna esses testes seguros:** os dados persistidos continuam sujeitos à exclusão. Antes de executar qualquer suíte com infraestrutura, é necessário confirmar um banco descartável exclusivo e que todos os caminhos de configuração de testes e aplicação apontam para ele. Não executar migrations de teste, limpeza ou reversão no banco do usuário.

## Portabilidade: documentação consultada

Consulta Context7 realizada em 2026-11-29, ID `/microsoft/vscode-docs`, sobre suporte a instruções, rules, skills, agentes e MCP. Referências oficiais retornadas:

- [Compatibilidade Claude — VS Code 1.109](https://github.com/microsoft/vscode-docs/blob/main/release-notes/v1_109.md): descoberta de `CLAUDE.md`, `.claude/rules`, `.claude/agents` e `.claude/skills`, sem duplicar configurações.
- [Configuração MCP](https://github.com/microsoft/vscode-docs/blob/main/docs/agents/reference/mcp-configuration.md): diferencia o formato nativo `mcpServers` do formato editor-managed `servers`; documenta configuração de repositório em `.mcp.json`.

A versão instalada é posterior à introdução da compatibilidade documentada. Isso não comprova, por si só, descoberta de todas as skills, equivalência das ferramentas usadas nos corpos das skills nem despacho interno reproduzível dos agentes. Esses itens ainda devem ser demonstrados e documentados no mapa de portabilidade. Não foram criadas cópias de skills/rules nem configurações MCP baseadas em suposições.

## Bloqueios e retomada

1. Daemon Docker e readiness da infraestrutura verificados na retomada. Manter o servidor HTTP parado até a etapa apropriada.
2. Acesso ao PostgreSQL comprovado via `psql` em transação somente de leitura, conforme substituição aprovada. Configuração DBCode/MCP de banco deixa de ser bloqueio deste roteiro.
3. Confirmar isolamento descartável do banco antes dos testes destrutivos.
4. Base Git Flow local criada com autorização: `dev` em `8459b2f`, ancestral da feature preservada. Publicação da branch no fork ainda não realizada.
5. Concluir a demonstração e o mapa versionado de portabilidade, incluindo despacho interno de agentes e configuração MCP reproduzível sem segredos.
6. Retomar readiness, dependências resolvidas, baseline, compilação e lint dentro do container. Somente liberar Gate A com evidências.

## Baseline isolado — continuação

Após a autorização para continuar, foi criado o banco novo `streamtube_test_phase03_preflight_20261129` com `createdb` dentro do container `db`. A criação terminou com código 0 e a inspeção inicial confirmou zero tabelas. O banco principal `streamtube` foi mantido fora dos testes.

As duas variáveis foram definidas explicitamente nos comandos de testes: `DB_NAME` para aplicação/CLI e `DB_DATABASE` para o helper de integração. Host `db`, Mailpit `mailpit`, `NODE_ENV=test`; JWTs usam valores exclusivos de teste, sem criação de configuração de produção.

| Verificação | Resultado observado |
| --- | --- |
| Dependências | `npm ci --no-audit --no-fund` executado no container via tarefa: 1020 pacotes instalados em 3 minutos. Manifest e lockfile herdados não foram editados. Tentativas iniciais pelo terminal não produziram saída conclusiva; não foram usadas como evidência de sucesso. |
| Versões resolvidas | `npm ls --depth=0`: NestJS core 11.1.16, TypeORM 0.3.28, Jest 30.3.0, TypeScript 5.9.3. |
| Typecheck | Primeira tentativa antes da instalação não encontrou o TypeScript e falhou; repetição após `npm ci` passou via tarefa `backend: typecheck (Docker)`. |
| Migrations | Duas migrations herdadas aplicadas com sucesso somente no banco descartável. |
| Unit + integração completos | 22 suítes passaram e 1 falhou; 143 testes passaram e 1 falhou. Erro de enum já existente na suíte de migrations; Gate A não liberado. |
| Handles | Jest não encerrou após a falha; PID 250 identificado no container e encerrado com `SIGTERM`. Sem aprovação artificial por `--forceExit`. |
| Lint | `npm run lint -- --no-fix` falhou com código 1: 150 erros e 40 warnings herdados. Nenhum autofix executado. |
| Banco principal | Consulta final somente de leitura retornou zero tabelas de aplicação em `streamtube`, preservando o estado inicial. |
| Portabilidade | [Mapa original → equivalente](copilot-portability.md) criado. `plan-reader` despachado pelo coordenador com argumento `3` e retornou o escopo esperado. Não comprova ainda todos os agentes ou configuração Context7 reproduzível. |

As tarefas foram registradas em [.vscode/tasks.json](../.vscode/tasks.json). O baseline isolado exige o banco descartável existente; a cadeia não chegou a E2E/build porque interrompeu na falha da suíte completa. Os valores de autenticação nessa tarefa são exemplos exclusivos de teste, não credenciais de produção.

**Estado daquela tentativa:** Gate A bloqueado por falhas preexistentes de testes e lint. As duas correções foram registradas em [baseline-backend-issues.md](baseline-backend-issues.md) como escopo separado; naquela tentativa nenhuma correção de fontes herdados, research ou implementação de vídeos havia sido iniciada.

**Não executados naquela tentativa:** E2E, build, bootstrap HTTP/worker e benchmark de 10GB. E2E/build foram executados posteriormente, conforme a atualização abaixo. Configuração reproduzível de Context7 no fork e verificação dos demais agentes continuam pendentes. Não declarar Gate A, validation `clean` ou SI da Fase 03 concluído com esses bloqueios.

## Correções do baseline — 2026-11-29

Implementados exclusivamente BL-01 e BL-02, com evidências e inventário em [baseline-backend-issues.md](baseline-backend-issues.md). Nenhum trabalho de research/implementação da Fase 03, alteração de branch, commit ou push.

| Verificação fresca | Resultado |
| --- | --- |
| Migrations RED | Enum residual reproduzido antes da correção; 1 teste falhou/1 passou; teardown reteve o pool. Jest PID 2834 identificado e encerrado com `SIGTERM`, sem `--forceExit`. |
| Migrations GREEN | Limpeza do enum somente na suíte; `destroy()` em `finally`; duas execuções consecutivas com 3/3 testes, código 0 e encerramento natural. CLI entre elas confirmou ausência de migrations pendentes. |
| Testes afetados | 10 suítes/87 testes passaram, código 0. |
| Unit + integração completos | 23 suítes/145 testes passaram, código 0. |
| E2E completos | 3 suítes/52 testes passaram, código 0. |
| Typecheck | `npx tsc --noEmit`, código 0. |
| Lint completo | `npm run lint` e execução adicional `--no-fix`: código 0, zero erros/warnings. Regras preservadas. |
| Build | `npm run build`, código 0. |
| Banco principal | Consulta final em transação `READ ONLY`, código 0: `streamtube`, `read_only = on`, zero tabelas de aplicação, como antes dos testes. |
| Banco descartável | Quatro tabelas de domínio, histórico das duas migrations e enum presentes ao final. Todos os testes/CLI injetaram ambas as variáveis `DB_NAME`/`DB_DATABASE` no container. |
| Handles e escopo | Nenhum Jest remanescente. Migrations históricas, ESLint global, manifest e lockfile sem diff. Branch preservada. |

Os avisos herdados de Node (`--localstorage-file`) e depreciação do `pg` não bloquearam a saída natural nem os comandos; não são warnings de lint. Não houve alteração de dependências para escondê-los.

**Naquela verificação:** BL-01 e BL-02 encerrados; baseline técnico backend verde. Ainda faltava demonstrar os agentes e configurar Context7 reproduzível no fork, tratados na reconfirmação abaixo.

## Reconfirmação e Gate A — 2026-11-29

Após as alterações recentes nos testes/helpers, o baseline completo foi novamente executado no banco descartável pela tarefa `backend: baseline isolated (Docker)`: migrations sem pendências, 23 suítes/145 testes unitários e integração, 3 suítes/52 testes E2E, typecheck, lint e build terminaram com marcadores de código 0. Resultados anteriores não foram usados como substituto dessa reconfirmação.

Context7 HTTP adicionado em [.mcp.json](../.mcp.json), sem segredos, preservando a entrada Postgres herdada. Handshake `initialize` e chamada MCP real `tools/call` para `resolve-library-id` no endpoint configurado terminaram com código 0; servidor Context7 4.9.1 retornou `/websites/postgresql`. Configuração e limites estão documentados no [mapa de portabilidade](copilot-portability.md). Não foi alegado que a nova entrada foi automaticamente recarregada nesta sessão; ferramentas Context7 já disponíveis foram usadas para a documentação oficial.

Todos os seis agentes de leitura foram despachados pelo coordenador em diagnóstico read-only. As respostas incluíram leitura de fontes existentes e abortos esperados pela ausência de decisões da fase 3. Isso demonstra acesso e despacho, não research concluído ou contexto consolidado.

**Gate A verificado para o roteiro adaptado:** Git Flow local, infraestrutura pronta, acesso real ao banco via `psql`, isolamento, dependências resolvidas, baseline verde, mapa de portabilidade e Context7 reproduzível demonstrados. Documentos/configuração estão na árvore de trabalho, ainda sem commit/push; versionamento no fork só pode ser declarado após commit. A divergência aprovada de MCP Postgres permanece explícita.

**Gate B — consolidação inicial em 2026-11-29:** [decisions/technical-decisions-phase-03-videos.md](decisions/technical-decisions-phase-03-videos.md) consolidou os três relatórios de research em 12 TDs candidatos. Naquela escrita, o artefato sozinho não aprovava escolhas nem encerrava Gate B; nenhum contexto, plano/build de fase ou implementação havia sido iniciado. A aprovação explícita posterior está registrada abaixo, sem transformar lacunas de imagens, runtime/interoperabilidade ou benchmark em evidências resolvidas. Bootstrap HTTP/worker da Fase 03 e benchmark de 10GB ainda não executados; sem commit.

## Aprovação das direções do Gate B — 2026-11-29

O usuário respondeu **“aprovado”** à pergunta exata: **“Aprova as recomendações como direção técnica, mantendo imagens, versões e compatibilidade como pendências a resolver no planejamento? O acesso anônimo continuará fora do escopo salvo aprovação explícita.”**

Registradas as 12 direções condicionais no [artefato de decisões](decisions/technical-decisions-phase-03-videos.md): **A em todos os TDs, exceto TD-08 B**. O frontmatter `status: decided` significa direção aprovada, não runtime certificado, contexto pronto, validation `clean` ou autorização para tratar candidatos como parâmetros finais.

- **TD-04 A:** condicionada à comprovação de source-build/disponibilidade e à revisão de licença, segurança e manutenção. O usuário não certificou licença/risco jurídico, imagens, digests ou suporte ARM64/AMD64.
- **TD-11 A:** owner-only, incluindo download da representação de playback recomendada, não do original; matriz detalhada de autorização ainda pendente. Acesso anônimo continua fora do escopo salvo aprovação explícita.
- **Limites preservados:** pins exatos e compatibilidade BullMQ/Nest/ioredis, SDK/MinIO e FFmpeg; imagens/builds/encoders/filtros/licenças; matriz de mídia/browsers, HDR/interlacing/downmix; retenção/recovery/retries/leases/cleanup; quotas, caps e budgets de recursos; limiares, fixture válida e execução do benchmark de 10GB. Nenhum desses detalhes foi aprovado ou comprovado pela resposta.

**Estado naquela aprovação:** Gate B com direções aprovadas e pendências técnicas abertas; Gate C em início de consolidação, com `/plan-context phase-03-videos` (ou `03`) como próximo passo, seguido de `plan-validate → plan-resolve`. Aquele registro não criava nem comprovava contexto pronto ou plano consolidado. **Gate D não iniciado naquela atualização:** sem implementação da Fase 03, bootstrap HTTP/worker ou benchmark de 10GB.

## Gate C — contexto, resolve e revalidação — histórico anterior ao ajuste de estágio

Atualização cronológica posterior à aprovação acima, sem apagar a tentativa inicial ou converter aprovação em evidência de execução:

- [Contexto canônico](phases/phase-03-videos/context.md): `kind: phase`, `name: phase-03-videos`, **445 linhas verificadas nesta revisão**, 9 capacidades cobertas e 12 TDs decididos. Não se usa a contagem antiga de 385 nem se cria diretório com prefixo duplicado.
- Resolve já aplicado: **12 Revisions/políticas aprovadas**, A preservada salvo TD-08/B; **11 issues resolvidas** no ledger, não 12. Seleção documental/aceite de políticas não certifica capacidade, binários ou integração. [Decisões](decisions/technical-decisions-phase-03-videos.md) e [cache documental](phases/phase-03-videos/library-refs.md) permanecem intactos nesta atualização.
- [Revalidação canônica](phases/phase-03-videos/validation.md): leitura integral do contexto e das duas skills do pipeline, **9/9 mtimes reais coincidentes**, nenhuma fonte mais nova; uma única slice da fase entre 8 candidatos, nenhuma regra customizada. Checks aplicáveis executados; **`status: dirty`, 3 abertas**, todos os **11 IDs resolvidos** e o histórico preservados.
- **AMB-7:** planejamento ainda precisa fechar capacidade/reserva global do dispositivo VM, estimativa conservadora O/T/H e envelopes API/Redis/storage. **OQ-2:** proveniência, autenticação PGP de fonte, pin externo x264, cadeia/build ARM64 e binários/encoders/filtros finais não comprovados. **OQ-4:** interoperabilidade real MinIO/SDK para multipart/MD5/manifesto/HEAD/CORS/Range/cleanup não comprovada. Não foram inventados novos IDs para os gaps operacionais.
- Esses itens bloqueiam Gate C e `/plan-build phase-03-videos`; o plano final e Gate D não foram iniciados nesta passagem. Próximo ciclo canônico: `/plan-resolve phase-03-videos` → `/plan-validate phase-03-videos`; só depois de `clean` cabe o build. Aceite operacional permanece necessário mesmo para políticas já resolvidas.

## Infraestrutura fresca — somente leitura, terminal principal — 2026-11-29

Evidência operacional registrada **somente neste preflight**: não altera o contexto, suas fontes/mtimes, decisões ou cache, e não amplia o escopo context-only da validação. O Gate A permanece **previamente verificado**, não alegadamente reexecutado por estes comandos; readiness de containers não prova API HTTP/worker nem os testes da Fase 03.

| Observação | Resultado e limite da evidência |
| --- | --- |
| Executável e daemon reais | `/usr/local/bin/docker`; daemon **20.10.23**, arquitetura **aarch64**, **4 CPUs**, **8.233.017.344 bytes RAM**. Valores reconfirmados no terminal principal por `docker info`, somente leitura; não definem reservas/envelopes aprovados. |
| Compose fresco | `db` e `mailpit` **healthy**, `nestjs-api` **Up**. API mantém a condição herdada de execução com `tail` informada na observação anterior; `Up` não demonstra bootstrap HTTP, consumer ou FFmpeg. Nenhum serviço foi iniciado/reconfigurado por esta passagem. |
| Observação anterior fresca informada nesta retomada | `exec -T nestjs-api df -Pk /tmp /app`: overlay **61.202.244 KiB total**, **52.075.764 KiB usados**, **5.985.156 KiB disponíveis**, **90%**. Disponível = **6.128.799.744 bytes**, aproximadamente **6,13 GB decimais**. Leitura de `/tmp` válida; `/app` ausente levou a **exit 1**, não a sucesso integral do comando. |
| Reconfirmação nesta passagem | Mesmo comando read-only pelo executável absoluto: overlay **61.202.244 KiB total**, **52.180.644 KiB usados**, **5.880.276 KiB disponíveis**, **90%**. Disponível = **6.021.402.624 bytes**, aproximadamente **6,02 GB decimais**. `df: /app: No such file or directory`; **DF_COMMAND_EXIT=1**. Não descartar `/tmp` válido nem atribuir capacidade a `/app` inexistente. Espaço livre varia; não se presume causa para a diferença entre leituras. |
| Host versus VM | Os **80 GiB livres no host**, observados anteriormente, **não** medem o dispositivo VM/overlay e não podem substituir o `df` no container. `/tmp` comprova disponibilidade daquele filesystem observado, não de um volume scratch dedicado futuro ou do volume MinIO ainda não medido. |

**Bloqueio operacional explícito:** ambas as leituras VM dão **menos de 10.000.000.000 bytes**, necessários **apenas para a fixture válida de 10GB**. Portanto, o filesystem observado não comporta sequer essa fixture isolada; muito menos prova reserva para fixture + original/storage + multipart + output + temporários + headroom e demais serviços. Sem assumir O≤I, scratch40GB como reserva mágica ou RAM/CPU totais como disponibilidade exclusiva.

**Remediação necessária antes de gerar a fixture ou executar os gates pesados:** expandir o armazenamento da VM Docker **ou** obter aprovação de um volume dedicado para fixture/scratch, com capacidade efetiva verificada e orçamento global coerente; medir também os dispositivos dos demais volumes e definir O/T/H/envelopes/admission. A segunda opção é uma alternativa a aprovar, não configuração já autorizada/criada, e não elimina as reservas do storage nem os demais gates. **Nenhuma limpeza destrutiva/prune, expansão ou criação de volume foi realizada.**

Proveniência/PGP/pin x264/build-chain e interoperabilidade continuam pendentes, independentemente da remediação de disco. **Não executados nesta atualização:** geração/transferência de 10GB, download de fontes, pull/build de imagens, instalação de pacotes, bootstrap HTTP/worker, teste/benchmark, commit ou push. Somente os dois documentos autorizados foram escritos; contexto, decisões, cache e código preservados.

## Reconfirmação após liberação de espaço — 2026-11-29

O usuário informou que liberou mais espaço para o Docker. O daemon respondeu com **4 CPUs e 12.544.540.672 bytes de RAM**. Os três containers existentes estavam parados; `docker compose start` os restabeleceu, sem recriação, migrations ou bootstrap HTTP. PostgreSQL e Mailpit ficaram `healthy`; API `Up` mantém apenas o processo herdado do container.

A leitura conclusiva `exec -T nestjs-api df -Pk /tmp` terminou com código 0: overlay **61.202.244 KiB total**, **47.038.388 KiB usados**, **11.022.532 KiB disponíveis**, **82%**. Disponível = **11.287.072.768 bytes**, aproximadamente **11,29 GB decimais**. A capacidade total não aumentou nesta leitura; houve aumento do espaço livre observado.

**Melhoria confirmada, orçamento ainda não demonstrado:** agora cabe a fixture de 10GB isoladamente, mas restariam somente cerca de 1,29GB nesse filesystem. Isso não comprova espaço para outra cópia no storage, output, temporários, builds e headroom. Nenhuma fixture, pull/build ou limpeza foi executada nessa reconfirmação. A alternativa de remediação antes pendente de aprovação foi posteriormente escolhida pelo usuário: bind mounts de host em override local futuro, conforme o registro abaixo; expansão global não é a direção autorizada.

## Ajuste documental aprovado — fixtures pequenas e bind mounts locais — 2026-11-29

**Origem:** usuário aceitou a recomendação **“avançar com fixtures pequenas e preparar bind mounts para teste10GB; não mudar DockerDesktop global; Compose localoverride depois; benchmark10GB ainda obrigatório na entrega”**. Esta é autorização para a direção de infraestrutura futura, não prova de capacidade nem criação de configuração. O último `df`/RAM acima é histórico, não reconfirmado por esta edição.

- **Agora, somente documentação:** TD-12/contexto especificam origens host configuráveis sob `/Users` já compartilhado para MinIO/data, worker/scratch e test/fixtures; destinos propostos `/data`, `/scratch`, `/fixtures`, RW restrito/RO consumidores e namespaces exclusivos. Não criados diretórios, override, env, volumes/mounts ou nova infraestrutura. Sem mudança global do Desktop, expansão, prune ou exclusões.
- **Planejamento versus aceite:** Gate C exige receita/proveniência/pins autenticáveis, modelo de recursos/admission e testes planáveis; **não exige build/interop/10GB executados antes de implementar**. `clean` é coerência documental, nunca certificação runtime. SIs devem construir e provar imagens/binários/encoders/filtros/bootstrap/digests, interop/caps/recovery; entrega ainda exige transferência válida10e9 e benchmark3x integral nos limiares aprovados. Nenhum deles executado nesta passagem.
- **Desenvolvimento:** fixtures pequenas explicitamente permitidas **somente após Gate C**, sob admission real. Capacidade insuficiente para10GB não impede esses testes menores após aprovação do plano; também não permite declarar entrega completa sem teste pesado.
- **Gate de capacidade dos testes pesados:** no SI, verificar configuração mesclada, paths existentes/permissões, leitura/escrita/seek e filesystem/dispositivo/capacidade dos mounts no host e nos containers. Somar fixture/original/multipart/scratch input/playback local-remoto/faststart/JPEG/builds/serviços/headroom e reservas ativas **uma vez por dispositivo**. Bind mount usa filesystem host; named volumes/overlay continuam no armazenamento VM. Host80GiB histórico e VM11,29GB não são reservas demonstradas; não assumir O≤I ou orçamento40GB mágico. Se insuficiente, adiar explicitamente sem truncar output nem dispensar10GB.
- **Bloqueios documentais verdadeiros:** **AMB-7** ainda precisa fórmula conservadora O/T/H e envelopes API/Redis/storage, pois CRF23 não limita saída; eventual hard stop por reserva exige falha explícita, sem nova quota inferida. **OQ-2** ainda precisa fonte autenticável/pin exato x264 e receita/proveniência completa do worker/FFmpeg, incluindo método/identidade de autenticação; não fechar com promessa ou hash não autenticado. Não são bloqueios por mera falta de execução futura.
- **OQ-4 resolvida somente documentalmente:** contrato explícito TD-02/03/10 para checksum/manifesto/HEAD/CORS/Range/download/expiry/abort/cleanup e incompatibilidade sem fallback está consolidado no contexto. Testes de MinIO/SDK reais **pendentes e obrigatórios** para os SIs; nenhuma conformidade certificada.
- **Evidência documental nova:** Context7 `/docker/docs` current/main, [bind mounts oficiais](https://docs.docker.com/engine/storage/bind-mounts/), confirma compartilhamento transparente de paths host no Desktop versus volumes geridos no armazenamento Docker. Cache registra mismatch com daemon20.10.23 observado; docs correntes não provam funcionalidades/Compose/mounts efetivos desse ambiente. Sem lookup/pull/build runtime Docker nesta atualização.
- **Revalidação vigente:** contexto completo488 linhas,9/9 capacidades/12TDs, fontes/mtimes reais em ordem decisões/roteiro→cache→contexto→validação; **dirty com2 issues,12 resolvidas**. Histórico3 issues preservado e identificado, não veredito ativo. Gate C/build do plano continuam bloqueados pelas duas especificações genuínas; nenhum plano/SI/progresso criado.
- **Atribuição dos readers corrigida:** a passagem anterior sem ferramenta de subagent emulou contratos na thread principal; não houve despacho externo de `decisions-reader`/`decisions-detail-reader`. Esta revisão usa leituras/verificações diretas, sem alegar invocações.

**Arquivos desta alteração documental:** decisões da Fase03, cache, contexto, validação, este preflight e apenas a explicação de Gate C/aceite no roteiro. Código/Compose/configurações/skills e alterações preexistentes preservados; sem commit/push, instalação, build, fixture, teste de interop ou benchmark.

## Último progresso — resolução→validação documental clean — 2026-11-29

Este registro substitui como **estado ativo** o dirty2 anterior, preservado acima como histórico. Usuário aprovou expressamente a receita pesquisada e a política numérica exata; não foram inferidos requisitos novos do desafio. Apenas decisões/contexto/validação/cache/preflight escritos nesta continuação, sem alterar roteiro/código/Compose/skills ou worktree preexistente fora desse escopo.

- **Receitas selecionadas, não construídas:** x264 VideoLAN commit **b35605ace3ddf7c1a5d67a2eb553f034aef41d55**, archive SHA **cd71a7515b0e9a012e1ac9b1f8415bebcaf6fc97d4db32286642ac4c0fbe24f9**; MinIO commit/archives/manifestos pinados e Go1.24.8 oficial nativo+SHA. Fonte oficial+hash/tree significa transporte/integridade, **não autoria PGP**. FFmpeg9.1 com fingerprint oficial **FCF986EA15E6E293A5644F10B4322F04D67658D8** e apt Debian snapshot autenticada InRelease→Packages→.deb são requisitos fail-closed **nos SIs antes de aceitar**, assinatura não executada. Flags/pacotes/ambiente/proveniência/notices e closure a reproduzir estão documentados; nenhum build/digest final fabricado.
- **Recursos selecionados da proposta:** API512MiB/0,5CPU, Redis256MiB/0,25CPU/maxmemory96MiB/noeviction+AOF, MinIO1GiB/1CPU, worker2CPU2GiB/concurrency1/caps anteriores. Estimador por bitrate/geometria/duração, reserva **I+O+T+H por dispositivo/cópias/headroom**, re-reserva dinâmica/progress+timer1s. Heurísticas não garantem teto CRF ou capacidade; sem quotas novas de output/duração/resolução/FPS. Pressão para novas admissions, failed recuperável/TERM→KILL/close/cleanup parcial preserva original/intenção/vencedor, nunca falso ready. Caps/INFO Redis/mounts/UID/VM/host/pressão/recuperação **não medidos nesta passagem**.
- **Staleness resolvida explicitamente:** edição anterior cache23:53:49Z superava stamps23:41:23Z. Usuário autorizou regeneração/releitura, não restamp silencioso. Ordem final real por stat: TD **2026-11-30T00:13:26Z**→cache **00:13:46Z**→contexto **00:14:06Z**→validação; aprovação/revisões datadas2026-11-29 solicitada, timestamps UTC reais atravessam meia-noite. Contexto9/9 fontes coincidentes e cache1/1, herança/fontes não alteradas preservadas.
- **Resolve seguido de validate:** AMB-7/OQ-2 resolvidas somente documentalmente, **14 IDs fechados/0 abertos**, nenhum ID removido ou renumerado. Contexto539 linhas,12TDs/19Revisions/9capacidades; checks1–6 sem findings novos, UI/shared-types/UIG não aplicáveis, Check8 uma slice/sem cross-slice; custom rules vazias. Veredito **clean, issue_count0**, [validação atual](phases/phase-03-videos/validation.md). Readers decisions-reader/detail-reader emulados diretamente por ausência de despacho, não agentes externos.
- **Gate C AINDA aguarda specs/build do plano/revisão — não completo.** Contexto validated clean não é aprovação final do plano nem início de implementação. Nenhum plano/SI/spec/progress gerado; sem Compose/config/diretórios/instalação/pull/build/bootstrap/teste/benchmark/fixture/commit/push.
- **Gates futuros preservados:** autenticação de origem/PGP/apt/builds limpos/digests finais/encoders-filtros ARM64/interop MD5-multipart-CORS-Range-HEAD/ownership/recovery/admission/caps obrigatórios nos SIs. Fixtures pequenas5–30s/até64MiB são seleção de desenvolvimento, não quota API, somente após Gate C. Override host local futuro para10GB sem mudança global Docker; medir dispositivos e reservas antes de gerar/testar pesado. Transferência válida real10e9 até ready e benchmark integral3x com limiares aprovados continuam obrigatórios na entrega, **não executados**. Falha posterior bloqueia aceite e pede revisão com usuário, nunca fallback/downgrade automático.
