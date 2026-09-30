# Arquitetura

Visão geral de serviços, módulos, fluxos e modelo de dados. As decisões de
performance do filtro por período estão no [README](../README.md#performance-do-filtro-por-período).

## Serviços

```mermaid
flowchart LR
    user([Navegador])

    subgraph compose[Docker Compose]
        direction LR
        fe["frontend<br/>nginx :80 → host :8080<br/>build do Vite (React)"]
        be["backend<br/>NestJS :3000<br/>entrypoint: migrate deploy<br/>+ seed se SEED=true"]
        db[("db<br/>PostgreSQL 16<br/>volume pgdata")]
    end

    llm[["API da Anthropic<br/>(Claude, opcional)"]]

    user -- "HTTP :8080" --> fe
    fe -- "/api/* (proxy)" --> be
    be -- "SQL (Prisma + adapter pg)" --> db
    be -. "só com AI_API_KEY<br/>dados sem PII" .-> llm
```

- **Ordem de subida:** `db` saudável (`pg_isready`), depois `backend` saudável
  (`GET /health`, que testa o banco) e por fim o `frontend`.
- **Variáveis:** vêm do `.env` da raiz (modelo em `.env.example`). `POSTGRES_*` e
  `JWT_SECRET` são obrigatórias.
- **Sem `AI_API_KEY`:** o backend nunca chama a API externa.

## Backend: módulos

```mermaid
flowchart TB
    subgraph http[HTTP]
        auth[auth<br/>login mock, JWT, guards]
        ideas[ideas<br/>criar, mudar status, minhas ideias]
        events[events<br/>POST /api/events simulado]
        ranking[ranking<br/>ranking, períodos, insights]
        users[users<br/>histórico/extrato]
        admin[admin<br/>regras, ajustes, estornos, auditoria, usuários]
        health[health]
    end

    subgraph domain[Domínio e serviços compartilhados]
        scoring["scoring<br/>ScoringService (puro) + regras"]
        ai["ai<br/>AiProvider: Claude → fallback Heurístico"]
        audit[audit]
        recalc[recalculation<br/>+ cli scores:recalculate]
    end

    prisma[(prisma<br/>PrismaService + TransactionRunner)]

    ideas --> scoring
    events --> scoring
    admin --> scoring
    admin --> audit
    ideas -. "após o commit (fila)" .-> ai
    ranking --> ai
    ideas & events & ranking & users & admin & audit & recalc & health & auth --> prisma
```

Cada módulo segue **Controller → Service → Repository**. Só repositories e o
`TransactionRunner` importam o `PrismaService`. O `ScoringService` não depende de
Prisma nem de HTTP.

Infraestrutura comum (`src/common/`):
- `ValidationPipe` global;
- `AllExceptionsFilter`, que dá formato único aos erros;
- `ParseIdPipe`;
- paginação;
- cache com TTL;
- `Clock` injetável, para testes com data fixa;
- utilitários de busca sem acento.

## Fluxos principais

### Evento de pontuação (ledger + agregado na mesma transação)

```mermaid
sequenceDiagram
    autonumber
    participant C as Cliente
    participant S as IdeasService / EventsService
    participant D as ScoringService (puro)
    participant R as Repository
    participant DB as PostgreSQL

    C->>S: PATCH /api/ideas/:id/status {status}
    S->>D: planStatusChange(ideia, novo status, regras)
    D-->>S: transição válida + evento (points = peso vigente)
    S->>R: TransactionRunner.run(tx => …)
    R->>DB: BEGIN
    R->>DB: UPDATE ideas SET status, data da etapa
    R->>DB: INSERT score_events … ON CONFLICT (idea_id, event_type) DO NOTHING
    R->>DB: INSERT user_monthly_scores … ON CONFLICT DO UPDATE total = total + pontos
    R->>DB: COMMIT
    S-->>C: 200 {idea, scoreEvent}
```

- **Transição inválida:** 400, sem abrir transação.
- **Evento automático repetido:** não soma pontos, e o endpoint devolve o evento que já existia.
- **Estornos e ajustes:** seguem o mesmo caminho e gravam também em `audit_logs`, na mesma transação.

### Classificação assíncrona da ideia (IA)

```mermaid
sequenceDiagram
    autonumber
    participant C as Cliente
    participant I as IdeasService
    participant Q as IdeaClassificationService (fila em memória)
    participant P as FallbackAiProvider
    participant DB as PostgreSQL

    C->>I: POST /api/ideas {title, description}
    I->>DB: transação: ideia (ai_status=PENDING) + evento IDEA_SUBMITTED + agregado
    I->>Q: enqueue(ideaId) após o commit
    I-->>C: 201 {idea: PENDING, scoreEvent: +10}
    Q->>DB: lê só id, título, descrição
    Q->>P: classifyIdea(texto mascarado)
    alt Claude responde a tempo
        P-->>Q: {category, summary} provider=claude
    else erro, timeout, recusa ou sem chave
        P-->>Q: heurístico: {category, summary} provider=heuristic
    end
    Q->>DB: UPDATE ideas SET category, summary, ai_status=COMPLETED WHERE ai_status=PENDING
    Note over C: o frontend refaz GET /api/ideas/mine a cada 2,5 s<br/>enquanto houver ideia PENDING
```

### Filtro por período no frontend

```mermaid
flowchart LR
    url["URL<br/>?period=month&year=2026&month=8"] --> page[RankingPage]
    page -->|useRanking| q1["GET /api/ranking"]
    page -->|useRankingInsights| q2["GET /api/ranking/insights<br/>(uma query, dois componentes)"]
    page -->|useRankingPeriods| q3["GET /api/ranking/periods"]
    q1 --> podium[Podium] & table[RankingTable]
    q2 --> card[InsightsCard] & chart["InsightsChart<br/>(lazy)"]
    q3 --> filter[PeriodFilter]
    filter -->|onChange| url
```

Os componentes são puros (dados via props). O filtro é o estado da URL, então um
link compartilhado abre o mesmo período.

## Modelo de dados

```mermaid
erDiagram
    users ||--o{ ideas : "é autor de"
    users ||--o{ score_events : "recebe pontos"
    users ||--o{ score_events : "cria (admin)"
    users ||--o{ user_monthly_scores : "tem total mensal"
    users ||--o{ audit_logs : "executa (admin)"
    users ||--o{ scoring_rules : "atualizou por último"
    ideas ||--o{ score_events : "gera"
    score_events |o--o| score_events : "é estorno de"

    users {
        int id PK
        string email UK
        string name
        string department
        enum role "USER | ADMIN"
    }
    ideas {
        int id PK
        int author_id FK
        string title
        string description
        enum status "SUBMITTED | APPROVED_FOR_EVALUATION | IMPLEMENTED | REJECTED"
        timestamptz submitted_at
        timestamptz approved_at
        timestamptz implemented_at
        timestamptz rejected_at
        enum category "PROCESS | PRODUCT | COST | SUSTAINABILITY | OTHER (nullable)"
        string summary "≤ 280, uma linha"
        enum ai_status "PENDING | COMPLETED | FAILED"
        string ai_provider "claude | heuristic"
        timestamptz ai_processed_at
    }
    scoring_rules {
        int id PK
        enum event_type UK "IDEA_SUBMITTED | IDEA_APPROVED | IDEA_IMPLEMENTED"
        int points "≥ 0 (10 / 50 / 200)"
        int updated_by_id FK
    }
    score_events {
        int id PK "append-only (trigger)"
        int user_id FK
        int idea_id FK "nullable"
        enum event_type "automáticos + MANUAL_ADJUSTMENT | REVERSAL"
        int points "snapshot do peso; pode ser negativo"
        timestamptz occurred_at "define o mês do agregado (UTC)"
        string justification "obrigatória em eventos manuais (≥ 10)"
        int created_by_id FK "admin, em eventos manuais"
        int reversed_event_id FK,UK "só em REVERSAL"
    }
    user_monthly_scores {
        int id PK
        int user_id FK
        int year
        int month "1..12"
        int total_points "atualizado na mesma transação do evento"
    }
    audit_logs {
        int id PK "append-only (trigger)"
        int actor_id FK
        enum action "SCORE_ADJUSTMENT | SCORE_REVERSAL | SCORING_RULE_UPDATE | IDEA_STATUS_CHANGE"
        enum target_type "USER | IDEA | SCORE_EVENT | SCORING_RULE"
        int target_id
        string justification "≥ 10"
        json payload
        timestamptz created_at
    }
```

**Relação entre Usuários, Ações (Ideias) e Pontuações:**
- Uma **ideia** pertence a um **usuário** e gera até três **eventos automáticos**
  (envio, aprovação, implementação), cada um no máximo uma vez.
- **Eventos manuais** (ajuste, estorno) pertencem a um usuário, podem não ter
  ideia e registram o admin que os criou.
- **`user_monthly_scores`** é a soma de `score_events.points` por usuário e mês.
  É derivada do ledger, pode ser reconstruída a partir dele e é conferível pela
  query `backend/prisma/sql/check-ledger-vs-aggregate.sql`.

**Garantias no banco** (migrations em `backend/prisma/migrations/`):

| Garantia | Mecanismo |
|---|---|
| Ledger e auditoria imutáveis | Trigger `reject_mutation()`: `BEFORE UPDATE OR DELETE` |
| Idempotência dos eventos automáticos | `UNIQUE (idea_id, event_type) WHERE event_type IN (automáticos)` |
| Sem estorno duplo | `UNIQUE (reversed_event_id)` |
| Estorno coerente | Trigger `validate_score_event_reversal()`: mesmo usuário, `points = -original`, não estorna REVERSAL, data ≥ original |
| Justificativa em ações manuais | CHECK com pelo menos 10 caracteres após trim, em `score_events` e `audit_logs` |
| Datas da ideia coerentes com o status | CHECKs `ideas_status_dates_chk` e `ideas_dates_order_chk` |
| Estado da IA coerente | CHECK `ideas_ai_state_chk` |
| Integridade referencial | Todas as FKs com `ON DELETE RESTRICT` |

## Frontend: estrutura

```text
frontend/src/
├── pages/            RankingPage, MyIdeasPage, LoginPage, admin/* (containers: hooks + URL)
├── components/
│   ├── ranking/      PeriodFilter, Podium, Medal, RankingTable, InsightsCard, InsightsChart
│   ├── admin/        UserList, Statement*, AdjustPointsModal, RevertEventDialog, ScoringRulesEditor, AuditLog*
│   ├── ideas/        IdeaForm, IdeaList, IdeaStatusBadge, IdeaCategoryBadge, IdeaClassification
│   ├── ui/           Modal (Headless UI Dialog), Icon (ícones MUI), chart (shadcn), Pagination
│   └── feedback/     Toaster/ToastProvider, EmptyState, ErrorState, skeletons
├── hooks/            useRanking, useRankingInsights, useMyIdeas, useAdjustPoints, … (TanStack Query)
├── services/         api.ts (fetch tipado, ApiError, Bearer automático) + *Api.ts por recurso
├── auth/             sessionStore + AuthProvider + RequireAuth (rota protegida por papel)
└── lib/              formatação pt-BR, período, rótulos, mensagens de erro por código
```
