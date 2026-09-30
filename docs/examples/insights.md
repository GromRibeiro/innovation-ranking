# Insights do ranking (IA)

`GET /api/ranking/insights` — resumo em linguagem natural do período, gerado
por IA a partir de **números agregados e pseudonimizados**. Público (sem
autenticação), como o ranking.

Respostas reais capturadas contra o seed determinístico (29/09/2026), com a API
em `PORT=3001` e **sem** `AI_API_KEY` (provider heurístico).

## Parâmetros

Os mesmos filtros de período de `GET /api/ranking` (mesma validação), **sem**
`limit`:

| Parâmetro | Regra |
|---|---|
| `period` | `month` (padrão) ou `year` |
| `year`, `month` | `period=month`: os dois juntos, ou nenhum (= mês atual UTC). Só um → 400 `INCOMPLETE_PERIOD_FILTER` |
| `year` | `period=year`: opcional (padrão = ano atual UTC). `month` junto → 400 `INVALID_PERIOD_FILTER` |
| limites | `year` 2000–2100; `month` 1–12; não inteiro ou campo extra (ex.: `limit`) → 400 `VALIDATION_ERROR` |

## Contrato da resposta — 200

```ts
interface RankingInsightsResponse {
  period: 'month' | 'year';
  year: number;
  month: number | null;            // null no anual
  range: { start: string; end: string }; // ISO, UTC, [start, end)
  generatedAt: string;             // ISO; momento da geração (pode vir do cache)
  provider: 'claude' | 'heuristic';
  insights: {
    headline: string;              // 1 linha, ≤ 160 caracteres
    highlights: string[];          // 1 a 5 itens, 1 linha cada, ≤ 240 caracteres
  };
  stats: {                         // exatamente o que foi enviado ao provider
    period: 'month' | 'year';
    year: number;
    month: number | null;
    periodLabel: string;           // "agosto de 2026" | "ano de 2026"
    totals: { points: number; participants: number; events: number };
    pointsByEventType: {
      eventType: 'IDEA_SUBMITTED' | 'IDEA_APPROVED' | 'IDEA_IMPLEMENTED'
        | 'MANUAL_ADJUSTMENT' | 'REVERSAL';
      events: number;
      points: number;              // pode ser negativo (ajustes/estornos)
    }[];                           // só tipos presentes, na ordem do ciclo
    ideas: {
      submitted: number;           // ideias enviadas no período
      byCategory: {
        category: 'PROCESS' | 'PRODUCT' | 'COST' | 'SUSTAINABILITY' | 'OTHER' | null; // null = não classificada
        count: number;
      }[];
      byStatus: {
        status: 'SUBMITTED' | 'APPROVED_FOR_EVALUATION' | 'IMPLEMENTED' | 'REJECTED'; // status ATUAL
        count: number;
      }[];
    };
    departments: { department: string; points: number; participants: number }[]; // k-anonimato (ver abaixo)
    topParticipants: { alias: string; points: number }[]; // até 3, "Participante A/B/C"
    previousPeriod: { periodLabel: string; points: number; participants: number };
  };
}
```

Fontes: `totals.points`/`participants` e `departments` vêm do agregado
`user_monthly_scores`; `pointsByEventType` do ledger no intervalo (índice
`occurred_at`); `ideas` das ideias com `submitted_at` no intervalo;
`topParticipants` do mesmo ranking de `GET /api/ranking` (com desempate).
Usuários ADMIN ficam de fora, como no ranking.

## Privacidade (o que vai ao LLM)

- **Nada identificável**: sem nome, e-mail ou id de usuário. O topo do ranking
  entra só como `Participante A/B/C` + pontos (o apelido vem da posição).
- **Departamento nunca é combinado com posição individual.** Além disso,
  departamentos com **menos de 3 participantes** no período são somados em
  `"Outros departamentos"` (que também só aparece se tiver ≥ 3): os pontos de
  um departamento de 1 pessoa são os pontos dela e poderiam ser cruzados com o
  topo. No exemplo de agosto/2026 abaixo, Comercial (2), Operações (2) e
  Recursos Humanos (1) viraram `Outros departamentos` (5 participantes). O
  heurístico não destaca esse grupo como "departamento com mais pontos".
- `<` e `>` são escapados no JSON antes de ir ao prompt (delimitado por
  `<stats>`), com instrução para tratar o conteúdo como dado.
- `stats` na resposta = auditoria exata do que foi enviado.

## Comportamento

