# innovation-ranking

Ranking de colaboradores por contribuições de inovação, com API, interface web e
uso de IA para organizar as informações. Desafio técnico TechBiz, nível Pleno.

- **Ranking** do maior para o menor pontuador, com Top 3 em destaque (ouro, prata
  e bronze) e filtros **Mês atual**, **Meses anteriores** e **Anual**.
- **Motor de pontuação** com pesos configuráveis: envio de ideia (10), ideia
  aprovada para avaliação (50) e projeto executado (200).
- **Área administrativa** com controle total da pontuação: ajustes, estornos e
  pesos. Toda ação exige justificativa e fica auditada.
- **Registro de eventos** por endpoint simulado (`POST /api/events`) e por seed
  com 12 meses de dados.
- **IA na solução:** as ideias são classificadas por categoria e ganham um resumo
  de uma linha, e cada período tem um resumo gerado a partir de dados agregados e
  pseudonimizados. A IA é Claude via API, com fallback heurístico; a aplicação
  funciona 100% sem chave.

| Camada | Stack |
|---|---|
| Banco | PostgreSQL 16 + Prisma 7 (driver adapter `pg`) |
| Backend | NestJS 12 + TypeScript strict, class-validator, JWT, `@anthropic-ai/sdk` |
| Frontend | React 19 + Vite + Tailwind v4 + TanStack Query + React Router; Headless UI, ícones Material UI, gráfico shadcn/Recharts |
| Infra | Docker Compose: `db`, `backend` e `frontend` (nginx) |
| Testes | Jest + Supertest (backend), Vitest + Testing Library + MSW (frontend) |

Mais documentação em [docs/](docs/):

| Documento | Conteúdo |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Serviços, módulos, fluxos e modelo ER (Mermaid) |
| [SECURITY_SENSITIVE_DATA.md](docs/SECURITY_SENSITIVE_DATA.md) | Dados sensíveis, LGPD, segredos, RBAC e criptografia |
| [AI_USAGE.md](docs/AI_USAGE.md) | Como a IA foi usada no desenvolvimento, fase a fase |
| [examples/](docs/examples/) | Requests e responses reais de cada endpoint |

---

## Como rodar

### Com Docker (recomendado)

Requisitos: Docker com Compose v2.

```bash
cp .env.example .env        # na 1ª subida SEED=true popula o banco com dados de exemplo
docker compose up --build
```

- **App:** http://localhost:8080. O nginx serve o frontend e encaminha `/api` para o backend.
- **API direta:** http://localhost:3000, com health check em http://localhost:3000/health.
- **Banco:** `localhost:5432`.

Com `SEED=true`, o seed **apaga e recria** os dados a cada subida do backend.
Depois da primeira, troque para `SEED=false` no `.env`. As portas do host podem
ser mudadas com `FRONTEND_PORT`, `BACKEND_PORT` e `DB_PORT`.

Para usar a IA da Claude, preencha `AI_API_KEY` no `.env`. Sem a chave, a
classificação e os resumos usam o provider heurístico.

### Local (desenvolvimento)

Requisitos: Node.js 24+ e Docker (só para o Postgres).

```bash
docker compose up -d db

# backend (porta 3000)
cd backend
cp .env.example .env         # ajuste DATABASE_URL com as credenciais do .env da raiz
npm install
npm run prisma:generate      # gera o client em src/generated/prisma
npm run prisma:deploy        # aplica as migrations
npm run db:seed              # dados de exemplo determinísticos
npm run start:dev

# frontend (porta 5173, com proxy de /api para localhost:3000)
cd ../frontend
npm install
npm run dev
```

Se o container `backend` também estiver no ar, a porta 3000 fica ocupada. Nesse
caso, suba o backend local em outra porta (`PORT=3001 npm run start:dev`) e
aponte o Vite para ela (`API_PROXY_TARGET=http://localhost:3001 npm run dev`).

### Testes e cobertura

```bash
# backend
cd backend
npm test              # unitários (Jest)
npm run test:cov      # unitários + relatório de cobertura em backend/coverage/lcov-report/index.html
npm run test:e2e      # E2E (Supertest); cria e usa o banco isolado innovation_ranking_test
npm run lint

# frontend
cd frontend
npm test              # Vitest + Testing Library + MSW
npm run test:cov      # relatório em frontend/coverage/index.html
npm run lint && npm run build
```

