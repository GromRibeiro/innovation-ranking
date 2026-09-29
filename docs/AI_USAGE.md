# Uso de IA no desenvolvimento

Ferramenta utilizada: **Claude Code**, com subagentes de projeto definidos em
`.claude/agents/`.

## Estratégia multiagente

O trabalho foi dividido entre cinco subagentes especializados. Cada um tem um
escopo de arquivos restrito e apenas as ferramentas necessárias para sua função.
A delegação é orientada pelo campo `description` de cada agente.

| Agente | Escopo | Ferramentas | Motivo da separação |
|---|---|---|---|
| `db-architect` | `backend/prisma/` (schema, migrations, seed) e serviço `db` do docker-compose | Read, Write, Edit, Glob, Grep, Bash | O modelo de dados concentra as regras mais sensíveis (ledger imutável, agregado mensal, idempotência). Um único dono do schema evita alterações ad hoc feitas durante a implementação da API e garante que cada índice seja justificado. |
| `backend-dev` | `backend/src/` e `backend/test/` | Read, Write, Edit, Glob, Grep, Bash | Implementa os casos de uso sobre um schema estável e entrega os testes unitários junto com cada feature. Não altera o Prisma: pede mudanças ao db-architect, o que mantém a fronteira entre domínio/API e persistência. |
| `frontend-dev` | `frontend/` | Read, Write, Edit, Glob, Grep, Bash | A interface tem regras próprias (mobile first, tokens semânticos, pt-BR, estados de loading/vazio/erro) e consome a API apenas pelo contrato documentado em `docs/examples/`. Entrega teste de cada componente e hook. |
| `test-engineer` | Apenas arquivos de teste (`*.spec.ts`, `*.test.tsx`, `backend/test/`), mocks, fixtures, handlers MSW e configurações de teste | Read, Write, Edit, Glob, Grep, Bash | Amplia a cobertura, escreve casos de borda e E2E e mantém a infraestrutura de testes (thresholds, MSW, scripts). Procura falhas no código dos outros sem poder alterar código de produção. |
| `reviewer` | Projeto inteiro, somente leitura | Read, Glob, Grep, Bash (só lint, testes, cobertura e build) | Avalia o trabalho dos demais contra o `CLAUDE.md` e o `REQUIREMENTS.md`, reportando problemas por severidade e um checklist dos requisitos. |

### Três papéis na qualidade

A qualidade do código é responsabilidade de três papéis diferentes, cada um com um
ponto de vista próprio:

1. **Quem escreve a feature testa o caminho feliz.** O backend-dev e o
   frontend-dev entregam código e testes unitários juntos, na mesma tarefa.
   Garantem que a feature faz o que foi pedido e que atinge a cobertura mínima.
2. **O test-engineer procura falhas sem o viés de quem escreveu.** O autor tende a
   testar os cenários em que já pensou ao implementar. O test-engineer parte dos
   requisitos (casos de borda e E2E obrigatórios) e não do código, e tenta
   quebrar a feature: período vazio, empate, estorno duplo, peso alterado depois
   do evento, evento duplicado, IA indisponível.
3. **O reviewer audita sem poder alterar nada.** Verifica o código e os testes
   contra as regras do projeto, incluindo a qualidade dos próprios testes
   (asserts fracos, unitários que acessam banco, cobertura abaixo do mínimo).

### Por que o test-engineer não pode alterar código de produção

Um teste que falha tem duas saídas: corrigir o comportamento ou fazer o teste
passar de qualquer jeito. Se o mesmo agente pudesse mexer no teste e no código,
a tentação seria "corrigir" o teste ajustando o código até ele passar (ou
relaxando o assert), em vez de corrigir o comportamento de acordo com a regra de
negócio.

Com o escopo de escrita limitado a testes, mocks, fixtures e configurações de
teste, o test-engineer só consegue **registrar** o problema: mantém o teste que
reproduz o bug, documenta o comportamento esperado e o atual, e devolve ao
agente dono do código. Assim o teste continua sendo a especificação do
comportamento correto, e não um espelho do que o código faz hoje.

### Por que o reviewer não tem permissão de escrita

O objetivo é **separar quem produz de quem avalia**. Se o revisor pudesse editar
arquivos, a tendência seria "consertar e aprovar" no mesmo passo — e o código
acabaria sendo aprovado por quem o escreveu, sem uma verificação independente.

Sem Write e Edit (e com Bash restrito a lint, testes, build e comandos de
leitura do git), o reviewer só consegue apontar problemas com arquivo, linha e
correção recomendada. A correção volta para o agente dono daquele escopo, e uma
nova revisão confirma o ajuste. Isso produz um ciclo explícito
produzir → revisar → corrigir → revisar, com rastro de cada decisão.

## Registro por fase

### Fase 0 — Configuração dos subagentes
- **Pedido:** criar os quatro subagentes do projeto em `.claude/agents/` e
  documentar a estratégia multiagente.
- **Gerado:** `db-architect.md`, `backend-dev.md`, `frontend-dev.md`,
  `reviewer.md` e este documento. Nenhum código de aplicação.
- **Correção humana:** _a preencher após revisão._

### Fase 0.1 — Regras de testes nos agentes
- **Pedido:** incorporar aos agentes as novas regras de testes do `CLAUDE.md` e do
  `REQUIREMENTS.md` e criar o agente `test-engineer`.
- **Gerado:** atualizações em `backend-dev`, `frontend-dev`, `db-architect` e
  `reviewer`; novo `test-engineer.md`; esta seção sobre os três papéis de
  qualidade. Nenhum código de aplicação nem teste.
- **Correção humana:** _a preencher após revisão._
- **Cobertura de testes:** não se aplica (ainda não há código).

### Fase 1 — Camada de dados (db-architect)
- **Pedido:** schema Prisma com users, ideas, scoring_rules, score_events,
  user_monthly_scores e audit_logs; índices do agregado e do ledger; unicidade
  parcial `(idea_id, event_type)` para eventos automáticos; seed com 30 usuários em
  5 departamentos + 1 admin, ~150 ideias em 12 meses, ajustes e estornos
  justificados, com o agregado populado pela lógica transacional; query de
  conferência ledger × agregado.
- **Gerado:**
  - schema e migration inicial, com os CHECKs de negócio;
  - triggers que bloqueiam UPDATE e DELETE em `score_events` e `audit_logs`, e trigger de validação de estorno;
  - UNIQUE em `reversed_event_id` contra estorno duplo;
  - seed determinístico (PRNG seed 42, data de referência 2026-09-28);
  - `recordScoreEvent` (evento + upsert atômico do agregado + auditoria na mesma transação);
  - factories para testes de integração e queries de conferência em `backend/prisma/sql/`.
- **Resultado verificado:**
  - 276 eventos no ledger somando 11230 pontos;
  - 131 linhas no agregado somando 11230;
  - a query de divergências retorna 0 linhas;
  - UPDATE e DELETE no ledger, evento duplicado e estorno duplo são rejeitados pelo banco;
  - o seed é idêntico em 3 execuções.
- **Correção humana:** _a preencher após revisão._
- **Cobertura de testes:** não se aplica (apenas o teste padrão do scaffold; a
  infraestrutura de testes será configurada pelo test-engineer).