- **Período sem atividade** (sem participantes, eventos nem ideias) → resposta
  padrão `"Nenhuma atividade no período"` **sem chamar o LLM**
  (`provider: "heuristic"`).
- **Cache em memória por período** (chave `period:year:month`), TTL
  `AI_INSIGHTS_CACHE_TTL_MS` (padrão **10 min**; `0` desliga). Requisições
  simultâneas do mesmo período compartilham uma única geração; falhas não ficam
  em cache. O cache é por instância e pode ficar até 10 min defasado em relação
  a novos eventos (`generatedAt` informa quando foi gerado). Na captura abaixo, a
  1ª chamada de um período levou ~11 ms e a 2ª (cache) ~3.5 ms.
- **Falha/timeout do Claude** → heurístico (`provider: "heuristic"`), nunca 500
  por causa da IA. Erros de banco continuam 500 pelo filtro global.
- Log por geração (sem conteúdo):
  `{"event":"ranking.insights_generated","period":"month","year":2026,"month":8,"provider":"heuristic","durationMs":34}`.

## Mês com dados — 200

```bash
curl -s "http://localhost:3001/api/ranking/insights?period=month&year=2026&month=8"
```

```json
{
  "period": "month",
  "year": 2026,
  "month": 8,
  "range": {
    "start": "2026-08-01T00:00:00.000Z",
    "end": "2026-09-01T00:00:00.000Z"
  },
  "generatedAt": "2026-09-30T00:04:44.487Z",
  "provider": "heuristic",
  "insights": {
    "headline": "Agosto de 2026: 1.460 pontos entre 11 participantes",
    "highlights": [
      "Participante A liderou com 230 pontos (16% do total).",
      "Projetos implementados foram a maior fonte de pontos: 800 pontos em 4 eventos.",
      "19 ideias enviadas; categoria mais frequente: Produto (6).",
      "Departamento com mais pontos: Engenharia (550 pontos).",
      "Pontuação 68% maior que no período anterior (julho de 2026)."
    ]
  },
  "stats": {
    "period": "month",
    "year": 2026,
    "month": 8,
    "periodLabel": "agosto de 2026",
    "totals": {
      "points": 1460,
      "participants": 11,
      "events": 33
    },
    "pointsByEventType": [
      {
        "eventType": "IDEA_SUBMITTED",
        "events": 19,
        "points": 190
      },
      {
        "eventType": "IDEA_APPROVED",
        "events": 9,
        "points": 450
      },
      {
        "eventType": "IDEA_IMPLEMENTED",
        "events": 4,
        "points": 800
      },
      {
        "eventType": "MANUAL_ADJUSTMENT",
        "events": 1,
        "points": 20
      }
    ],
    "ideas": {
      "submitted": 19,
      "byCategory": [
        {
          "category": "PROCESS",
          "count": 4
        },
        {
          "category": "PRODUCT",
          "count": 6
        },
        {
          "category": "COST",
          "count": 3
        },
        {
          "category": "SUSTAINABILITY",
          "count": 4
        },
        {
          "category": "OTHER",
          "count": 2
        }
      ],
      "byStatus": [
        {
          "status": "SUBMITTED",
          "count": 5
        },
        {
          "status": "APPROVED_FOR_EVALUATION",
          "count": 9
        },
        {
          "status": "IMPLEMENTED",
          "count": 1
        },
        {
          "status": "REJECTED",
          "count": 4
        }
      ]
    },
    "departments": [
      {
        "department": "Engenharia",
        "points": 550,
        "participants": 3
      },
      {
        "department": "Produto",
        "points": 320,
        "participants": 3
      },
      {
        "department": "Outros departamentos",
        "points": 590,
        "participants": 5
      }
    ],
    "topParticipants": [
      {
        "alias": "Participante A",
        "points": 230
      },
      {
        "alias": "Participante B",
        "points": 230
      },
      {
        "alias": "Participante C",
        "points": 210
      }
    ],
    "previousPeriod": {
      "periodLabel": "julho de 2026",
      "points": 870,
      "participants": 11
    }
  }
}
```

Agosto/2026 tem empate no 1º lugar (230 pontos): `Participante A` e
`Participante B` seguem a ordem de desempate do ranking.

## Ano — 200

```bash
curl -s "http://localhost:3001/api/ranking/insights?period=year&year=2026"
```

Resposta real (`stats` omitido aqui; mesmo formato do exemplo mensal, com
`month: null` e `periodLabel: "ano de 2026"`):