Números da última execução:

| | Testes | Cobertura (statements / branches) |
|---|---|---|
| Backend: unitários | 779 | 99,87% / 96,68% |
| Backend: E2E | 110 | — |
| Frontend | 610 | 98,55% / 96,42% |

`npm run test:cov` falha abaixo dos mínimos:
- **backend:** 70% global e 80% nos services e no módulo `scoring`;
- **frontend:** 70% global e 80% em `components/ranking` e `hooks`.

Os dois lados também exigem pelo menos uma asserção por teste.

Nenhum teste acessa a API de IA real: os providers são mockados. Os testes
unitários também não acessam banco nem rede. Os E2E sobem a aplicação real contra
um banco isolado.

### Comandos úteis

| Comando (em `backend/`) | O que faz |
|---|---|
| `npm run scores:recalculate -- --dry-run` | Compara o agregado mensal com o ledger e reporta divergências |
| `npm run scores:recalculate` | Reconstrói `user_monthly_scores` a partir do ledger, numa transação |
| `docker exec -i innovation-db psql -U innovation -d innovation_ranking < prisma/sql/check-ledger-vs-aggregate.sql` | Conferência ledger × agregado; o esperado é 0 linhas |

---

## Credenciais mock

O login é **de demonstração, sem senha**: a tela `/login` lista os usuários do
seed e emite um JWT com o papel do usuário escolhido.

| Usuário | Papel | Para testar |
|---|---|---|
| **Administrador do Programa** (id 31) | ADMIN | Área `/admin`: usuários e extrato, ajuste de pontos, estorno, pesos, auditoria |
| Bruno Ribeiro (id 6) | USER | 1º lugar de agosto/2026, empatado em pontos e vencedor no desempate |
| Rafael Castro (id 5) | USER | 2º lugar de agosto/2026 (empate com o id 6) |
| Helena Azevedo (id 1) | USER | "Minhas ideias": enviar ideia e simular aprovação e implementação |
| Marcelo Ribeiro (id 29) | USER | Colaborador recém-chegado, sem pontos |

Pela API: `POST /api/auth/login` com `{"userId": 31}` devolve `accessToken`. Veja
[docs/examples/auth.md](docs/examples/auth.md).

Cenários prontos no seed, gerado de forma determinística (semente 42, data de
referência 28/09/2026):
- empate no 1º lugar em **agosto/2026**;
- **dezembro/2025 sem nenhum evento** (período vazio);
- estornos e ajustes manuais já registrados.

---

## Decisões arquiteturais

### Separação de responsabilidades

- **Backend:** cada módulo NestJS segue **Controller → Service (caso de uso) →
  Repository**. Só os repositories falam com o Prisma.
- **`ScoringService`:** é **domínio puro**, sem Prisma e sem HTTP. Calcula
  pontos, valida as transições de status da ideia, trata a idempotência e os
  estornos, e é testado sem mocks de banco.
- **Transações:** um `TransactionRunner` deixa o service decidir onde a transação
  começa e termina, enquanto os repositories executam dentro dela.
- **Frontend:** componentes de apresentação puros, que recebem dados só por props
  (`PeriodFilter`, `Podium`, `RankingTable`, `InsightsCard`, `InsightsChart`). A
  busca de dados fica em hooks do TanStack Query, e o filtro de período fica na
  URL (`?period=month&year=2026&month=8`).

Os diagramas estão em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### Performance do filtro por período

O requisito central é mostrar o ranking de um mês ou de um ano sem que o custo
cresça com o histórico de eventos. A solução tem quatro partes.

#### 1. Ledger imutável como fonte da verdade

`score_events` é um livro-razão **append-only**: cada ação que gera ou retira
pontos vira uma linha nova.
- **Imutabilidade garantida pelo banco:** triggers rejeitam `UPDATE` e `DELETE` na
  tabela. Ajuste é um evento `MANUAL_ADJUSTMENT`; estorno é um evento `REVERSAL`
  com os pontos negativos do original.
- **Snapshot do peso:** `points` guarda o peso **vigente no momento do evento**.
  Mudar uma regra de pontuação não altera o passado.
