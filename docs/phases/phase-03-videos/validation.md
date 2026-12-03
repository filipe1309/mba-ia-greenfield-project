---
kind: phase
name: phase-03-videos
status: clean
issue_count: 0
sources_mtime:
  docs/phases/phase-03-videos/context.md: "2026-11-30T20:28:17+00:00"
  docs/decisions/technical-decisions-phase-03-videos.md: "2026-11-30T20:22:50+00:00"
  docs/phases/phase-03-videos/library-refs.md: "2026-11-30T20:27:55+00:00"
issues:
  - id: OQ-5
    status: resolved
    summary: "FFmpeg empacotado: falta pin exato e consulta oficial/inspeção do pacote"
    resolved_by: phase-03-videos/TD-07
  - id: AMB-1
    status: resolved
    summary: "Geometria multipart e teto efetivo de transferência não aprovados"
    resolved_by: phase-03-videos/TD-03
  - id: AMB-2
    status: resolved
    summary: "TTL, renovação, expiração e ciclo de sessão ainda sem janelas finais"
    resolved_by: phase-03-videos/TD-03
  - id: AMB-3
    status: resolved
    summary: "Retry, reconciliação, leases e fencing sem parâmetros de recuperação"
    resolved_by: phase-03-videos/TD-05
  - id: AMB-4
    status: resolved
    summary: "Matriz de mídia, HDR, interlacing e downmix ainda não aprovados"
    resolved_by: phase-03-videos/TD-08
  - id: AMB-5
    status: resolved
    summary: "Critério de integridade do playback para ready ainda ambíguo"
    resolved_by: phase-03-videos/TD-07
  - id: AMB-6
    status: resolved
    summary: "Timestamp, fallback e caps da thumbnail ainda candidatos"
    resolved_by: phase-03-videos/TD-09
  - id: AMB-7
    status: resolved
    summary: "Fórmula conservadora O/T/H e envelopes de serviços não definidos"
    resolved_by: phase-03-videos/TD-12
  - id: AMB-8
    status: resolved
    summary: "Aceitação operacional do benchmark válido de 10GB não definida"
    resolved_by: phase-03-videos/TD-12
  - id: AMB-9
    status: resolved
    summary: "TTL e políticas HTTP de resolver, Range e HEAD ainda por fechar"
    resolved_by: phase-03-videos/TD-10
  - id: AMB-10
    status: resolved
    summary: "Matriz owner-only e distinções 404/409 ainda não definidas"
    resolved_by: phase-03-videos/TD-11
  - id: OQ-1
    status: resolved
    summary: "Versões e compatibilidade do stack candidato permanecem abertas"
    resolved_by: phase-03-videos/TD-01
  - id: OQ-2
    status: resolved
    summary: "Fonte/pin autenticável x264 e receita/proveniência incompletos"
    resolved_by: phase-03-videos/TD-07
  - id: OQ-3
    status: resolved
    summary: "Licenças, manutenção MinIO e redistribuição FFmpeg sem aceite"
    resolved_by: phase-03-videos/TD-04
  - id: OQ-4
    status: resolved
    summary: "Checksum decidido; conformidade multipart/MD5/HTTP MinIO não provada"
    resolved_by: phase-03-videos/TD-10
advisories: []
---

# phase-03-videos — Validation

## Adendo documental — mínimo DESAFIO, 2026-12-03

**Não é nova execução de plan-validate nem novo veredito clean.** `status: clean`, issue_count0 e `sources_mtime` no frontmatter registram a auditoria histórica de2026-11-30, preservada abaixo; não certificam freshness ou aceite da revisão de2026-12-03. Nenhum stat/terminal/runtime/SQL/teste/build/Git nesta passagem. Uma revalidação formal futura precisa verificar a cadeia real, sem restampar os horários antigos como atuais.

Escopo mínimo aprovado agora no [roteiro](../../plano-execucao-desafio-fase-03.md), [TD](../../decisions/technical-decisions-phase-03-videos.md), [contexto](context.md) e [plano](phase-03-videos.md): nove capacidades e DoD mantidos; extras futuros de registry/proofs/transporte/proveniência artesanal/sandbox adicional/matrizes exaustivas/estimador/decode integral MP4 e limiares sintéticos anteriores não são gates mínimos. Não gerar migration processing_binding para o lean existente.

**Leitura de fonte desta passagem:** Compose seleciona Dockerfile.runtime e bootstrapWorker/LeanMediaModule; worker padrão implementado, não desabilitado (apenas protótipo legado). HTTP privado, upload direto, completion/outbox/fila/processor/finalizador e redirects presentes, sem certificação DI/SQL/SDK/mídia. Busca exata não encontrou a antiga integration-spec do registry e encontrou prototype-test/config/script opt-in; regex padrão/integration preservados. **Blocker de relocação fechado em fonte**, não discovery executado. Não reabrir/reescrever IDs resolvidos antigos por essa constatação.

