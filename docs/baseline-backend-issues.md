# Bloqueios preexistentes do baseline backend

**Data:** 2026-11-29

**Status:** BL-01 e BL-02 corrigidos e verificados em 2026-11-29. Escopo separado da Fase 03; nenhuma implementação de vídeos.

## BL-01 — Limpeza incompleta da suíte de migrations

- **Origem:** [migrations.integration-spec.ts](../nestjs-project/src/database/migrations.integration-spec.ts) remove tabelas e histórico, mas não remove tipos enum. [CreateAuthTokens](../nestjs-project/src/database/migrations/1777579850478-CreateAuthTokens.ts) cria `verification_tokens_type_enum` sem presumir existência prévia.
- **Reprodução observada:** migrations aplicadas no banco novo `streamtube_test_phase03_preflight_20261129`; suíte completa executada serialmente com `DB_NAME` e `DB_DATABASE` apontando para ele. Resultado: 22 suítes passaram, 1 falhou; 143 testes passaram e 1 falhou.
- **Erro:** `type "verification_tokens_type_enum" already exists` no `up()` da migration de tokens, também observado no teardown da suíte.
- **Diagnóstico:** catálogo do banco descartável confirmou que o enum ainda existe. `DROP TABLE ... CASCADE` não remove automaticamente o tipo enum independente. Não executar limpeza no banco principal como workaround.
- **Efeito adicional:** Jest informou handles abertos e não encerrou; o processo identificado, PID 250 no container, recebeu `SIGTERM` após o resultado ter sido capturado. Não foi usado `--forceExit` para simular aprovação.
- **Correção implementada:** a suíte remove `verification_tokens_type_enum` depois de remover as tabelas gerenciadas. O teardown verifica `isInitialized` e executa `destroy()` em `finally`, mesmo se `runMigrations()` falhar. As duas migrations históricas permaneceram intactas.
- **RED atualizado:** reprodução antes da correção, no banco descartável já migrado, com `--detectOpenHandles`: 1 suíte falhou, 1 teste falhou e 1 passou. O erro de enum reapareceu no teardown. O pool retido impediu o encerramento; o processo Jest exato, PID 2834, foi identificado e recebeu `SIGTERM`. Não foi usado `--forceExit`.
- **GREEN atualizado:** 1 suíte/3 testes passaram em duas execuções consecutivas, com encerramento natural. O teste adicional verifica reaplicação após reversão e ausência de migrations pendentes na segunda chamada. Entre as execuções, `migration:run` terminou com código 0 e `No migrations are pending`.
- **Recuperação do estado RED:** a primeira tentativa de CLI após a reprodução também falhou, código 1, pelo enum residual. A própria limpeza corrigida da suíte recuperou o banco descartável; não houve alteração de migration nem limpeza manual do banco principal.
- **Aceite:** cumprido; suíte completa verde e nenhum processo Jest remanescente após a verificação final.

## BL-02 — Lint herdado não passa

- **Comando observado:** `npm run lint -- --no-fix` dentro do container; termina com código 1.
- **Resultado:** 190 problemas, sendo 150 erros e 40 warnings.
- **Exemplos:** regras `no-unsafe-assignment`, `no-unsafe-member-access`, `unbound-method`, `require-await` e variáveis não utilizadas nos fontes/testes existentes. Não foram causados por implementação de vídeos, que não iniciou.
- **Correção implementada:** tipos de entidades nas fixtures; mocks com argumentos/retornos preservados e assinatura chamável sem `this`; fronteiras de mocks de `EntityManager`/query builders tipadas; `MailService` obtido pelo DI em vez de acesso privado; mocks assíncronos retornando `Promise.resolve()`; corpos Supertest descritos por contrato; respostas Mailpit tipadas; `DataSourceOptions['entities']` em vez de `Function`; união de resultado Joi estreitada pelo erro; remoção de variáveis/imports não utilizados.
- **Contrato TypeORM nos testes:** `revoked_at: IsNull()` substitui o `null as any` que não filtrava tokens ativos. A assinatura e o comportamento de produção de autenticação permaneceram inalterados.
- **Fonte de produção:** a única mudança é a descrição tipada de `code`/`detail` em [channels.service.ts](../nestjs-project/src/channels/channels.service.ts), mantendo os mesmos checks e a mesma propagação de erros.
- **Aceite:** cumprido. `npm run lint` e `npm run lint -- --no-fix` terminaram com código 0, sem erros ou warnings; typecheck e testes verdes. Nenhuma regra ESLint global/local foi desabilitada, nenhum manifest/lockfile foi alterado. Autofix restrito ao formato exigido das alterações; diff inspecionado para excluir mudanças cosméticas não relacionadas.