- **Idempotência:** o índice único parcial `(idea_id, event_type)` nos eventos
  automáticos impede pontuar duas vezes a mesma etapa. `UNIQUE(reversed_event_id)`
  impede estorno duplo, inclusive entre transações concorrentes.

Isso dá auditabilidade completa, mas somar o ledger a cada consulta ficaria mais
caro conforme o histórico cresce.

#### 2. Agregado mensal atualizado na mesma transação

`user_monthly_scores (user_id, year, month, total_points)` guarda o total de cada
usuário por mês. Todo evento é gravado **na mesma transação** que atualiza o
agregado:

```sql
INSERT INTO score_events (...) VALUES (...);
INSERT INTO user_monthly_scores (user_id, year, month, total_points)
VALUES ($user, $year, $month, $points)
ON CONFLICT (user_id, year, month)
DO UPDATE SET total_points = user_monthly_scores.total_points + EXCLUDED.total_points;
```

- **Soma atômica:** o incremento é feito pelo Postgres, sem ler o valor e
  reescrevê-lo na aplicação. Duas requisições simultâneas não perdem pontos.
- **Consistência imediata:** evento e agregado são confirmados juntos, então o
  ranking nunca mostra um evento sem o total correspondente.
- **Mês em UTC:** o mês é derivado de `occurred_at` em UTC, tanto no backend quanto no seed.
- **Ranking anual:** é a soma de no máximo 12 linhas por usuário.
- **Verificável e reconstruível:** a query de conferência compara as duas tabelas,
  e `scores:recalculate` reconstrói o agregado a partir do ledger se um dia for
  preciso.

#### 3. Índices, cada um com uma query concreta

| Índice | Query atendida |
|---|---|
| `user_monthly_scores (year, month, total_points DESC)` | Ranking mensal: `WHERE year=? AND month=? ORDER BY total_points DESC LIMIT n`, lido direto do índice, sem ordenação. O prefixo `year` também serve o anual |
| `user_monthly_scores UNIQUE (user_id, year, month)` | Alvo do `ON CONFLICT` do upsert e do histórico mensal do usuário |
| `score_events (user_id, occurred_at)` | Extrato do usuário e desempate do ranking |
| `score_events (occurred_at)` | Varredura por período (insights, conferência do agregado) |
| `score_events UNIQUE PARCIAL (idea_id, event_type) WHERE event_type IN (automáticos)` | Idempotência |
| `score_events UNIQUE (reversed_event_id)` | Impede estorno duplo |

**Desempate:** pontos, depois quem atingiu o total primeiro, depois o nome.
"Atingiu primeiro" é o momento em que o saldo acumulado do usuário no período
chegou ao total final. O ledger só é consultado **para os usuários empatados**,
usando o índice `(user_id, occurred_at)`.

#### 4. EXPLAIN

Com o seed (132 linhas no agregado), o Postgres prefere varredura sequencial e
tudo roda em menos de 1 ms. Para medir o que importa, simulamos volume em tabelas
temporárias com os mesmos índices: **10 mil usuários × 36 meses = 360 mil linhas
no agregado**, contra um **ledger de 5,4 milhões de eventos**. PostgreSQL 16, com
os dados em cache.

**Ranking mensal pelo agregado** (a solução adotada):
```
Limit (actual time=0.024..0.086 rows=50)
  ->  Index Scan using ums_year_month_total_points_idx on ums (rows=50)
        Index Cond: ((year = 2026) AND (month = 8))
Execution Time: 0.107 ms
```
O índice entrega as linhas já ordenadas e o `LIMIT` para na 50ª, sem ordenação.

**Ranking anual pelo agregado:**
```
Limit -> Sort (top-N heapsort) -> HashAggregate (rows=10000)
  ->  Bitmap Heap Scan on ums (rows=120000)
        ->  Bitmap Index Scan on ums_year_month_total_points_idx  Index Cond: (year = 2026)
Execution Time: 26.601 ms
```

**Os mesmos rankings somando o ledger** (alternativa descartada):
```
Mensal: Bitmap Index Scan on ev_occurred_at_idx (rows=150000)   -> Execution Time: 109.036 ms
Anual:  Bitmap Index Scan on ev_occurred_at_idx (rows=1800000)  -> Execution Time: 400.730 ms
```