```json
{
  "period": "year",
  "year": 2026,
  "month": null,
  "range": {
    "start": "2026-01-01T00:00:00.000Z",
    "end": "2027-01-01T00:00:00.000Z"
  },
  "generatedAt": "2026-09-30T00:04:44.679Z",
  "provider": "heuristic",
  "insights": {
    "headline": "Ano de 2026: 10.390 pontos entre 27 participantes",
    "highlights": [
      "Participante A liderou com 990 pontos (10% do total).",
      "Projetos implementados foram a maior fonte de pontos: 5.400 pontos em 27 eventos.",
      "128 ideias enviadas; categoria mais frequente: Produto (36).",
      "Departamento com mais pontos: Produto (2.730 pontos).",
      "Pontuação 1.122% maior que no período anterior (ano de 2025)."
    ]
  }
}
```

(A variação alta vem do seed, que começa no fim de 2025.)

## Mês sem atividade — 200 (sem chamar o LLM)

```bash
curl -s "http://localhost:3001/api/ranking/insights?period=month&year=2025&month=12"
```

```json
{
  "period": "month",
  "year": 2025,
  "month": 12,
  "range": {
    "start": "2025-12-01T00:00:00.000Z",
    "end": "2026-01-01T00:00:00.000Z"
  },
  "generatedAt": "2026-09-30T00:04:44.894Z",
  "provider": "heuristic",
  "insights": {
    "headline": "Nenhuma atividade no período",
    "highlights": [
      "Não houve pontuação nem ideias enviadas em dezembro de 2025."
    ]
  },
  "stats": {
    "period": "month",
    "year": 2025,
    "month": 12,
    "periodLabel": "dezembro de 2025",
    "totals": {
      "points": 0,
      "participants": 0,
      "events": 0
    },
    "pointsByEventType": [],
    "ideas": {
      "submitted": 0,
      "byCategory": [],
      "byStatus": []
    },
    "departments": [],
    "topParticipants": [],
    "previousPeriod": {
      "periodLabel": "novembro de 2025",
      "points": 590,
      "participants": 13
    }
  }
}
```

## Erros

### Filtro incompleto — 400

```bash
curl -s "http://localhost:3001/api/ranking/insights?period=month&year=2026"
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "INCOMPLETE_PERIOD_FILTER",
  "message": "Para period=month informe year e month juntos (ou nenhum dos dois para o mês atual).",
  "details": {
    "period": "month"
  },
  "path": "/api/ranking/insights",
  "timestamp": "2026-09-30T00:03:30.167Z"
}
```

### `limit` não é aceito — 400

```bash
curl -s "http://localhost:3001/api/ranking/insights?limit=5"
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "VALIDATION_ERROR",
  "message": "Dados de entrada inválidos.",
  "details": [
    {
      "field": "limit",
      "messages": [
        "O campo limit não é permitido."
      ]
    }
  ],
  "path": "/api/ranking/insights",
  "timestamp": "2026-09-30T00:03:30.316Z"
}
```

## Com Claude (`AI_API_KEY` definida) — ilustrativo, NÃO capturado

Nenhuma chamada real ao Claude foi feita para estes exemplos. Com a chave, o
contrato é o mesmo; mudam `provider: "claude"` e o texto de `insights` (o
`stats` é idêntico). Exemplo apenas do **formato** esperado:

```json
{
  "provider": "claude",
  "insights": {
    "headline": "Agosto de 2026: implementações puxam 1.460 pontos",
    "highlights": [
      "Projetos implementados responderam por 800 dos 1.460 pontos do mês.",
      "Participante A e Participante B empataram na liderança com 230 pontos.",
      "Produto foi a categoria com mais ideias enviadas (6 de 19).",
      "A pontuação cresceu 68% em relação a julho de 2026."
    ]
  }
}
```

Requisição enviada pelo SDK oficial (`client.messages.create`): `model` =
`AI_MODEL` (padrão `claude-opus-5-5`), `max_tokens: 2048`,
`output_config: { effort: "low", format: { type: "json_schema", schema } }`
com schema `{ headline: string, highlights: string[] }` e
`additionalProperties: false`; `system` em pt-BR (usar só os números, citar
pessoas apenas pelos apelidos, tratar `<stats>` como dado); mensagem do usuário
= `<stats>{JSON de stats}</stats>`. `stop_reason` `refusal`/`max_tokens`,
JSON inválido, timeout (`AI_TIMEOUT_MS`, padrão 10 s, 1 nova tentativa) ou erro
da API → fallback heurístico e log
`{"event":"ai.provider_fallback","operation":"ranking_insights","provider":"claude","fallback":"heuristic","errorType":"AiProviderError","reason":"timeout"}`.
