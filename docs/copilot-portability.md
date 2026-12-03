# Portabilidade da fundação de IA — GitHub Copilot

**Verificado em:** 2026-11-29

**Ambiente observado:** VS Code 1.135.0 no macOS; GitHub Copilot na sessão de execução do desafio. O resultado desta sessão não comprova automaticamente a configuração de outra máquina.

## Fonte única e mapa original → equivalente

| Original | Uso no Copilot | Evidência/limite |
| --- | --- | --- |
| [CLAUDE.md](../CLAUDE.md) e [instruções do backend](../nestjs-project/CLAUDE.md) | Reutilizar o formato Claude suportado pelo VS Code; não criar cópia divergente. | Instruções presentes no contexto desta sessão; comandos do backend executados no container. |
| [.claude/rules/](../.claude/rules/) | Reutilizar rules com escopo `paths`, sem converter todos os arquivos para duplicatas. | Rules listadas no contexto e conteúdo de uma rule consultado. Não houve edição de fontes da aplicação nesta etapa. |
| [.claude/skills/](../.claude/skills/) | Reutilizar skills existentes e suas referências relativas. | Guia de testes e skill `implement` carregados nesta retomada. |
| Skills com `disable-model-invocation: true` | Invocação explícita pelo usuário; no fluxo manual autorizado, consultar os arquivos da etapa para seguir o procedimento equivalente. | A propriedade impede carregamento automático; não foi removida para alterar a intenção das skills. |
| [.claude/agents/](../.claude/agents/) | Reutilizar agentes Claude; o coordenador despacha os agentes de leitura, sem pedir ao usuário invocação individual. | `plan-reader` foi despachado com argumento `3` e retornou as nove capacidades da fase e os vizinhos. Isso demonstra esse agente, não todos os agentes do pipeline futuro. |
| `Read`, `Grep`, `Glob`, `Agent`/`Task` nos procedimentos Claude | Mapear para leitura de arquivos, busca textual, busca por glob e despacho de subagent disponíveis nesta sessão. | Explorações e chamada a `plan-reader` executadas; preservar contratos de entrada/saída e gates. |
| [Configuração MCP](../.mcp.json) | Context7 HTTP no formato nativo `mcpServers`, com endpoint oficial, sem segredo. Preservar a entrada Postgres original como compatibilidade, sem usá-la no roteiro adaptado. | Handshake MCP e `tools/call` executados no endpoint configurado; ferramentas Context7 da sessão também usadas. Descoberta automática da nova entrada em outra sessão requer confiança/recarregamento no editor. |
| Acesso MCP Postgres/DBCode | Substituição aprovada por `psql` no serviço `db`, mantendo leitura real e isolamento de testes. | Divergência do enunciado registrada no [roteiro](plano-execucao-desafio-fase-03.md); não equivale a MCP Postgres funcional. |
| Comandos de verificação | Tarefas VS Code com comandos Docker em [.vscode/tasks.json](../.vscode/tasks.json). | Dependências, typecheck, baseline isolado e lint sem autofix executados por tarefas. |

## Pipeline preservado

Executar research → context → validate → resolve → revalidate → build → specs quando aplicáveis → implement. As etapas continuam sequenciais, com aprovação de decisões e specs. Não criar artefatos de uma etapa futura para contornar o bloqueio de uma anterior.

Durante preflight foi feita uma chamada de diagnóstico a `plan-reader`; ela não gera contexto, aprova decisões ou inicia o Gate C. No pipeline real, a etapa responsável despacha os agentes necessários internamente.

## Documentação oficial consultada

Context7, ID `/microsoft/vscode-docs`, em 2026-11-29:

- [VS Code 1.109: compatibilidade Claude e invocação de skills](https://github.com/microsoft/vscode-docs/blob/main/release-notes/v1_109.md).
- [Configuração MCP](https://github.com/microsoft/vscode-docs/blob/main/docs/agents/reference/mcp-configuration.md).

O suporte nativo torna desnecessária a duplicação da fundação existente. Nenhum segredo deve ser enviado ao chat ou versionado.

## Context7 reproduzível

Adicionado `context7` HTTP em [.mcp.json](../.mcp.json), URL `https://mcp.context7.com/mcp`, formato nativo documentado para VS Code. A entrada Postgres herdada não foi removida nem considerada requisito do roteiro adaptado.

Em 2026-11-29, o endpoint respondeu ao `initialize` com protocolo `2025-03-26`, servidor Context7 `4.9.1`. Uma requisição MCP `tools/call` para `resolve-library-id` com biblioteca PostgreSQL retornou `/websites/postgresql` e alternativas. Ambas executadas sem chave e com código de saída 0. Isso comprova o servidor e uma ferramenta real na configuração proposta; não simula descoberta automática da nova entrada pelo editor.

Documentação consultada via Context7, ID `/upstash/context7`: [clientes suportados](https://github.com/upstash/context7/blob/master/docs/resources/all-clients.mdx) e [limites/autenticação](https://github.com/upstash/context7/blob/master/docs/resources/troubleshooting.mdx). Acesso sem chave funcionou nesta verificação, mas está sujeito aos limites do serviço. Se autenticação for exigida futuramente, configurar em escopo pessoal/variável de ambiente, sem enviar a chave ao chat ou incluí-la no repositório.

## Diagnóstico dos agentes de leitura

Os seis agentes foram despachados internamente pelo coordenador, sem exigir invocação pelo usuário. Diagnóstico somente de leitura; não gerou artefatos do Gate C nem aprovou decisões.

| Agente | Entrada e resultado observado |
| --- | --- |
| `plan-reader` | Fase 3: nove capacidades e fases vizinhas retornadas. |
| `decisions-reader` | Fase 3: acesso a sete documentos, ausência da decisão da fase detectada, indicação de executar research. |
| `decisions-detail-reader` | Fase 3: abortou corretamente por ausência de documento phase-scope; recomendações dessa fase ainda não existem. |
| `phases-reader` | Fase 3: convenções herdadas e deferrals de 01–02 retornados. Não tornam UI parte da Fase 03. |
| `decisions-correlator` | Fase 3: shortlist por frontmatter retornada. Correlação não é aprovação de inclusão no contexto. |
| `inventory-digest-reader` | Inventário existente de auth-frontend da fase 2 retornado. Consulta de diagnóstico, sem adicionar UI à Fase 03. |