## Verificação final fresca

Todos os comandos npm/npx foram executados dentro de `nestjs-api`. Todos os testes e o CLI de migrations receberam explicitamente `DB_NAME` e `DB_DATABASE` iguais a `streamtube_test_phase03_preflight_20261129`, além dos demais valores de teste registrados nas [tarefas](../.vscode/tasks.json).

| Verificação | Resultado | Código |
| --- | --- | --- |
| Regressão migrations, duas execuções | 1 suíte/3 testes em cada execução; reaplicação e estado já migrado | 0 / 0 |
| CLI `migration:run` após recuperação e na cadeia final | Nenhuma migration pendente | 0 |
| Testes afetados | 10 suítes/87 testes passaram | 0 |
| `npm test -- --runInBand` completo | 23 suítes/145 testes passaram | 0 |
| `npm run test:e2e -- --runInBand` | 3 suítes/52 testes passaram | 0 |
| `npx tsc --noEmit` | Sem erros | 0 |
| `npm run lint` | 0 erros, 0 warnings | 0 |
| `npm run lint -- --no-fix` | Sem problemas, sem autofix | 0 |
| `npm run build` | Build concluído | 0 |
| `git diff --check` | Sem problemas de whitespace | 0 |

## Arquivos alterados

- [migrations.integration-spec.ts](../nestjs-project/src/database/migrations.integration-spec.ts)
- [auth.service.spec.ts](../nestjs-project/src/auth/auth.service.spec.ts)
- [auth.service.integration-spec.ts](../nestjs-project/src/auth/auth.service.integration-spec.ts)
- [auth.e2e-spec.ts](../nestjs-project/test/auth.e2e-spec.ts)
- [channels.service.ts](../nestjs-project/src/channels/channels.service.ts)
- [channels.service.spec.ts](../nestjs-project/src/channels/channels.service.spec.ts)
- [domain-exception.filter.spec.ts](../nestjs-project/src/common/filters/domain-exception.filter.spec.ts)
- [validation-exception.filter.spec.ts](../nestjs-project/src/common/filters/validation-exception.filter.spec.ts)
- [env.validation.integration-spec.ts](../nestjs-project/src/config/env.validation.integration-spec.ts)
- [create-test-data-source.ts](../nestjs-project/src/test/create-test-data-source.ts)
- [mailpit.ts](../nestjs-project/src/test/mailpit.ts)
- [users.service.integration-spec.ts](../nestjs-project/src/users/users.service.integration-spec.ts)
- Este registro, o [preflight](preflight-desafio-fase-03.md) e as [tarefas](../.vscode/tasks.json).

## Segurança e evidências

Todos os testes de banco executados nesta tentativa apontaram explicitamente para o banco descartável por ambas as variáveis usadas no código: `DB_NAME` (aplicação/CLI) e `DB_DATABASE` (helper de testes). A consulta final ao banco principal `streamtube` retornou zero tabelas de aplicação, como antes do baseline.

Na primeira tentativa, E2E e build não haviam sido alcançados. Na verificação final acima, ambos foram executados e passaram. A consulta posterior ao banco principal foi executada entre `BEGIN READ ONLY` e `COMMIT`, com `transaction_read_only = on`: `streamtube` continuou com **zero tabelas de aplicação**, código 0. O banco descartável contém as quatro tabelas de domínio, a tabela de histórico com as duas migrations e o enum esperado. Inspeção de processos no container mostrou somente `tail` e a própria consulta `ps`, nenhum Jest retido.

Branch `feature/f3-upload-video-processing` preservada; sem checkout, commit ou push. Configuração ESLint, migrations históricas, manifest e lockfile sem diff.

**Observações não bloqueantes do runtime herdado:** aviso Node `--localstorage-file` e depreciação de chamadas concorrentes de `pg` durante suites que usam `synchronize`. Não foram corrigidos neste escopo nem confundidos com warnings de ESLint. A documentação TypeORM retornou a versão exata 0.3.28; Context7 serviu Jest 30.5.2 como versão mais próxima de 30.3.0, portanto as assinaturas foram cruzadas com os tipos instalados, sem migração de dependências.

**Bloqueios residuais:** nenhum destes dois bloqueios do baseline. Gate A da Fase 03 ainda depende das demonstrações de portabilidade/Context7 registradas no [preflight](preflight-desafio-fase-03.md); não foi liberado por estas correções.
