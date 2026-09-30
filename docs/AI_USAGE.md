# Uso de IA

Este documento responde aos cinco pontos exigidos em
[REQUIREMENTS.md](REQUIREMENTS.md#requisitos-de-ia) e depois detalha a estratégia
multiagente e o registro de cada fase.

## Respostas aos requisitos de IA

### 1. Qual ferramenta foi usada

- **Desenvolvimento:** **Claude Code** (CLI e extensão do VS Code, da
  Anthropic), com uma sessão principal que orquestra e **cinco subagentes de
  projeto** definidos em [`.claude/agents/`](../.claude/agents/): `db-architect`,
  `backend-dev`, `frontend-dev`, `test-engineer` e `reviewer`. Todos seguem as
  regras de [`CLAUDE.md`](../CLAUDE.md).
- **Na própria solução:** a **API da Claude** (modelo `claude-opus-5-5`, pelo SDK
  oficial `@anthropic-ai/sdk`) classifica ideias e resume o período, com fallback
  heurístico local.

### 2. Como foi usada

1. **Contexto antes de código.** O `CLAUDE.md` define stack, regras de
   arquitetura (ledger imutável, camadas, justificativa em ações de admin, IA sem
   dados pessoais), regras de teste e de design. Cada agente o lê antes de
   qualquer tarefa.
2. **Um agente por escopo.** Cada fase foi delegada ao agente dono daqueles
   arquivos, com um briefing contendo o contexto das fases anteriores e os
   critérios de aceite. Quando uma tarefa dependia de outro escopo, a sessão
   principal encadeou os agentes com um **contrato explícito** entre eles:
   - na fase 5, o backend-dev criou os endpoints antes de o frontend-dev construir as telas;
   - na fase 6, db-architect, backend-dev e frontend-dev trabalharam em sequência.
3. **Verificação independente a cada entrega.** A sessão principal não aceitou o
   relatório de nenhum agente sem conferir: rodou lint, testes, build, a query
   ledger × agregado e buscas por cores soltas e segredos. Os números registrados
   abaixo são os conferidos.
4. **Registro contínuo.** Cada fase ganhou uma entrada neste arquivo com o pedido,
   o que foi gerado, o resultado verificado e a cobertura.
5. **Tarefas transversais direto na sessão principal.** O Docker Compose (fase 7)
   e ajustes pequenos de layout foram feitos sem subagente, por cruzarem escopos
   ou serem triviais.

### 3. Quais partes tiveram apoio de IA

Praticamente todo o código e a documentação foram **gerados por IA sob direção
humana**. O humano definiu requisitos, stack, regras e prioridades, pediu cada
fase e ajustou o resultado.

| Parte | Agente | Intervenção humana |
|---|---|---|
| Schema, migrations, triggers, seed determinístico, factories | db-architect | Definiu tabelas, índices obrigatórios e o volume do seed |
| API NestJS: pontuação, eventos, ideias, ranking, auth mock, admin, recalculate, E2E | backend-dev | Definiu endpoints, regra de desempate e fluxos a testar |
| Módulo de IA (Claude, heurístico, fallback, insights pseudonimizados) | db-architect, backend-dev, frontend-dev | Definiu os usos e a exigência de assincronia |
| Frontend (ranking, filtro, pódio, login, minhas ideias, admin, insights, gráfico) | frontend-dev | Pediu Headless UI, ícones MUI e shadcn; ajustou a posição dos toasts e o alinhamento dos cards |
| Docker Compose, Dockerfiles, nginx, `.env.example` | sessão principal | Definiu serviços, portas e o comportamento do seed |
| README, ARCHITECTURE, SECURITY, este documento | sessão principal | Definiu estrutura e tópicos; revisão final |

### 4. Limitações, riscos e cuidados

**Riscos observados durante o desenvolvimento, e como foram tratados:**
- **Relatórios otimistas.** Um agente pode relatar "tudo passa" sem que isso se
  confirme. *Cuidado:* toda entrega foi reverificada pela sessão principal antes
  de ser registrada.
- **Código que passa nos testes mas viola regras.** *Cuidado:* as regras críticas
  estão no banco, não só no código: triggers de imutabilidade, CHECK de
  justificativa, índices de idempotência. Essas garantias valem mesmo se um
  agente errar na aplicação.
- **Ferramentas gerando lixo.** O CLI do shadcn instalou pacotes errados (`cn`,
  `lucide-react`) e criou um componente não pedido. *Cuidado:* o agente foi
  instruído a revisar o diff; os pacotes foram removidos e o `shadcn init`, que
  sobrescreveria os tokens, não foi usado.
- **Vazamento sutil de privacidade.** A primeira versão dos insights permitia
  descobrir quem era o "Participante A" pelo departamento. Foi detectado pelo
  próprio backend-dev ao revisar dados reais e corrigido com k-anonimato.
- **Desvio de escopo.** Agentes com escopo restrito identificaram dependências
  fora dele (endpoints faltando, Dockerfile quebrado para o seed) e as
  **reportaram em vez de alterar**. A sessão principal decidiu quem corrigia.
- **Interrupções.** A fase 6c foi cortada por limite de sessão da API e retomada
  pelo mesmo agente, que revisou o estado antes de continuar.

**Limitações que continuam:**
- **Revisão independente só no fim.** O `test-engineer` e o `reviewer` só foram
  acionados na Fase 10, depois de todas as features prontas. Até lá, os testes
  eram escritos pelos mesmos agentes que escreviam as features. A revisão tardia
  encontrou dois problemas críticos que uma revisão por fase teria pego antes:
  uma ação de admin sem justificativa e um vazamento parcial de e-mail. Os dois
  foram corrigidos na Fase 11.
- **Código gerado por IA exige revisão humana** antes de produção, principalmente
  nas partes de segurança (auth mock, armazenamento do token).

**Na solução (IA em runtime):**
- o LLM pode errar a categoria ou o resumo; o resumo do período indica a origem
  ("Gerado por IA" ou "Resumo automático"), e cada ideia guarda em `ai_provider`
  quem a classificou;
- a app funciona 100% sem o LLM;
- timeout e recusa caem no heurístico.

### 5. Como a solução operaria com dados sensíveis

Resumo; o detalhe está em
[SECURITY_SENSITIVE_DATA.md](SECURITY_SENSITIVE_DATA.md).
- **Minimização:** o LLM recebe só título e descrição (classificação) ou números
  agregados com participantes pseudonimizados e k-anonimato por departamento
  (insights). Nome, e-mail, id e departamento individual nunca são enviados.
- **Mascaramento:** e-mail, CPF, CNPJ e telefone são mascarados antes do envio.
  Nomes em texto livre são um risco residual documentado.
- **Provedor:** a interface `AiProvider` permite usar a API comercial sem
  treinamento (com ZDR sob contrato), Claude via Bedrock ou Vertex na região da
  empresa, um modelo self-hosted, ou apenas o heurístico, sem nenhum envio.
- **LGPD × ledger imutável:** fatos (eventos) referenciam só `user_id`; a
  eliminação é feita anonimizando o titular em `users`, sem apagar o ledger.
- **Segredos, RBAC e criptografia:**
  - segredos só por ambiente, com a API recusando subir em produção sem `JWT_SECRET`;
  - rotas de admin com papel ADMIN, justificativa e auditoria imutável;
  - recomendações de TLS, KMS e menor privilégio no banco para produção.
- **No desenvolvimento:** os agentes trabalharam só com dados fictícios do seed
  (`@example.com`, sem nomes reais nos textos) e nenhum teste chama a API de IA
  real. Com dados reais, a recomendação é não expô-los a ferramentas de IA de
  desenvolvimento: usar sempre seed ou dados anonimizados.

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
- **Revisão humana:** o desenvolvedor revisou os cinco agentes e o `CLAUDE.md` e os refinou
  logo em seguida:
  - fixou o Prisma 7 (client em `src/generated`, adapter `pg`);
  - registrou que o Tailwind v4 não usa `tailwind.config`;
  - acrescentou as regras de testes que deram origem à Fase 0.1.

### Fase 0.1 — Regras de testes nos agentes
- **Pedido:** incorporar aos agentes as novas regras de testes do `CLAUDE.md` e do
  `REQUIREMENTS.md` e criar o agente `test-engineer`.
- **Gerado:** atualizações em `backend-dev`, `frontend-dev`, `db-architect` e
  `reviewer`; novo `test-engineer.md`; esta seção sobre os três papéis de
  qualidade. Nenhum código de aplicação nem teste.
- **Revisão humana:** o desenvolvedor revisou as novas regras de testes nos agentes e
  preparou o scaffold de backend, frontend e docker-compose (commit `chore:
  scaffold backend, frontend e docker compose`), usado como base pelos agentes.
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
- **Revisão humana:** o desenvolvedor revisou o schema, os índices e o seed, validou a
  conferência ledger × agregado (0 divergências) e commitou a fase (`feat(db): add
  Prisma ledger and seed`).
- **Cobertura de testes:** não se aplica (apenas o teste padrão do scaffold; a
  infraestrutura de testes será configurada pelo test-engineer).

### Fase 2 — Backend: scoring, events, ideas (backend-dev)
- **Pedido:** `ScoringService` puro + repository de regras; `POST /api/events`
  (endpoint simulado, ledger + agregado na mesma transação, idempotente);
  `POST /api/ideas` e `PATCH /api/ideas/:id/status` (transição gera evento,
  inválida retorna 400); validação global, filtro global de erros, logs
  estruturados e `GET /health`; testes unitários do `ScoringService`.
- **Gerado:**
  - módulos `scoring`, `events`, `ideas` e `health`, com `TransactionRunner` para delimitar transações nos services;
  - filtro global de erros no formato `{statusCode, error, code, message, details?, path, timestamp}`, mapeando os erros do Prisma e do Postgres sem vazar SQL;
  - logs JSON (`ConsoleLogger` nativo) dos eventos de negócio, só com ids;
  - idempotência respondendo 200 com o evento existente (`ON CONFLICT DO NOTHING`), verificada com 6 requisições paralelas;
  - remoção do `@nestjs/observe` do scaffold, que tinha credenciais fixas e enviava telemetria;
  - exemplos de request e response em `docs/examples/`.
- **Resultado verificado:**
  - lint limpo;
  - 204 testes unitários em 21 suites e 5 testes E2E;
  - ledger × agregado sem divergências após o smoke test.
- **Revisão humana:** o desenvolvedor revisou os módulos e validou as decisões propostas:
  - evento repetido responde 200 com o evento existente, não 409;
  - campo `code` no formato de erro;
  - remoção do `@nestjs/observe` do scaffold, que tinha credenciais fixas.
- **Cobertura de testes:** 100% de statements e lines e 88,85% de branches no global; `scoring.service.ts` com 100% de branches. Os thresholds que bloqueiam o build ainda não foram configurados (fica com o test-engineer).

### Fase 3 — Ranking, auth mock e admin (backend-dev)
- **Pedido:** `GET /api/ranking` (mensal/anual a partir do agregado, com
  desempate), `GET /api/ranking/periods`, `GET /api/users/:id/history`; auth mock
  com JWT e `RolesGuard` em `/api/admin`; rotas de admin (regras de pontuação,
  ajustes, estorno sem duplicidade, auditoria) com justificativa obrigatória;
  comando `recalculate`; E2E com Supertest; exemplos em `docs/examples/`.
- **Gerado:**
  - módulos `auth`, `ranking`, `users`, `admin`, `audit`, `recalculation` e `cli`;
  - desempate por pontos, depois por quem atingiu o total primeiro (lendo o ledger só para os empatados) e depois por nome;
  - `PUT /api/admin/scoring-rules/:eventType`, uma regra por requisição, para cada mudança ter sua própria justificativa e auditoria;
  - estorno duplo bloqueado no service (409) e pelo índice único do banco;
  - `npm run scores:recalculate` com `--dry-run`;
  - E2E rodando num banco isolado `innovation_ranking_test`;
  - thresholds de cobertura no `jest.config.ts`;
  - dependência nova: `@nestjs/jwt`.
- **Resultado verificado:**
  - lint limpo;
  - 488 testes unitários e 47 E2E em 3 suites;
  - ledger × agregado sem divergências após re-seed.
- **Revisão humana:** o desenvolvedor definiu a regra de desempate e os E2E obrigatórios,
  revisou os endpoints e validou as escolhas de implementação: posição sequencial,
  admin fora do ranking, um PUT por regra de pontuação e JWT sem passport.
- **Cobertura de testes:** 99,89% statements, 97,07% branches, 99,48% functions
  e 99,88% lines no global; todos os `*.service.ts` com 100%.

### Fase 4 — Frontend do ranking (frontend-dev)
- **Pedido:** layout com header azul, `services/api.ts` tipado, hook `useRanking`,
  componentes puros `PeriodFilter` (sincronizado com a URL), `Podium` e
  `RankingTable` (cards abaixo de `md`), estados de loading, vazio e erro, e
  testes Vitest do `Podium` e do `PeriodFilter`.
- **Gerado:**
  - página de ranking com o filtro na URL (`?period=month&year=2026&month=8`);
  - componentes puros de ranking e de feedback (skeletons, vazio, erro com "Tentar novamente");
  - `ApiError` tipado e hooks `useRanking` e `useRankingPeriods`;
  - tokens extras no `@theme`: `primary-soft`, `surface-muted`, `line` e `danger`;
  - `ink` ajustado para neutral-900;
  - testes com Vitest, Testing Library e MSW;
  - devDependencies novas: vitest, coverage-v8, jsdom, Testing Library e msw.
- **Resultado verificado:**
  - lint limpo;
  - 144 testes em 17 arquivos;
  - build passando;
  - nenhuma cor solta nos componentes, e ouro/prata/bronze só em `Medal.tsx`;
  - sem rolagem horizontal em 375px, verificado pelo agente com Chrome headless.
- **Revisão humana:** o desenvolvedor revisou a tela contra a API real e reconstruiu o
  ambiente Docker (`docker compose up --build`) ao identificar que o container do
  backend rodava uma imagem antiga.
- **Cobertura de testes:** 100% global (statements, branches, functions e lines).
  Os thresholds que bloqueiam o build ainda não foram configurados (fica com o test-engineer).

### Fase 5 — Login mock, Minhas ideias e área admin (backend-dev + frontend-dev)
- **Pedido:** tela de login mock com select de usuário; página "Minhas ideias"
  com envio e simulação de aprovação e implementação; área admin protegida por
  role com lista de usuários e extrato, `AdjustPointsModal`, estorno pelo extrato,
  `ScoringRulesEditor` e audit log; feedback de sucesso e erro em todas as ações.
- **Orquestração:** o frontend dependia de rotas que não existiam, então o
  backend-dev entrou antes do frontend-dev (5a) com um contrato explícito, repassado depois ao frontend-dev (5b).
- **Gerado (5a, backend):**
  - `GET /api/auth/users` para o login mock (sem e-mail);
  - `GET /api/admin/users` com busca que ignora acentos e com paginação;
  - `GET /api/ideas/mine`;
  - `POST /api/ideas` e `PATCH /api/ideas/:id/status` passaram a exigir JWT, com o autor vindo do token.
- **Gerado (5b, frontend):**
  - `AuthProvider` com o token em `sessionStorage` (risco documentado) e tratamento de 401;
  - rotas protegidas por role;
  - páginas de login, Minhas ideias e admin, com sub-rotas para usuários, extrato, regras e auditoria;
  - modal acessível, `JustificationField` com contador;
  - toasts acessíveis e mensagens em pt-BR mapeadas pelo `code` do erro;
  - nenhuma dependência nova.
- **Resultado verificado:**
  - backend: lint limpo, 524 testes unitários e 64 E2E;
  - frontend: lint limpo, 474 testes e build passando;
  - nenhuma cor solta, e ouro/prata/bronze só em `Medal.tsx`;
  - ledger × agregado sem divergências;
  - fluxos exercitados em 375px contra a API real, verificados pelo agente com Chrome headless.
- **Revisão humana:** o desenvolvedor revisou o contrato dos endpoints antes da construção
  das telas. Ao validar a interface, pediu para mover os toasts de sucesso e erro do
  rodapé para o canto superior direito.
- **Cobertura de testes:**
  - backend: 99,9% statements e 97,19% branches no global;
  - frontend: 98,36% statements e 96,91% branches no global;
  - frontend: 100% em `components/ranking` e `hooks`.

### Fase 6 — IA na solução: classificação de ideias e insights (db-architect + backend-dev + frontend-dev)
- **Pedido:** módulo `ai` com a interface `AiProvider` e duas implementações:
  `ClaudeProvider` (via `AI_API_KEY`) e `HeuristicProvider`. Classificar a categoria
  e gerar um resumo de uma linha ao criar uma ideia, de forma assíncrona;
  `GET /api/ranking/insights` a partir de dados agregados e pseudonimizados;
  timeout e tratamento de erro; `InsightsCard` e categoria das ideias no frontend;
  testes com o provider mockado.
- **Orquestração:** três agentes em sequência, cada um recebendo o contrato do anterior:
  - 6a (db-architect): colunas no banco;
  - 6b (backend-dev): módulo `ai` e endpoint de insights;
  - 6c (frontend-dev): tela.

  A 6c foi interrompida por limite de sessão da API e retomada no mesmo ponto.
- **Gerado:**
  - **6a:**
    - nova migration em `ideas` com `category`, `summary`, `ai_status`, `ai_provider` e `ai_processed_at`, mais CHECKs de coerência e um índice parcial para as ideias pendentes;
    - seed determinístico com categorias.
  - **6b:**
    - `ClaudeProvider` com o SDK oficial `@anthropic-ai/sdk`: modelo `claude-opus-5-5` (configurável por `AI_MODEL`), saída estruturada por JSON schema, effort `low`, timeout configurável e erros tipados;
    - `HeuristicProvider` por palavras-chave e templates;
    - `FallbackAiProvider`, que cai no heurístico se o Claude falhar; sem chave, a app usa só o heurístico;
    - classificação em fila em memória depois do commit, com reprocessamento das pendentes no boot;
    - insights com cache de 10 min.
  - **6c:**
    - `InsightsCard` independente do ranking;
    - `IdeaCategoryBadge` e `IdeaClassification`;
    - polling enquanto houver ideias pendentes.
- **Cuidados com dados sensíveis:**
  - Só título e descrição da ideia são enviados ao LLM.
  - E-mail, CPF, CNPJ e telefone são mascarados antes do envio.
  - O texto do usuário vai delimitado, com instrução para ser tratado como dado.
  - Nos insights, os participantes aparecem como "Participante A/B/C".
  - O `stats` da resposta mostra exatamente o que foi enviado ao provider.
  - Risco residual: nomes próprios no texto livre não são detectados.
- **Correção durante a fase:** ao revisar a própria captura de agosto de 2026, o
  backend-dev viu que um departamento com um único participante permitia
  descobrir quem era o "Participante A". Passou a agrupar em "Outros
  departamentos" os departamentos com menos de 3 participantes (k-anonimato).
  Validado pelo desenvolvedor.
- **Resultado verificado:**
  - backend: lint limpo e 707 testes unitários; o agente relatou também 72 E2E passando;
  - frontend: lint limpo, 549 testes e build passando;
  - nenhum teste chama a API real;
  - nenhuma chave no código;
  - o agente testou o fluxo real (ideia sai de pendente e recebe categoria) e o card em 375px, só com o heurístico, porque não havia chave.
- **Revisão humana:** o desenvolvedor revisou o fluxo assíncrono e a pseudonimização,
  validou o k-anonimato por departamento nos insights e conduziu a retomada da 6c
  depois da interrupção.
- **Cobertura de testes:**
  - backend: 99,86% statements e 96,52% branches no global; `src/ai` com 99,61% statements;
  - frontend: 98,38% statements e 97,04% branches no global; 100% em `components/ranking` e `hooks`.

### Fase 7 — Docker Compose completo (orquestrador, sem subagente)
- **Pedido:** compose com `db`, `backend` e `frontend`; Dockerfile multi-stage do
  backend com entrypoint (`prisma migrate deploy` e seed com `SEED=true`),
  `depends_on` com o banco saudável e healthcheck; frontend com o build do Vite
  servido por nginx, proxy de `/api` e porta 8080; `.env.example` completo.
- **Por que sem subagente:** a tarefa cruza os escopos de três agentes (serviço `db`,
  imagem do backend e imagem do frontend), e nenhum deles tem o compose inteiro.
- **Gerado:**
  - backend em 3 estágios (deps, build, runtime), rodando como usuário `node`, com `HEALTHCHECK` em `/health`;
  - frontend com nginx, gzip, cache longo em `/assets`, fallback de SPA e headers de segurança;
  - compose com `depends_on` em cadeia por healthcheck (db → backend → frontend), variáveis obrigatórias com `:?`, variáveis de IA repassadas ao backend e portas configuráveis;
  - `.env.example` comentado;
  - `.dockerignore` que exclui `.env`, `coverage` e o client gerado local.
- **Correção de problema herdado:** a imagem antiga não copiava `src/generated` nem o
  `tsconfig.json`, então `SEED=true` falharia. O db-architect já tinha apontado isso
  na fase 1.
- **Resultado verificado:**
  - `docker compose up --build` deixou os 3 serviços saudáveis;
  - com `SEED=true`, as migrations e o seed rodaram no boot;
  - pelo nginx em :8080, `/` e `/admin/usuarios` responderam 200, e `/api/ranking` e `/api/ranking/insights` responderam com dados;
  - `/health` respondeu 200 com o banco no ar;
  - ledger × agregado sem divergências.
- **Limitação:** a imagem do backend tem 996 MB, porque o runtime leva as
  devDependencies (CLI do Prisma para as migrations e ts-node para o seed).
  Próximo passo: compilar o seed para JS e separar as dependências de produção.
- **Revisão humana:** o desenvolvedor validou a subida completa do ambiente (três serviços
  saudáveis e seed no boot) e manteve o nome `docker-compose.yaml`.
- **Cobertura de testes:** não se aplica (infraestrutura; nenhum código de aplicação mudou).

### Fase 8 — Headless UI, ícones Material UI e gráfico shadcn (frontend-dev)
- **Pedido:** personalizar o frontend com Headless UI e ícones do Material UI, e
  criar um gráfico (shadcn) na tela de ranking com as informações do resumo do
  período.
- **Gerado:**
  - **Headless UI:**
    - abas do `PeriodFilter` (`Tab`), com a URL como fonte de verdade;
    - `Modal` sobre `Dialog`, com foco preso e página inerte;
    - toasts com `Transition`, respeitando `motion-reduce`;
    - menu da conta no header (`Menu`).
    - Os `<select>` nativos foram mantidos de propósito, por serem melhores no mobile.
  - **Ícones Material UI (Rounded):** entram pelo wrapper `Icon`, que aplica
    `aria-hidden` e usa a cor dos tokens. Aparecem em header, abas, medalhas,
    estados vazio e erro, toasts, ações do admin, status e categoria das ideias.
    Não se usa `ThemeProvider` nem `sx`.
  - **Gráfico:** `InsightsChart` sobre o `chart` do shadcn (Recharts), carregado sob demanda.
    - 4 visões em abas: eventos, categorias, departamentos e comparativo.
    - Tabela oculta com os mesmos números, para leitores de tela.
    - Usa a mesma query dos insights, sem um segundo request.
    - Tokens `chart-1..5` derivados do azul e de neutros; ouro, prata e bronze ficaram de fora.
- **Correções feitas pelo agente no CLI do shadcn:**
  - o CLI instalou os pacotes npm `cn` e `lucide-react`, que foram removidos;
  - criou um `card.tsx` que não foi pedido, que foi apagado;
  - o `chart.tsx` usava classes do tema do shadcn, trocadas pelos tokens do projeto.

  O `shadcn init` não foi usado, para não sobrescrever os tokens do `index.css`.
- **Dependências novas (pedidas pelo usuário):**
  - `@headlessui/react`;
  - `@mui/icons-material`, com os peers `@mui/material`, `@emotion/react` e `@emotion/styled`;
  - `recharts`, `clsx` e `tailwind-merge`.
- **Impacto no bundle:**
  - chunk inicial foi de 113,8 para 184,8 kB gzip;
  - o gráfico fica num chunk separado de 113,2 kB gzip, carregado sob demanda;
  - o Vite avisa que o chunk inicial passa de 500 kB.
- **Resultado verificado:**
  - lint limpo, 594 testes em 83 arquivos e build passando;
  - nenhuma cor solta, e ouro/prata/bronze só em `Medal.tsx`;
  - container em :8080 reconstruído e saudável;
  - sem rolagem horizontal em 375px e 1280px, verificado pelo agente com Chrome headless.
- **Revisão humana:** o desenvolvedor revisou a interface e pediu dois ajustes:
  - subir o card de resumo e o gráfico até a altura do filtro de período no
    desktop (ajuste de grid em `RankingPage.tsx`);
  - atualizar o `CLAUDE.md` com a nova stack, o que depois também foi levado às
    definições dos agentes.
- **Cobertura de testes:** 98,89% das linhas e 96,08% das branches no global;
  `components/ranking` com 100% das linhas; `hooks` com 100%.

### Fase 9 — Ajustes de interface e documentação de entrega (sessão principal)
- **Pedido:**
  - toasts no topo à direita;
  - card de resumo e gráfico alinhados à altura do filtro no desktop;
  - `CLAUDE.md` atualizado com a nova stack;
  - README (execução, credenciais mock, decisões, performance do filtro,
    limitações), `docs/ARCHITECTURE.md` (Mermaid), `docs/SECURITY_SENSITIVE_DATA.md`
    e consolidação deste documento nos 5 pontos do REQUIREMENTS.md.
- **Gerado:**
  - ajustes de uma linha em `Toaster.tsx` e de grid em `RankingPage.tsx`;
  - `CLAUDE.md` com Headless UI, ícones MUI, shadcn/Recharts, a lista completa de
    tokens e a infraestrutura;
  - os três documentos.
- **EXPLAIN com volume simulado:** o EXPLAIN do README foi medido em tabelas
  temporárias com os mesmos índices (360 mil linhas de agregado contra 5,4
  milhões de eventos), porque com o volume do seed o Postgres nem usa os índices.
  Resultado:
  - ranking mensal: 0,1 ms pelo agregado contra 109 ms pelo ledger;
  - ranking anual: 27 ms contra 401 ms.
- **Revisão humana:** o desenvolvedor revisou os documentos de entrega e validou os ajustes
  de layout na tela.
- **Cobertura de testes:** sem mudança (lint e testes do frontend verdes após os ajustes).

### Fase 10 — Testes e revisão independentes (test-engineer + reviewer)
- **Pedido:** acionar o `test-engineer` e depois o `reviewer`, garantindo que eles
  não falhariam por causa das adições feitas depois que foram criados.
- **Preparação:** as definições dos agentes ganharam uma seção "Contexto atual do
  projeto":
  - lista válida de tokens, incluindo `chart-*`;
  - bibliotecas aprovadas e os peers do MUI;
  - seletores do `chart.tsx` do shadcn que não são cores soltas;
  - `React.lazy`, Headless UI e Recharts nos testes;
  - `docker-compose.yaml`;
  - limitações já documentadas.

  Também foram corrigidas as referências antigas a `tailwind.config` e
  `docker-compose.yml` no frontend-dev e no db-architect.
- **Gerado pelo test-engineer**, sem alterar código de produção:
  - **thresholds no `vitest.config.ts`:** 70% global e 80% em `components/ranking`
    e `hooks`;
  - **pelo menos uma asserção por teste** nos dois lados (`requireAssertions` e `expect.hasAssertions`);
  - **3 suítes E2E novas:**
    - `ai-unavailable`: timeout, 5xx e recusa do Claude caem no heurístico; nenhuma PII no payload;
    - `ledger-invariants`: a query ledger × agregado depois de ideia, ajuste,
      estorno e mudança de peso; idempotência com 5 requisições paralelas; desempate
      por nome sem acento; ano vazio;
    - `admin-justification`: justificativa só com espaços, com 9 e com 10 caracteres; 403 em mais rotas;
  - **E2E existentes reforçados:** 5 testes que não tinham asserção passaram a conferir `code` e `details`;
  - **justificativa curta no frontend:** testes que enviam o formulário direto;
  - **`testTimeout` de 20 s** para evitar falhas intermitentes sob carga.
- **Bug encontrado pelo test-engineer:** e-mail com acento na parte local é
  mascarado só em parte antes do envio ao LLM (`backend/src/ai/ai-text.ts`).
  Registrado como `it.failing` e devolvido ao backend-dev.
- **Resultado do reviewer**, que auditou o projeto inteiro sem alterar nada:
  - **confirmados sem problemas:**
    - só repositories e o `TransactionRunner` acessam o Prisma, e o `ScoringService` é puro;
    - ledger imutável no código, nas migrations e no seed;
    - evento e agregado na mesma transação, e idempotência;
    - justificativa e auditoria em ajuste, estorno e peso;
    - ator vindo do token;
    - nenhuma PII nos logs;
    - nenhum segredo versionado;
    - nenhuma cor solta, e ouro/prata/bronze só nas medalhas.
  - **Crítico:**
    - admin muda o status de uma ideia alheia sem justificativa nem auditoria (gera pontos);
    - o vazamento parcial de e-mail acima.
  - **Importante:**
    - o autor pode se dar 260 pontos pela simulação de status (agora nas Limitações);
    - `occurredAt` sem limite inferior no `POST /api/events` público;
    - o placeholder de `JWT_SECRET` do `.env.example` não é barrado em produção;
    - documentação com números desatualizados, já corrigida;
    - trabalho sem commit.
  - **Sugestões:** 11 no total, entre elas contar a justificativa por code points,
    remover `@nestjs/observe`/`@nestjs/mau`, não logar a mensagem completa de
    erros do Prisma, CSP no nginx, Postgres só em `127.0.0.1` e `strict` explícito
    no `tsconfig` do frontend.
  - **Checklist:** todos os requisitos cumpridos, exceto a seção "Parte 1" do README
    (enunciados fora do repositório); a justificativa em ações de admin foi marcada
    como cumprida com ressalva (Crítico 1).
- **Resultado verificado pela sessão principal:**
  - backend: 708 testes unitários (1 `it.failing`) e 100 E2E;
  - frontend: 599 testes, com `test:cov` passando pelos thresholds;
  - ledger × agregado sem divergências.
- **Revisão humana:** o desenvolvedor analisou o relatório do reviewer e priorizou a correção
  dos achados críticos e importantes (Fase 11).
- **Cobertura de testes:**
  - backend: 99,86% statements e 96,52% branches;
  - frontend: 98,53% statements e 96,39% branches; `components/ranking` com 99,3% e `hooks` com 100%.

### Fase 11 — Correção dos achados da revisão (backend-dev + frontend-dev + reviewer)
- **Pedido:** corrigir os achados críticos (ação de admin sem justificativa e
  vazamento parcial de e-mail para o LLM) e os importantes da Fase 10. No caso do
  `.env.example`, manter os valores de demonstração, porque o repositório é
  privado e compartilhado apenas com o avaliador, e deixar isso justificado na
  documentação.
- **Gerado (backend-dev):**
  - `PATCH /api/ideas/:id/status` por ADMIN exige justificativa e grava
    `IDEA_STATUS_CHANGE` (`{from, to, authorId, scoreEventId}`) na mesma transação
    da mudança, do evento e do agregado;
  - mascaramento de e-mail com padrão Unicode, incluindo texto decomposto (NFD),
    normalizado para NFC antes do envio; CPF com espaços também mascarado; o
    `it.failing` virou teste normal;
  - simulação do fluxo de avaliação controlada por `IDEA_SELF_REVIEW`:
    - padrão `false` no código; o autor recebe 403 `SELF_REVIEW_DISABLED`;
    - `GET /api/ideas/mine` devolve `allowedTransitions` calculado no servidor;
  - admin não cria ideias (422 `ADMIN_NOT_SCORABLE`);
  - `POST /api/events` recusa `occurredAt` anterior à etapa da ideia (422 `EVENT_BEFORE_STAGE`);
  - placeholders de `JWT_SECRET` reconhecidos, com aviso no boot sem recusar a subida.
- **Gerado (frontend-dev):** "Minhas ideias" usa `allowedTransitions` do servidor, e
  a regra de transição duplicada no frontend foi removida. Entraram uma nota para
  quando a simulação está desligada e mensagens em pt-BR para os códigos novos.
- **Re-revisão do reviewer:** confirmou todos os achados como resolvidos, sem
  nenhum crítico novo. Apontou mais dois pontos, também corrigidos: e-mail em
  Unicode decomposto (NFD) e padrão de `IDEA_SELF_REVIEW` no compose diferente do
  código. Os ajustes de documentação que sugeriu também foram aplicados.
- **Gerado (sessão principal):**
  - `IDEA_SELF_REVIEW=true` no `.env.example` para a demonstração; omitida, vale
    `false` no código e no compose;
  - justificativa do `.env.example` versionado no próprio arquivo, no README e no
    `SECURITY_SENSITIVE_DATA.md`;
  - README e matriz RBAC atualizados.
- **Resultado verificado:**
  - backend: 779 testes unitários (nenhum `it.failing`) e 110 E2E;
  - frontend: 610 testes com thresholds e build passando;
  - containers reconstruídos: login, envio e aprovação de ideia em 375px no :8080;
  - ledger × agregado sem divergências.
- **Revisão humana:** o desenvolvedor definiu a abordagem para o `.env.example`
  e validou as correções na aplicação.
- **Cobertura de testes:**
  - backend: 99,87% statements e 96,68% branches;
  - frontend: 98,55% statements e 96,42% branches; `components/ranking` com 99,3% e `hooks` com 100%.