**Pendências reais:** executar [checklist único](../../plano-execucao-desafio-fase-03.md#checklist-exato-de-validação-pendente--executar-somente-depois) com preflight dos dados/binds/volumes antes de subir serviços, afetados/full/E2E/tsc/lint/build/OpenAPI/worker real, fixture pequena e upload10e9/stream/download íntegros. Harnesses integrado/browser/10GB ainda ausentes; configs/scripts com descoberta vazia não contam. Completion freeze/crash+HEAD ausente pode ficar503 e reconciliador separado não está automatizado; limitação conhecida, não prova de recuperação geral. Capacidade lean é instantânea, não quota/reserva durável; objetos/reservas incertos retidos.1/6 ativos e5/24 históricos aceitos preservados;383/383+52/52 são baseline, nenhum resultado do código atual. **Implementação principal pronta em fonte para validação, fase/DoD não completos.**

## Revalidation Run histórica — OQ-5 selecionada e SI-03.12 aceito, 2026-11-30

**Veredito novo: clean / issue_count0 / openIDs=[] / advisories=[]**, somente coerência documental. Mantidos14 IDs resolvidos AMB1–10/OQ1–4 com summaries/resolved_by intactos; OQ-5 passa a resolved_by TD-07 pela seleção concreta abaixo. Clean/0 anterior **não era dirty**; a revisão intermediária dirty/1 permanece integralmente arquivada abaixo, não é falsificada como clean original.

Contexto completo relido nesta tarefa, escopo vigente e snapshot anterior/herança/requisitos de teste; comparação direta TD/cache/contexto/plano, sem despacho externo alegado. **Host stat real**: cache2/2 e contexto11/11 fontes iguais à precisão de segundos,zero ausentes/drift. Cadeia final após correção de cinco diagnósticos Markdown novos no cache: TD20:22:50Z→cache20:27:55Z→contexto20:28:17Z em2026-11-30; roteiro20:22:50Z e entidade20:00:36Z incluídos corretamente no contexto. Stamps acima são mtimes de fontes,não fetches ou horário inventado. Plano recebe esta saída depois; sem self/ciclo ou restamp histórico. Diagnósticos herdados de formatação no ledger progress e `Promise<void>` histórico no TD ficam fora do escopo; clean documental não significa markdownlint global sem avisos.

| Check | Resultado vigente |
| --- | --- |
| IC/AMB | Seis pacotes aprovados; um encode/um browser/uma transferência válida10e9,sem source-build FFmpeg próprio/remux/estimador adaptativo/crashmatrix avançada. Segurança/admission/close/ENOSPC e DoD final preservados. Overrides prevalecem sobre snapshots claramente arquivados. |
| MD/cobertura | 9/9 capacidades→TDs→SI-03.12–17; título obrigatório do desafio→TD-05→SI-03.12 entidade/migration/criação/store/status/DTO/metadata compilada aceitos→SI-03.13 HTTP/ValidationPipe/schema da rota pendentes. Não confundir DTO compilado com endpoint entregue. |
| DG/ICC | 5/24 históricos preservados,1/6 ativos completed SI-03.12 após Looks-good sem blockers,SI-03.13 pending. Runner2CPU/2GiB comprovado,API0,5CPU/512MiB e Argon2/assertions/timeouts intactos. Bloqueio histórico de verificação SI-03.4.2 encerrado pela nova execução383/383+52/52,tsc/lint/build0; full364/369 antigo continua falha histórica. Não aceita outro SI antigo/worker. |
| OQ-5 | Debian FFmpeg/ffprobe7:5.1.9-0+deb12u1 ARM64,libx264-164=2:0.164.3095+gitbaee400-3,CA20250419~deb12u2,snapshot20261129T000000Z bookworm+security e base Node25.6.0-slim ARM64 manifestsha256:06c8c982e598590c074998abf000c67ffb20c17faa675e4b4cff5666b08c4ab0 selecionados. APT autenticado/simulação198new0upgrade/hash DEB conferido segundo pesquisa fornecida. Não falta pin documental. |
| Bibliotecas/proveniência | Context7 FFmpeg solicitado5.1.9→current: GAP explícito complementado por fonte oficial exata Debian build rules/encoders/probe/MOV. Índices/keyring/DEB/hash closure simulada/base no cache. Fonte/capacidade declarada e simulação não são instalação/encoder testado. GPLv2+/fontes-notices e protocolos locais/sandbox de rede preservados; não certificação jurídica/security. |
| Specs externos | Três specs mantêm Last sync2026-11-30T00:44:46Z e mtime00:45:17Z,SI antigos. **Adotados somente como baseline arquivado**, não sync do plano atual. Executor sincroniza/adota título/contratos ativos antes do E2E SI-03.13/14/16; não editar/restampar silenciosamente para alegar cobertura nova. |
| UI/CC | Backend-only,sem UI/shared-types corrente; uma slice Fase03,sem questão cruzada nova. Herança auth/erros/OpenAPI preservada. |

**Gaps de execução, não issues documentais:** SI-03.13 upload HTTP/título/ValidationPipe/schema exportado; SI-03.14 outbox/fila/worker; SI-03.15 instalação/build worker único/closure instalada/digest final/buildconf/capacidades/binários/bootstrap/mídia real sob admission; SI-03.16 pipeline/leitura/um browser play-seek; SI-03.17 uma transferência válida10e9/limiares e full DoD final. Sem orçamento de saída justificável/capacidade não iniciar I/O; não1,5I/O≤I/CRF teto. Aprovação contínua já recebida,próximo SI-03.13 pending. Não iniciar implementação por esta revisão documental nem declarar fase pronta.

Nenhum teste/runtime/DBwrite/install/build/commit nesta tarefa. Evidência SI-03.12 é execução anterior aceita, não reexecução; pesquisa OQ-5 autenticação/simulação/hash anteriores, não pacote instalado. Falha futura bloqueia SI/entrega,sem fallback silencioso.

## Revalidation Run intermediária — revisão aprovada 2026-11-30, histórico dirty/1

Snapshot preservado abaixo: referências “vigente/agora/aberta” nesta passagem descrevem somente aquele checkpoint; veredito ativo é o novo acima.

**Antes da revisão:** o arquivo existente foi lido como **clean / issue_count0**; não estava dirty. Mantidos os14 IDs resolvidos AMB1–10/OQ1–4, seus summaries/resolved_by e registros históricos. **Agora: dirty / issue_count1 / openIDs=[OQ-5]**, exclusivamente pela nova seleção FFmpeg ainda sem pin. Não reabrir OQ-2 para reescrever a decisão passada.

Releitura do contexto integral (escopo vigente e registro anterior, herança e requisitos de teste); prevalência explícita da revisão elimina conflitos ativos de remux/build próprio/estimador/três browsers/três transferências/full por SI. Sem despacho externo de readers e sem teste executado. Fontes locais obtidas por **host stat real**, escritas em ordem roteiro/TD→cache→contexto→validação; stamps não são datas de fetch nem freshness fabricada.

| Check | Resultado vigente |
| --- | --- |
| IC/AMB | Seis pacotes inequívocos, título obrigatório1–255 após trim, runner2CPU/2GiB distinto da API0,5CPU/512MiB; scope/contratos preservados. Regras futuras antigas marcadas arquivadas, não cumulativas. |
| MD/cobertura | Nove capacidades mantêm TDs e pacotes de entrega; título do desafio explicitado, não nova feature. Sem UI/FE-runtime corrente; shared-types/UI não aplicáveis. |
| DG/ICC | Fundações5/24 e SI-03.4.2 parcial preservados; outbox/fence/admission/owner/ready e herança auth/erros intactos. Baseline/runner/título são execução pendente no pacote1, não alegação de conclusão. |
| OQ | **OQ-5 aberta:** pacote exato FFmpeg/ffprobe ainda não escolhido. Estratégia empacotada aprovada não é pin verificado. Demais decisões aprovadas; não exigir aprovação ordinária novamente. |
| CC/MC-cross | Uma slice Fase03; cobertura cruzada não aplicável. Nenhuma nova UI ou capability removida. |

## Findings vigentes

### Unresolved Open Questions

- **OQ-5 — FFmpeg empacotado: falta pin exato e consulta oficial/inspeção do pacote.** O contexto escolhe pacote confiável, mas não define versão completa/base/arquitetura/origem/closure reais. O coordenador deve consultar docs oficiais via Context7, registrar versão solicitada/servida e GAP, inspecionar pacote/índice autenticado e base real Node25.6.0-slim (não inferir Debian), selecionar origem+versão exatas e confirmar contrato de capacidades/licença. Procedimento no [cache vigente](library-refs.md). Propagar TD→cache→contexto→validação→plano com mtimes reais e revalidar. **Não implementar mídia até resolver; não alegar clean por promessa de pesquisa futura.** Nenhuma consulta/inspeção nova de pacote executada nesta tarefa.

### Outras categorias

Sem nova inconsistência, ambiguidade, decisão ausente, dependência herdada ou conflito documental aberto além de OQ-5. Isso não certifica baseline verde, título implementado, pacote instalado, bootstrap, browser ou10GB.

### Gates de execução preservados

- Testes afetados por incremento; full unit/integração+E2E **no fechamento**, tsc/lint/build/bootstrap reais obrigatórios. Runner2CPU/2GiB separado, API0,5CPU/512MiB inalterada; Argon2/assertions/timeouts intactos. Full anterior vermelho não é reclassificado.
- Admission/fence/segurança/constraints ready, capacidade conservadora por dispositivo e cancelamento ENOSPC/EIO/pressão mantidos; estimador adaptativo e crashmatrix/cleanup avançados adiados. Sem1,5I/O≤I/CRF como garantia; sem orçamento seguro não iniciar I/O.
- Uma prova real de play/seek em um browser e uma transferência válida exata10e9 até ready com integridade/responsividade/limiares mantidos. Três repetições, workloads adicionais, remux e build próprio FFmpeg não são gates ativos.
- Pipeline não é furado: o plano recebe apenas a **revisão documental já aprovada, ainda bloqueada para execução**, não declaração de plan-build liberado com status dirty. Resolver OQ-5/revalidar antes de retomar implementação nesta revisão; provas futuras faltantes continuam gaps de execução, não outras issues documentais.

## Validações anteriores — histórico; não constituem veredito ativo

## Validation Run — original, histórico

- Modo: phase, NN = 3; nome e diretório canônicos `phase-03-videos`, conforme override explícito. Não foi criado prefixo duplicado.
- Leitura integral de [context.md](context.md), incluindo escopo, cobertura, os 12 TDs atuais, herança, convenções, deferrals e requisitos de teste. Corpos de fontes originais, código, inventários, planos anteriores e TDs completos não foram relidos. Descoberta de decisões limitada a metadados.
- Preflight: `kind: phase`, `name: phase-03-videos`, sem marcador de contexto parcial. Os **8** caminhos de `sources_mtime` foram verificados com `stat` real; **0 fontes mais novas**, nenhuma ausente ou timestamp inválido. Os 8 mtimes coincidem com os valores registrados no contexto, à precisão de segundos usada pela fonte.
- Fontes da saída: mtime real do contexto e do único TD próprio listado em `_Source files:_`, registrados acima em ISO-8601 UTC. A herança consolidada não foi tratada como nova leitura de fontes.
- Descoberta da Fase 03: **1** documento `scope_type: phase`, `related_phases: [3]`. Check 8 analisado e não aplicável: fase monolítica, sem `CC-N` ou `MC-cross-N`; nenhuma leitura adicional do plano geral ou de siblings.
- Regras customizadas: diretório de regras inexistente, **0 arquivos** encontrados/carregados pelo glob solicitado; nenhuma supressão aplicada. Não se emitem seções de regras ou supressões quando nenhuma regra roda.
- Validação anterior inexistente: nenhum histórico resolvido a recuperar. Resultado: **dirty, 14 issues abertas**. Aprovação **CONDITIONAL** de direção com status `decided` não encerra as condições explicitamente abertas no contexto.
- Esta execução é análise documental: nenhum teste, benchmark, fixture, imagem, digest, pin ou compatibilidade runtime foi executado ou certificado. As escolhas e evidências abaixo permanecem pendentes; não são requisitos novos de UI nem decisões tomadas por esta validação.

## Resolve Run — 2026-11-29

- Respostas explícitas já coletadas após direction approval: nenhum default inferido sem aceite. Aplicadas 12 Revisions, A preservada salvo TD-08/B, Recommendations vigentes e Libraries somente selecionadas. Não se reabre auth/FE/UI nem se modifica enunciado.
- **11 issues resolvidas,3 abertas**. `status: dirty` preservado: resolve não emite veredito clean. Escolha documental não equivale a prova runtime; gates de aceite continuam bloqueando entrega mesmo onde a ambiguidade de política está resolvida.
- Preflight inicial: os dois sources de validação coincidiam por stat; os8 sources do contexto também, nenhuma fonte mais nova. Regras customizadas: glob sem arquivos. Leituras de TDs delimitadas por headings antes de editar; pipeline/skill integrais lidos. Workspace já sujo mantido; sem code/install/build/test/commit.
- Pós-edição histórica — **atribuição corrigida:** sem ferramenta de subagent disponível, a thread principal emulou os contratos de **decisions-reader** e **decisions-detail-reader**. As verificações8/8 candidatos, kept set e12TDs foram diretas; não houve invocação/despacho externo desses readers. Index/Detail e herança foram tratados pela thread principal, não por agentes externos.
- [library-refs.md](library-refs.md) consolida pesquisa externa previamente realizada por subagents/thread principal nesta sessão: seis Context7 exact-version GAPs, complementos registry/source/OCI oficiais, fontes/hash não são binários certificados. Data de fetch em precisão dia, sem hora inventada; herdado identificado. Mtimes de TD/cache/contexto registrados após as respectivas escritas, sem ciclo/self source.
- **Sem execução desta fase:** nenhum pacote instalado, imagem puxada/construída, nova infraestrutura/teste de interop, autenticação PGP, disco VM, fixture10GB ou benchmark. Node25.6/PostgreSQL17.11/daemonDocker20.10.23 são observações anteriores; host80GiB não mede VM. Falha de compatibilidade exige parar e consultar usuário; nenhum downgrade/fallback silencioso.

## Revalidation Run — 2026-11-29, histórico anterior ao ajuste de estágio

- Executado `/plan-validate phase-03-videos` com leitura integral de **plan-validate** e **plan-pipeline**. Identidade canônica preservada: `kind: phase`, NN = 3, `name: phase-03-videos`, sem prefixo duplicado ou marcador `state` parcial.
- [context.md](context.md) lido integralmente: **445 linhas reais nesta revisão**, não a contagem histórica de 385. Escopo, 9 capacidades, Index/Detail dos 12 TDs decididos e suas Revisions, herança, convenções, deferrals e requisitos de teste examinados. Nenhum corpo de fonte upstream, código, inventário ou cache foi relido para validar; descoberta limitada a frontmatter e verificação de mtimes.
- **9/9 fontes** de `sources_mtime` verificadas por mtime real: todas coincidem à precisão de segundos registrada, **0 fontes mais novas/ausentes**, nenhum timestamp inválido. Contexto atual em **2026-11-29T23:23:35+00:00**, decisões em **2026-11-29T23:22:36+00:00**, cache em **2026-11-29T23:23:04+00:00**; stamps da saída preservam esses valores efetivos, não o horário da revalidação.
- Descoberta completa por metadados: **8 candidatos**, interseção `scope_type: phase` e `related_phases: [3]` contém somente o documento `phase-03-videos`. Check 8 não aplicável: uma slice; sem leitura de corpos do plano geral/siblings, sem `CC-N` ou advisory `MC-cross-N`. Glob customizado retorna **0 regras**; nenhuma regra/supressão carregada.
- Checks 1–7 reexecutados: sem inconsistências atuais, decisões ausentes ou conflitos herdados; **9/9 capacidades cobertas**. Config/DB/auth/canal/erro e sequência interna têm cobertura consolidada, sem novo `DG-N`. Notes herdadas distinguem Recommendation histórica de escolha efetiva; TDs Frontend herdados não são entregas correntes órfãs. UI ausente/backend-only: Check 7 e gate shared-types sync não aplicáveis; deferrals informacionais não expandem escopo.
- Merge do ledger anterior: **11 IDs resolvidos preservados**, com summaries e `resolved_by` intactos; **AMB-7, OQ-2 e OQ-4 permanecem abertos**, IDs estáveis, nenhuma reabertura ou issue artificial. Os 12 TDs têm políticas/revisões aprovadas, mas isso não resolve por si só as três condições remanescentes. Nenhum TD `pending` ou pergunta de inventário; OQ-2/4 são condições explícitas do contexto e perguntas anteriores ainda não encerradas.
- **Veredito fresco: `dirty`, `issue_count: 3`.** Findings abaixo são a avaliação atual; os dois registros anteriores e o Original Findings Ledger permanecem históricos. Não se mantém o texto provisório “None added by this resolve” como substituto da revalidação.
- Escopo desta análise é exclusivamente o contexto consolidado: novas observações operacionais constam apenas no [preflight](../../preflight-desafio-fase-03.md), não são injetadas no contexto nem usadas como nova fonte de Findings. Políticas decididas, erros/lacunas documentais e gaps de execução são distintos; nenhuma execução de fixture, benchmark, build, bootstrap, interop ou suite comprova aceite nesta passagem. `/plan-build phase-03-videos` continua bloqueado; próximo ciclo: `/plan-resolve phase-03-videos` → `/plan-validate phase-03-videos`.

## Revalidation Run — 2026-11-29, ajuste documental autorizado anterior

- Origem: usuário aprovou fixtures pequenas após Gate C, especificação de bind mounts host em override Compose local futuro, sem mudanças globais no Docker Desktop; benchmark10GB permanece obrigatório na entrega. Nenhum próximo estágio/plano/SI executado ou criado. Esta revisão substitui o veredito ativo de3 issues acima, preservado como histórico.
- Revalidação direta conforme **plan-validate/plan-pipeline**, sem ferramenta/despacho de subagent. Contexto final lido integralmente (**488 linhas**); checks1–7 e gate de cobertura examinados: **9/9 capacidades**,12TDs decididos, sem inconsistência nova, Missing Decision, Dependency Gap ou conflito herdado. Backend-only: UI/shared-types não aplicáveis. Descoberta por metadados8 candidatos/uma slice Fase03; Check8 não aplicável; diretório de regras customizadas ausente, nenhuma regra/supressão.
- Freshness verificada via `File.mtime` real: cache **1/1** e contexto **9/9** fontes coincidentes à precisão de segundos, nenhuma mais nova/ausente. Stamps de saída acima refletem a sequência **decisões/roteiro → cache → contexto → validação**, sem self/ciclo. Não usar tempo de fetch remoto como mtime local.
- **12 resolvidas,2 abertas:** preservados os11 IDs anteriormente resolvidos; OQ-4 resolved_by TD-10 pela matriz de testes reais TD-02/03/10 consolidada no contexto (MD5/manifesto/CORS/HTTP/expiry/abort/cleanup e desfecho sem fallback). **Nenhuma interoperabilidade foi executada ou certificada.** A ausência dessa execução futura não é issue documental quando o contrato é planável.
- **Veredito vigente: dirty, issue_count2 (AMB-7/OQ-2).** AMB-7 falta fórmula/política conservadora O/T/H/envelopes; OQ-2 falta fonte/pin autenticável x264 e receita/proveniência completa. Não mantidas por mera ausência de build, medição ou benchmark futuros. Não declarar clean com insumos materiais faltantes nem exigir build/interop10GB antes de implementação.
- Aceite SI/entrega mantém build/bootstrap/digests finais/encoders/filtros ARM64, interop/caps/admission/recovery e transferência válida10e9/benchmark3x. Testes pesados gated por capacidade medida dos mounts/VM por dispositivo; fixtures pequenas autorizadas somente após Gate C, nunca substituem10GB. `/plan-build phase-03-videos` ainda bloqueado por essas **duas especificações genuínas**; não executado nesta atualização.

## Resolve Run — 2026-11-29, receita/política explicitamente aprovadas

- Usuário aprovou receita pesquisada e proposta numérica exata; nenhuma pergunta repetida/default inferido. Revisions TD-04/07/08/12, esclarecimento dependente TD-06, A mantida salvo TD-08/B. x264 oficial commit/archive SHA, MinIO/Go oficiais+SHA sem autoria PGP; fingerprint FFmpeg e apt autenticada obrigatórios nos SIs antes de aceitar, não executados.
- Staleness anterior constatada: cache23:53:49Z contra stamps23:41:23Z de contexto/validação. Continuação/regeneração **explicitamente autorizada**; releitura dos insumos aprovados e refresh real TD→cache→contexto, sem confiar silenciosamente no contexto antigo. Timestamp UTC pode atravessar2026-11-30; data de decisão2026-11-29 solicitada preservada.
- Sem ferramenta de despacho: contratos **decisions-reader/decisions-detail-reader emulados** diretamente,8 candidatos/kept set único/12TDs decididos/19Revisions atuais, campos conferidos contra fonte. Herança/convenções/deferrals preservados. Custom resolve rules:0 arquivos, nenhuma regra executada.
- **2 resolvidas nesta passagem;14 IDs resolvidos/0 abertos**, summaries/IDs/resolved_by anteriores preservados. AMB-7 TD-12 estimador/reserva dinâmica/envelopes/falha recuperável; OQ-2 TD-07 com TD-04/08 receita/pins/política de origem completos. Runtime/build/PGP/apt/interop/admission/caps/10GB ainda obrigatórios, não executados.
- Resolve mantém **status dirty** até validação sequencial: contador0 não é veredito. Nenhum plano/SI/Compose/config/código/install/build/test/commit ou alteração global Docker. Gate C aguarda specs/build do plano/revisão.

## Revalidation Run — 2026-11-29, veredito documental anterior ao peer revision

- **Resolve seguido de validate, em sequência.** Releitura integral do contexto atual **539 linhas** após regeneração autorizada; identidade kind:phase/name:phase-03-videos/NN3, sem state parcial. Nenhum corpo upstream, biblioteca, código, inventário, plano de SI/spec ou guia de testes foi relido nesta validação: análise semântica usa exclusivamente o contexto consolidado, descoberta usa frontmatter e freshness usa stat real. Truncamento de apresentação da Recommendation longa TD-04 não altera o texto integral lido/conferido na regeneração.
- **Freshness real9/9 fontes do contexto**,1/1 do cache e3/3 stamps de saída: nenhuma ausente/mais nova/drift; comparação na precisão de segundos registrada. TD **2026-11-30T00:13:26Z**, cache **00:13:46Z**, contexto **00:14:06Z**. Data de aprovação2026-11-29 preservada; timestamps reais UTC cruzaram meia-noite, não inventados. Fontes herdadas/roteiro/plan/guia mantêm stamps reais anteriores. Sem self/ciclo de mtimes ou confiança silenciosa na revisão stale.
- Metadados completos8 candidatos,1 slice Fase03/0 ad-hoc ligado à3; Check8 não aplicável, sem leitura de corpos project-plan/siblings. Index/Detail **12/12 TDs decididos**,19Revisions atuais, A salvo TD-08/B; **9/9 capacidades cobertas**, referências válidas. Readers foram emulados diretamente na resolução, não despacho externo; validate não alega leitores externos.

| Check | Resultado da análise do contexto |
| --- | --- |
| 1 — IC | Sem contradição atual entre escopo/TDs/revisões: recipes/policy selecionados, ready privado≠published, herança informacional≠UI corrente; nenhum TD Frontend corrente órfão. |
| 2 — AMB | Flows/edges/limites/estimador/cópias/headroom/re-reserva/pressão/cancelamento definidos; fatores são heurísticas escolhidas, não teto CRF/quota. Não falta escolha material, sem questão nova artificial. |
| 3 — MD/cobertura | 9 capacidades mapeadas; storage/fila/SDK/recuperação/mídia/HTTP/auth/benchmark/proveniência têm TDs. Erro/OpenAPI herdados; shared-types gate não aplicável sem UI/runtime FE atual. |
| 4 — DG | Config/DB/auth/canal/erros herdados e ordem interna de upload→outbox→worker→decode/JPEG→CAS ready→resolver definidos. Provas futuras de SIs não são entrega anterior faltante. |
| 5 — ICC | Sem conflito herdado: factories/config/DB/auth/erro/OpenAPI preservados, Notes distinguem Recommendation histórica de guards/JWT escolhidos; deferrals não ampliam backend. |
| 6 — OQ | Nenhum pending/inventário/pergunta aberta corrente. OQ-2 seleção concreta oficial+hash/PGP/apt/flags/receita, OQ-4 contrato de interop; execuções futuras obrigatórias não se transformam em questão documental. |
| 7 — UIG | Não aplicável, UI/inventário ausentes e backend-only explícito; nenhum AutoUI/expansão de escopo. |
| 8 — CC/MC-cross | Não aplicável, uma slice; sem advisory de cobertura cruzada. |
| Custom rules/suppressions | Glob plan-validate vazio,0 arquivos/regras/supressões; nenhum plugin executado, sem seções de supressão artificiais. |

- Merge: **14 IDs fechados preservados** (AMB1–10/OQ1–4), summaries e resolved_by anteriores intactos, AMB-7/OQ-2 agora resolvidos por aprovação concreta, sem renumeração/reabertura/supressão de findings novos. Todas as categorias de Findings vazias; nenhuma genuine issue adicional identificada nesta avaliação.
- **Veredito vigente: clean / issue_count0 / openIDs=[] / advisories=[]**, exclusivamente coerência documental. Não certifica autoria PGP x264/MinIO/Go, assinatura FFmpeg/apt executada, closure instalada, build ARM64/digests/interop/caps/admission/recovery/10GB/benchmark. Esses gates continuam obrigatórios nos SIs/entrega, falha exige revisão com usuário, sem fallback.
- **Gate C não concluído:** contexto validado clean é só um marco; specs/build do plano e revisão ainda aguardados. Nenhum plano/SI/spec/progress gerado, implementação/Compose/install/build/test/fixture/commit realizados. Fixtures pequenas somente após Gate C; bind mounts host futuros locais, sem Docker Desktop global; teste real10e9/benchmark3x permanece obrigatório.

## Revalidation Run — peer revision aprovada2026-11-29, refresh UTC2026-11-30

- **Escopo autorizado:** propagação exclusiva TD-01 ioredis5.11.1 no lugar de6.1.0, BullMQ6.7.10/TypeORM0.3.28 mantidos. Aprovação e TD prévios da thread principal não refeitos. Cache→contexto refreshed antes desta validação; histórico completo e14 IDs resolvidos/summary/resolved_by preservados, sem renumeração ou issue artificial.
- **Leitura integral do contexto atualizado:542 linhas**, incluindo Recommendation longa TD-04 recuperada integralmente sem truncamento, Scope/Index/Detail/Revisions/herança/convenções/deferrals/Testing Requirements. Após essa leitura, apenas comentário markdownlint MD033 foi acrescentado (543 linhas finais), trecho relido e Recommendation exata preservada; nenhuma mudança semântica. Sem leitura de corpos upstream/código/specs/SIs/guias nesta etapa de revalidação; a análise usa só o contexto, metadados e stat. Sync de specs é etapa separada posterior ao plano, não check novo de plan-validate.
- **Freshness por Perl stat readonly:** cache1/1 e contexto9/9 fontes coincidem exatamente à precisão de segundos; zero ausentes, timestamps inválidos ou fontes mais novas. TD **2026-11-30T00:37:14+00:00**, cache **2026-11-30T00:41:15+00:00**, contexto **2026-11-30T00:43:36+00:00**; os3 stamps desta saída registram esses mtimes reais, não relógio inventado/fetch remoto/self/ciclo.
- Descoberta por metadados dos8 candidatos: uma slice phase/Fase3 e nenhum ad-hoc ligado à3. Check8 não aplicável;0 arquivos de regras customizadas (diretório ausente),0 supressões. Index/Detail12/12 TDs decididos,20 Revisions correntes (19 anteriores + peer TD-01); A preservada salvo TD-08/B,9/9 capacidades cobertas.

| Check | Resultado scoped, contexto integral |
| --- | --- |
| 1 — IC | Sem contradição ativa:5.11.1 é selecionado,6.1.0 histórico/rejeitado; BullMQ6/ORM0.3.28 mantidos. Notas de estágio/readers anteriores explicitamente históricas, sem alegar runtime ou UI atual. |
| 2 — AMB | Escolha do peer inequívoca e aprovada; retries/retention/worker/HTTP/mídia/admission/benchmark inalterados e planáveis. Nenhuma escolha material nova pendente. |
| 3 — MD/cobertura | 9/9 capacidades com TDs, broker/driver têm TD-01 e herança TypeORM; erro/OpenAPI preservados. Shared-types gate não aplicável sem UI/FE-runtime corrente. |
| 4 — DG | Config/DB/auth/canal herdados e ordem interna upload→outbox→worker→ready→resolver permanecem. Instalação/regressão futura não é pré-requisito anterior ausente. |
| 5 — ICC | Peer TypeORM^5.0.4 respeitado por5.11.1; sem upgrade ORM/Nest/BullMQ5, sem force/legacy-peer-deps. Herança/convenções/deferrals intactos. |
| 6 — OQ | Nenhum pending/pergunta aberta corrente; seleção/documentary peer resolvida. Dry-run44 added/1 changed não equivale a instalação/regressão/bootstrap; esses aceites continuam obrigatórios no SI. |
| 7 — UIG | Não aplicável:backend-only, sem UI/inventário corrente; não reabre deferrals frontend. |
| 8 — CC/MC-cross | Não aplicável:uma slice; nenhuma advisory cruzada ou leitura de corpos de siblings/project-plan. |
| Custom rules/suppressions | 0 arquivos/regras/supressões; nenhuma categoria artificial. |

- **Veredito vigente:clean / issue_count:0 / openIDs=[] / advisories=[]**.14 IDs fechados preservados; Findings sem issue nova. OQ-1 continua resolução documental com o pin revisado; tentativa ERESOLVE/registry/dry-run são evidência relatada da thread principal no container, não execução nesta tarefa. Context7 TypeORM0.3.28 sustenta driver Redis de query-cache, não suporte6 nem cache habilitado no projeto.
- **Limites:** não retomar SI-03.1, não concluir SI/Gate/produção com base nesta revalidação. Instalação efetiva, regressão, bootstrap/interoperabilidade, build/proveniência/caps/admission/recovery/10GB/benchmark continuam gates posteriores. Nenhum teste/instalação ou comando Node/npm executado nesta tarefa; plano/specs existentes serão apenas refreshed documentalmente após esta saída, sem alterar progresso ou cenário HTTP.

## Findings da revisão anterior — arquivados/superseded

### Inconsistencies

_None._

### Ambiguities

_None._

### Missing Decisions

_None._

### Dependency Gaps

_None._

### Inherited Constraint Conflicts

_None._

### Unresolved Open Questions

_None._

### UI Coverage Gaps

_Skipped — backend only, no inventory/UI added._

### Acceptance gates — decided policies, runtime unverified

- **AMB-7/OQ-2 documentalmente resolvidas:** executar no SI receita nativa/pins/checagens de origem/hash/sumdb/PGP FFmpeg/apt, closure/digests finais/encoders/filtros/bootstrap; aplicar/provar caps/envelopes/admission/re-reserva/falha recuperável e preservar original/sem falso ready. Heurísticas não são teto CRF nem quota nova; autenticação apt/PGP obrigatória antes de aceitar, não provada por esta validação.
- **OQ-4 documentalmente resolvida, interop pendente:** matriz TD-02/03/10 consolidada no contexto torna testes planáveis; executar contra MinIO real MD5 correto/ausente/incorreto, multipart/ListParts/manifesto/HEAD, CORS/origem, Range/HEAD/download/expiry/abort/cleanup, com assertions/versões/digests/bytes e sem segredos. Falha ou ausência de prova impede aceite do SI/entrega, não validação documental por si só. Não chamar interop de verificada.
- OQ-1 fecha **seleção/compatibilidade declarada documental**, não instalação/bootstrap: Nest11.1.16/@nestjs-bullmq12.0.2/BullMQ6.7.10/**ioredis5.11.1**/Redis7.4.12, TypeORM0.3.28 mantido, SDK3.1180.0, MinIO release/FFmpeg9.1. PeerOptional TypeORM^5.0.4/BullMQ≥5 e engine ioredis≥12.22 confirmados na thread principal; ERESOLVE6.1.0 motivou revisão aprovada, dry-run44 added/1 changed sem manifest/lock alterados não é instalação. Contratos/APIs v6 e runtime devem passar; sem force/legacy-peer-deps/fallback.
- OQ-3 fecha autorização **local** MinIO AGPL/FFmpeg-libx264 GPL com fonte/notices e sem enable-nonfree/publicação/parecer jurídico; Redis7.4.12 explicitamente autorizado **RSALv2/SSPLv1**, não AGPL. Não certifica segurança/manutenção nem patch futuro fictício; mudança de uso/suporte exige reabrir com usuário.
- Predicate de remux e browser matrix **provisória** devem constar na especificação final e ser verificados. Input/matriz, stereo e rejeição HDR/interlaced v1 explicitamente aprovados; sem duração/resolução/FPS quota. Decode completo output inclusive remux, metadados finitos/duração>0 e JPEG válido antes de ready; corrupção não pode virar sucesso.
- Provar transferência real válida10e9 e workload representativo remux/encode com3 repetições/10req/s/max20inflight, p95≤baseline+100ms **E**≤300ms,p99≤1s,zero5xx inesperado/timeouts,RSS API≤baseline+100MiB. MP4 free válido permite fronteira, não substitui complexidade. Nenhuma fixture/benchmark executada; falhas bloqueiam entrega. Defaults de aceite não são números originais do desafio.
- Testar ownership/401-404-409/Range400/206-416/HEAD próprio/attachment no destino, sessão24h absoluta sem renewal extend, replay do mesmo manifesto retorna estado atual/diferente409/complete-abort incompatível409/abort idempotente. Recuperação real outbox/fencing/leases/crash/broker perdido/shutdown e cleanup ainda gates; fila lazy/count não garante outbox terminal+7d, publicação é finita/ciclo sem hot loop.

## Original Findings Ledger — histórico, não conjunto ativo

_Registro integral da validação anterior abaixo. Frases “candidato”, “sem aceite” e questões abertas descrevem o momento pré-resolve; não prevalecem sobre as Revisions aprovadas nem contam issues atuais. O conjunto ativo é exclusivamente Findings acima e o frontmatter. Preservado para rastreabilidade, não certificado como revalidação atual._

### Historical Inconsistencies

_None._

O escopo backend e os TDs atuais são coerentes com a direção A, exceto TD-08/B. Todos os TDs atuais são Backend, Cross-layer ou Repo-wide; não há TD atual Frontend órfão. `ready` não é `published`; acesso privado nesta fase não antecipa a publicação da Fase 04. Recomendações históricas de Passport e refresh opaque não são escolhas vigentes contraditórias: as **Notes** herdadas de auth/TD-02 e auth/TD-09 explicitam guards customizados e JWT. TDs frontend herdados são informacionais, não decisões atuais de entrega.

### Historical Ambiguities

- **AMB-1** — **Geometria multipart e teto efetivo de transferência não aprovados.** [TD-03](context.md#L100-L104) propõe 10.000.000.000 bytes, partes de 64 MiB, concorrência 3, lote 12 e 150 partes no limite; os números continuam candidatos. A decomposição aritmética indicada é coerente (149 × 67.108.864 + 779.264 = 10.000.000.000), mas isso não aprova o contrato nem impõe teto aos PUTs temporários. A própria recomendação diz que declaração/ContentLength não assinado não limita a transferência. **Escolha a fechar em TD-03/12:** aprovar ou ajustar a geometria e o limite decimal, definir enforcement de partes/tamanho final e política para excesso temporário, reservas e rejeição acima do teto, sem confundir validação após upload com quota de bytes em trânsito. Checksums são tratados separadamente em OQ-4.

- **AMB-2** — **TTL, renovação, expiração e ciclo de sessão ainda sem janelas finais.** [TD-03](context.md#L100-L104), [TD-05](context.md#L112-L116) e [TD-12](context.md#L154-L158) distinguem TTL de URL, sessão, credenciais e cleanup, mas não fixam duração máxima de sessão, janela de resume, renovação por estado nem término seguro frente a PUTs em voo. TTL 900 s e stale expiry 24 h/intervalo 6 h são candidatos/relatos de build, não garantia de retenção. **Escolha a fechar:** estabelecer janelas e transições de expiração/renew/complete/abort, tratamento de sessão abandonada e iniciação órfã, ordenação com cleanup do storage e política de repetições de abort. Não permitir que sweeper/expiry invalide silenciosamente uma sessão ainda autorizada a retomar.

- **AMB-3** — **Retry, reconciliação, leases e fencing sem parâmetros de recuperação.** [TD-01](context.md#L88-L92), [TD-05](context.md#L112-L116) e [TD-06](context.md#L118-L122) decidem outbox, entrega pelo menos uma vez e CAS/fence, mas tentativas/backoff/jitter/retention permanecem candidatos; faltam janelas de claim/lease/heartbeat/reconcile e critérios de “sem progresso”. `dispatchedAt` não termina a intenção e retenção lazy por contagem não fornece janela mínima de reparo. **Escolha a fechar nos TDs existentes:** distinguir retry de publicação, execução transitória e falha permanente; aprovar frequência, limiar e horizonte de reconciliação para ACK ambíguo, perda posterior do broker, `completing`, lease expirada e `processing` parado; definir aquisição/renovação/invalidação do fence, disputa entre tentativas e retenção/cleanup de outputs perdedores. O princípio CAS já existe: não falta TD nem se pede exactly-once; faltam parâmetros e desfechos que tornam a recuperação testável.

- **AMB-4** — **Matriz de mídia, HDR, interlacing e downmix ainda não aprovados.** [TD-07](context.md#L124-L128) e [TD-08](context.md#L130-L134) definem uma representação MP4/H.264 8-bit 4:2:0/AAC-LC ou sem áudio e estratégia híbrida, mas containers/codecs de input, profiles/levels/geometria/browser e parâmetros de encode continuam proposta. HDR, interlacing e downmix são explicitamente abertos. **Escolha a fechar:** aprovar a matriz de entrada/playback e regras remux versus normalização; decidir rejeição ou transformação de HDR/interlaced, preservação de cores/orientação, seleção de áudio e tratamento multicanal/downmix. Não impor quota arbitrária de duração/resolução/FPS nem prometer suporte irrestrito. A prova dos encoders/filtros pertence a OQ-2.

- **AMB-5** — **Critério de integridade do playback para `ready` ainda ambíguo.** [TD-08](context.md#L130-L134) exige playback completo, metadados/JPEG válidos e CAS; explicita que exit zero ou remux não prova decodificação de todo frame. [Testing Requirements](context.md#L352-L385) exige fixture real até `ready` e inválido até `failed`, mas não resolve qual validação do arquivo completo é necessária antes da readiness, sobretudo no caminho remux. **Escolha a fechar em TD-07/08/11/12:** definir prova de validade suficiente, política para corrupção parcial/truncamento, duração ausente após probe limitado e custos da inspeção, mantendo falha observável e sem tornar zero duration ou sucesso do processo uma prova de mídia válida.

- **AMB-6** — **Timestamp, fallback e caps da thumbnail ainda candidatos.** [TD-09](context.md#L136-L140) decide timestamp determinístico com fallback, orientação, proporção e ausência de upscale/stretch, mas não informa fórmula/timestamp nem sequência de fallback. Bounding box 640×360, mjpeg 3, deadline 30 s e 2 MiB ainda não estão aprovados. **Escolha a fechar em TD-09:** definir seleção de frame e fallback para vídeos curtos/seek sem frame, aprovar caps e critério de JPEG decodificável/dimensões, e definir desfecho quando nenhum frame válido é obtido. Placeholder não satisfaz a capacidade; caps da thumbnail não limitam a resolução de entrada.

- **AMB-7** — **Budgets, admission, deadlines e shutdown sem limites aprovados.** [TD-06](context.md#L118-L122), [TD-07](context.md#L124-L128) e [TD-12](context.md#L154-L158) deixam candidatos 2 CPUs/2 GiB, swap/PIDs/threads, probe/output caps, watchdog e deadline dependente da duração; drain 60 s/grace 90 s é explicitamente proposta. Scratch 40 GB/job + 5 GB não foi provado suficiente nem representa orçamento global. **Escolha a fechar:** aprovar envelopes de API/worker/Redis/storage e orçamento do dispositivo compartilhado, reserva/admission sob pressão e estimativa/limite de output sem assumir O ≤ I; definir deadlines, ausência de progresso, escalada de cancelamento e grace coerente. Confirmar o threat model que aceita execução reduzida sem sandbox de rede ou exige a alternativa C de TD-12. Um job por worker não autoriza escalar réplicas sem recalcular o total; watchdog não vira limite de duração do vídeo.

- **AMB-8** — **Aceitação operacional do benchmark válido de 10GB não definida.** O [escopo](context.md#L23-L43) exige “sem impacto na performance”; [TD-12](context.md#L154-L158) e [Testing Requirements](context.md#L352-L385) exigem execução exclusiva com fixture gerada, checksum/tamanho aplicável, tempos, CPU/RAM/disco e responsividade concorrente comparada ao baseline. Limiares e budgets permanecem candidatos; não há protocolo integral de aceitação no contexto. **Escolha a fechar a partir do escopo e TD-12:** definir host/perfil e baseline, carga concorrente e métricas/limiares aceitáveis, repetição/amostragem, validade da mídia no limite exato aprovado e cobertura remux/normalização aplicável, espaço global para fixture/original/output/temporários/multipart, critérios de sucesso/falha e evidência para rejeição acima do limite. Arquivo com bytes artificiais/padding não comprova processamento de mídia válida; não presumir proposta externa completa nem resultados já produzidos. Não é MD: benchmark já tem TD, falta aceitação operacional planável.

- **AMB-9** — **TTL e políticas HTTP de resolver, Range e HEAD ainda por fechar.** [TD-10](context.md#L142-L146) propõe 307/no-store e signed GET 300 s, exige assinatura HEAD própria e diferencia redirect de 206; pede documentar malformed/multirange e definir HEAD da aplicação ignorando Range. **Escolha material a fechar em TD-02/10:** aprovar TTL/cache/status do resolver e política observável para Range inválido/múltiplo e HEAD; especificar headers/CORS necessários e renovação após expiração sem prometer revogação imediata ou cortar transferência já iniciada. Não há issue pela ausência de nomes finais de rotas/DTOs/specs: detalhes de construção pertencem ao build. A conformidade real do destino será evidência futura, não resultado desta validação.

- **AMB-10** — **Matriz owner-only e distinções 404/409 ainda não definidas.** [TD-11](context.md#L148-L152) exige auth e ownership reavaliados, proíbe bytes em draft/processing/failed e diz que ocultação/não autorização e matriz detalhada permanecem pendentes. [TD-05](context.md#L112-L116) exige idempotência/recuperação de complete/abort sem fixar respostas por estado. **Escolha material a fechar em TD-05/10/11:** distinguir sem autenticação, não dono, identificador ausente e sessão/generation incompatível; decidir quando ocultar com 404 e quando retornar 409 por estado/conflito ao dono, inclusive repeated complete/abort, operação já concluída/expirada e corrida entre elas. Reutilizar envelope herdado `{ statusCode, error, message }` com códigos de domínio, sem vazar existência a terceiros. Incluir status, playback/JPEG/download e links previamente emitidos na matriz; acesso anônimo continua fora do escopo, e logout não revoga instantaneamente URL bearer. Não se pede nova arquitetura auth nem UI.

### Historical Missing Decisions

_None._

Check 3 e gate de cobertura: **9/9 capacidades** mapeiam para ≥1 TD atual; estratégias para storage, broker, upload, durabilidade, worker, mídia, URL/acesso e benchmark existem. As condições abertas são AMB/OQ dos TDs existentes, não “TD ausente”. O envelope de erro é herdado de auth/TD-07; OpenAPI é coberto pelos TDs correlacionados. Shared-types sync não dispara: não há UI ativa nem lógica frontend nova nesta fase.

### Historical Dependency Gaps

_None._

Check 4: config, DB, auth, canal e contrato de erros têm herança consolidada. As dependências internas estão expressas (TD-05 → broker; worker → sessão/fence e orçamento; readiness → mídia/JPEG; URL → endpoint/ownership); valores de recuperação e budgets ficam em AMB-3/7, não em gap de entrega anterior. Deferrals frontend herdados não transferem telas, logout ou confirmação/reset para a Fase 03.

### Historical Inherited Constraint Conflicts

_None._

Check 5: os TDs atuais preservam factories/configuração tipada, integração DB e contratos auth/erros/OpenAPI. Divergências documentadas entre recomendações e implementação da auth são resolvidas pelas **Notes** herdadas, não novos ICC. Herança frontend informa contratos futuros sem expandir UI/BFF/sessão nesta entrega.

### Historical Unresolved Open Questions

_Nenhum TD está marcado `pending`; os quatro itens abaixo vêm de condições explicitamente abertas na aprovação e nas recomendações, não de reclassificação do status `decided`._

- **OQ-1** — **Versões e compatibilidade do stack candidato permanecem abertas.** [TD-01/02](context.md#L88-L98) condicionam BullMQ 6.7.10, integração Nest/BullMQ/ioredis, SDKs e peers/engines; alternativas não foram escolhidas automaticamente. [TD-07/08](context.md#L124-L134) deixam FFmpeg 9.1/9.0.3 e eventual Execa candidatos, com Node/ESM/build compatíveis ainda sem certificação. **Pergunta a resolver nos TDs existentes:** quais versões/engines/peers e combinação efetiva serão aceitos, e qual fallback autorizado se os candidatos não forem compatíveis com a base herdada? Relatos R1/R3 e documentação histórica não equivalem a pins ou execução. Nenhuma versão foi instalada/selecionada aqui.

- **OQ-2** — **Imagens e binários reproduzíveis MinIO/FFmpeg não comprovados.** [TD-04](context.md#L106-L110) afirma que nenhuma imagem/digest/manifest ARM64 foi comprovada; fonte/release não é imagem e Quay 401 não prova ausência. [TD-07/08/09](context.md#L124-L140) exigem comprovar binários, codecs/encoders/filtros. **Pergunta a resolver:** qual build identificável, base/digest, arquitetura efetivamente suportada e conjunto de binários/assets/encoders satisfazem o ambiente Docker e a matriz aprovada? Definir evidência mínima de bootstrap e conformidade multipart/checksum/CORS/Range/HEAD/cleanup do MinIO escolhido. Isso é condição de aceite de TDs existentes, não ausência de distribuição decidida; nenhum digest, imagem ou teste runtime é inventado.

- **OQ-3** — **Licenças, manutenção MinIO e redistribuição FFmpeg sem aceite.** [TD-04](context.md#L106-L110) mantém AGPL, patches futuros e manutenção abertos, condicionando A à aceitação explícita do risco e propondo B se suporte mantido for obrigatório. [TD-08](context.md#L130-L134) requer revisão GPL/libx264/redistribuição. **Pergunta a resolver:** o desafio aceita essas obrigações/riscos, quem mantém patches e qual condição demanda distribuição suportada/alternativa? Registrar aceite e limites de uso/redistribuição, sem tratar build bem-sucedido como solução para licença, vulnerabilidades futuras ou manutenção. Não foi feita conclusão jurídica nesta validação.

- **OQ-4** — **Política de checksum e conformidade MinIO continuam GAP.** [TD-03](context.md#L100-L104) recomenda Content-MD5 por parte onde validado, oferece SHA-256/CRC se suportado e SHA-256 total “se requerido”; adapter/hashing e compatibilidade de headers permanecem abertos. **Pergunta a resolver em TD-02/03:** qual checksum obrigatório por parte e/ou arquivo, quais headers assinados e evidência de suporte do build escolhido, e qual desfecho para divergência/ausência? Definir vínculo entre manifesto congelado, ListParts paginado e HEAD final sem tratar ETag multipart como hash total nem `WHEN_REQUIRED` como política de integridade. MD5 para corrupção não é autenticidade adversarial; não presumir eficácia apenas pelo SDK candidato.

### Historical UI Coverage Gaps

_None — skipped: `UI Inventory` ausente; UI de vídeos e implementação frontend fora do escopo._

Check 7 não é aplicável; não há verbos/inventory a comparar. Ausência da seção não exige extensão de inventário nem novas capacidades UI. `Non-UI / Deferred Capabilities` vazio não invalida o skip; deferrals herdados são informacionais.

## Resolved Issues

- **AMB-7 — resolved_by: phase-03-videos/TD-12**,2026-11-29. Proposta exata aprovada: estimador de mídia, Oremux/Oencode, I+O+T+H por dispositivo/cópias/headroom/crescimento não materializado, re-reserva dinâmica/timer1s e pressão→parar admissions/failed recuperável/close/cleanup parcial/original-intenção-vencedor preservados. API512MiB/Redis256MiB(maxmemory96MiB)/MinIO1GiB/worker2CPU2GiB, CPUs/margens/estágios da proposta escolhidos, não aplicados nem requisitos originais. Sem teto CRF/quota output/duração/resolução/FPS. Medição/caps/admission/10GB/benchmark obrigatórios posteriores, não executados.
- **OQ-2 — resolved_by: phase-03-videos/TD-07** (tambémTD-04/08),2026-11-29. Receita nativa/pins oficiais MinIO/Go/x264+SHA, flags/toolchain/snapshot Debian/pacotes/fonte/notices/proveniência escolhidos. x264 commit b35605ace3ddf7c1a5d67a2eb553f034aef41d55, SHA cd71a7515b0e9a012e1ac9b1f8415bebcaf6fc97d4db32286642ac4c0fbe24f9; oficial+hash **não autoria PGP**. FFmpeg primário FCF986EA15E6E293A5644F10B4322F04D67658D8/PGP e apt autenticada InRelease→Packages→.deb obrigatórios antes de aceitar no SI; assinatura/closure instalada/build ARM64/digests finais/interop não executados. Escolhas materiais fechadas, não prova runtime ou promessa de chave inexistente.
- **OQ-4 — resolved_by: phase-03-videos/TD-10** (tambémTD-02/03),2026-11-29. Resolvida **somente documentalmente**: checksum/header assinado, manifesto/HEAD, CORS/origem, HTTP/expiração e abort/cleanup têm contratos de teste explícitos e falha retorna ao usuário sem fallback. Interop MinIO/SDK **não executada**, prova obrigatória posterior nos SIs; não equivale a runtime aprovado nem dispensa benchmark10GB.
- **AMB-1 — resolved_by: phase-03-videos/TD-03.** Aprovados10e9/64MiB/lote12/concorrência3,150partes no limite, geometry+manifesto/ListParts paginado+HEAD final; excesso temporário aceito com rejeição/cleanup, não quota de tráfego. Prova storage não executada.
- **AMB-2 — resolved_by: phase-03-videos/TD-03** (tambémTD-05/12). PUT900s, sessão/resume24h absoluta sem extensão, renew apenas uploading autorizado; após prazo sem nova URL, writes em voo reconciliados e abort idempotente. Não permite sweeper antecipar janela autorizada.
- **AMB-3 — resolved_by: phase-03-videos/TD-05** (tambémTD-01/06). 5 tentativas transitórias/5s/jitter0,5, lease60/heartbeat15/reconcile30, outbox terminal+7d e perdedores sem lease+24h; geração/fence/CAS invalidam tentativa antiga. Publicação finita/ciclo e outbox até terminal sem hot loop; retenção fila24h/1000 e7d/10000 não garante outbox. Provas recovery são gates.
- **AMB-4 — resolved_by: phase-03-videos/TD-08** (tambémTD-07). Input MP4/MOV/Matroska/WebM H264/HEVC/VP8/VP9 com AAC/PCM/Opus/Vorbis opcional; output MP4/H2648bit420/AAC-LC ou sem áudio/faststart; multicanal stereo, HDR/interlaced rejeitados v1 **nova restrição explícita aprovada**. Sem quotas duração/resolução/FPS; predicate/spec/browser matrix provisória devem ser verificados.
- **AMB-5 — resolved_by: phase-03-videos/TD-07** (tambémTD-08/11/12). Decodificar output inteiro inclusive remux antes de ready; corrupção/truncamento falha, metadados finitos/duração>0, probe30+retry60/stdout1MiB/stderr64KiB e JPEG validado; exit zero isolado não é prova. Não foi executado.
- **AMB-6 — resolved_by: phase-03-videos/TD-09.** min(1,D/2) e fallback primeiro frame decodificável,640x360 sem upscale/stretch,q3,30s,2MiB e JPEG decodificável/dimensões; nenhum frame válido→falha, não placeholder.
- **AMB-8 — resolved_by: phase-03-videos/TD-12.** Protocolo3x/10req/s/max20inflight,p95≤baseline+100ms E≤300ms,p99≤1s,zero5xx inesperado/timeouts,RSS≤+100MiB, transferência real válida10e9 mais workload representativo. MP4 free válido permitido na fronteira, não benchmark de complexidade. Critérios aprovados a verificar, não requisitos numéricos originais ou métricas medidas.
- **AMB-9 — resolved_by: phase-03-videos/TD-10** (tambémTD-02). Resolver307/no-store GET/HEAD300s; malformed/multiple Range400 domínio, válido206/416 storage; HEAD aplicação ignora Range e assina HEAD, GET download attachment sanitizado no destino; bearer não revoga instantaneamente. Prova HTTP/CORS continua gate.
- **AMB-10 — resolved_by: phase-03-videos/TD-11** (tambémTD-05/10). Auth ausente401,não dono/inexistente404,dono/estado409; bytes somente ready. Replay complete mesmo manifesto→estado atual,diferente409,complete-abort incompatível409,abort repeat idempotente; envelope herdado, sem acesso anônimo/alterar auth. Testes pendentes.
- **OQ-1 — resolved_by: phase-03-videos/TD-01** (tambémTD-02/04/06/07). Versões selecionadas e peers/engines/registry/source/OCI documentais confirmados no cache; sem fallback/downgrade antigo automático. **Somente resolução documental**; runtime/bootstrap continua gate não executado, build/proveniência em OQ-2.
- **OQ-3 — resolved_by: phase-03-videos/TD-04** (tambémTD-01/08). Autorização local Community source-build AGPL e FFmpeg/libx264 GPL com fonte/notices, sem enable-nonfree/publicação/parecer jurídico; Redis7.4.12 **RSALv2/SSPLv1 explicitamente autorizado**, não AGPL. Aceite de uso não é certificação de segurança/manutenção/redistribuição externa. Mudança de uso/suporte exige consultar usuário.