| Consulta | Agregado mensal | Somando o ledger | Diferença |
|---|---|---|---|
| Mês | **0,1 ms** (50 linhas lidas) | 109 ms (150 mil linhas) | ~1000× |
| Ano | **27 ms** (120 mil linhas) | 401 ms (1,8 milhão de linhas) | ~15× |

O custo do agregado depende do número de **usuários × meses**, não do número de
eventos. O custo do ledger cresce com cada ação registrada.

Por fim, os insights do período (que podem chamar o LLM) ficam em **cache em
memória por período, com validade de 10 min**.

#### Alternativas descartadas

| Alternativa | Por que não |
|---|---|
| **Somar `score_events` a cada consulta** | Correto, mas o custo cresce com o histórico: 109 ms e 401 ms no teste acima, contra 0,1 ms e 27 ms |
| **Coluna `total_points` em `users`** | Não responde a "mês atual", "meses anteriores" nem "anual"; exigiria um contador por período de qualquer forma |
| **Materialized view com `REFRESH` agendado** | O ranking ficaria defasado entre refreshes, e `REFRESH` recalcula tudo. O agregado transacional é sempre consistente e só toca uma linha por evento |
| **Agregado atualizado por trigger no banco** | Funcionaria, mas esconde regra de negócio no banco, dificulta testes unitários e duplica a lógica de mês UTC. A escrita explícita no repository, na mesma transação, é visível e testada |
| **Agregado diário ou anual em vez de mensal** | Diário multiplica por ~30 as linhas lidas no anual, sem ganho, porque o filtro não desce a dias. Um anual separado seria uma segunda tabela a manter consistente, enquanto somar 12 meses já é barato |
| **Cache (Redis) na frente do ranking** | Traz invalidação e mais um serviço, para um problema que o índice já resolve em 0,1 ms. Fica como próximo passo só se o anual com muitos usuários virar gargalo |
| **Particionar `score_events` por data** | Desnecessário nesta escala; o ranking não lê o ledger. Faz sentido quando o ledger crescer a centenas de milhões de linhas |

### Outras decisões

- **Idempotência por HTTP:** repetir `POST /api/events` devolve **200 com o evento
  existente**, não 409. Retry do cliente é seguro e não soma pontos. Testado com 6
  requisições paralelas: uma criou o evento, as outras receberam 200, e o
  agregado subiu 10 pontos uma única vez.
- **Ações de admin:**
  - a justificativa é validada no DTO e também por um CHECK no banco;
  - a auditoria é gravada na mesma transação da ação;
  - quem executa a ação vem do token, nunca do body.
- **Erros:**
  - formato único `{statusCode, error, code, message, details?, path, timestamp}`;
  - erros do Prisma e do Postgres viram 409 ou 422;
  - SQL e stack nunca chegam ao cliente;
  - o frontend traduz o `code` para mensagens em pt-BR.
- **IA:**
  - `AiProvider` injetável;
  - `ClaudeProvider` com saída estruturada (JSON schema), timeout de 10 s e erros tipados do SDK;
  - fallback automático para o `HeuristicProvider`;
  - a classificação é **assíncrona**, depois do commit, e uma falha de IA nunca quebra a criação da ideia.

  Detalhes de privacidade em
  [docs/SECURITY_SENSITIVE_DATA.md](docs/SECURITY_SENSITIVE_DATA.md).
- **Logs:** JSON estruturado com o `ConsoleLogger` do Nest, só com ids, nunca
  nome, e-mail ou conteúdo das ideias.
- **Frontend:** mobile first, validado em 375px. Usa só tokens semânticos de cor
  (ouro, prata e bronze apenas nas medalhas) e trata loading, vazio e erro em
  toda tela.

---

## Parte 1 — respostas

> **Pendente:** os enunciados das questões não estão no repositório. As
> justificativas abaixo precisam ser escritas a partir deles.

| Questão | Resposta | Justificativa |
|---|---|---|
| 1 | **C** | _a completar_ |
| 2 | **B** | _a completar_ |
| 3 | **A** | _a completar_ |

---

## Limitações

- **Auth é mock:**
  - login sem senha;
  - o token fica em `sessionStorage`, legível por qualquer script na página;
  - o papel fica gravado no token e só é revisto quando ele expira (1 h).
- **Fila de classificação em memória:** não é durável nem compartilhada entre
  instâncias. O reprocessamento de ideias pendentes no boot cobre reinícios, mas
  não escala horizontalmente. O cache dos insights também é local.
- **Nomes próprios no texto livre** das ideias não são detectados antes do envio ao
  LLM; só e-mail, CPF, CNPJ e telefone são mascarados.
- **Estorno entra no mês em que foi feito,** não no mês do evento original. Um mês
  pode ficar negativo; no anual do mesmo ano os dois se anulam.
- **Imagem do backend com 996 MB:** o runtime leva devDependencies (CLI do Prisma
  para as migrations e ts-node para o seed).
- **JavaScript inicial do frontend com 185 kB gzip,** após Headless UI, ícones MUI
  e Recharts. O gráfico já carrega sob demanda.
- **Ranking limitado a 50 posições,** sem paginação.
- **Simulação do fluxo de avaliação ligada na demonstração:** com
  `IDEA_SELF_REVIEW=true` (valor do `.env.example`), o autor aprova e implementa
  as próprias ideias em "Minhas ideias", o que permite somar 260 pontos. Omitida
  (no código e no compose), vale `false`: só ADMIN avança ideias, com
  justificativa e auditoria.
  Em produção, esse papel seria de um avaliador dedicado.
- **`.env.example` com valores de demonstração no repositório:** o repositório é
  privado e compartilhado apenas com o avaliador. Os valores existem para que
  `docker compose up` funcione sem configuração, não dão acesso a nada além do
  Postgres local, e o backend emite um aviso no boot ao detectar os placeholders.
  Fora da avaliação, troque `POSTGRES_PASSWORD` e `JWT_SECRET`.
- **Os mínimos de cobertura** são verificados em `npm run test:cov`, mas não há CI
  que os rode a cada PR.

### Revisão independente

O `test-engineer` ampliou os testes (casos de borda, E2E, mínimos de cobertura)
e o `reviewer` auditou o projeto inteiro contra o `CLAUDE.md` e os requisitos.
Os achados críticos e importantes foram corrigidos e cobertos por testes:

| Achado | Correção |
|---|---|
| Admin mudava o status de ideia alheia sem justificativa nem auditoria | `PATCH /api/ideas/:id/status` por ADMIN exige justificativa (≥ 10) e grava `IDEA_STATUS_CHANGE` em `audit_logs` na mesma transação |
| E-mail com acento na parte local era mascarado só em parte antes do LLM | Padrão Unicode no mascaramento; CPF com espaços também passou a ser mascarado |
| Autor podia se dar 260 pontos pela simulação | Simulação controlada por `IDEA_SELF_REVIEW` (padrão `false`); o servidor devolve as transições permitidas por ideia; admin não cria ideias (422) |
| `POST /api/events` aceitava `occurredAt` anterior à etapa da ideia | 422 `EVENT_BEFORE_STAGE` |
| Placeholder de `JWT_SECRET` não era reconhecido | Detectado e sinalizado com aviso no boot (sem recusar a subida, ver acima) |

## Próximos passos

1. **Autenticação real:** SSO/OIDC com cookie HttpOnly, refresh token e papel
   consultado no servidor.
2. **Fila durável** para a IA (tabela outbox ou BullMQ + Redis), com retry e
   backoff, e cache de insights compartilhado.
3. **Imagem enxuta:** compilar o seed para JS e instalar só as dependências de
   produção (`npm ci --omit=dev`).
4. **Rotas sob demanda no frontend:** carregar admin e "Minhas ideias" com
   `React.lazy` para reduzir o JS inicial.
5. **Ranking e admin:** paginação e busca no ranking; categoria no extrato do
   admin; tela de avaliação de ideias para o admin (hoje o avanço feito pelo admin
   é só pela API).
6. **Observabilidade:** métricas (latência do ranking, taxa de fallback da IA),
   tracing e alertas; CI com lint, testes, cobertura e build a cada PR.
7. **LGPD:** fluxo de anonimização do titular preservando o ledger (ver
   [SECURITY_SENSITIVE_DATA.md](docs/SECURITY_SENSITIVE_DATA.md)).
