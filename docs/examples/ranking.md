# Ranking

Resumo do período gerado por IA (agregado e pseudonimizado):
`GET /api/ranking/insights` — ver `insights.md`.

`GET /api/ranking?period=month|year&year=&month=&limit=` — **público** (sem
autenticação): expõe só id, nome, departamento e pontos; nunca e-mail.

## Filtros
| Parâmetro | Regra |
|---|---|
| `period` | `month` (padrão) ou `year` |
| `year`, `month` | `period=month`: os dois juntos, ou nenhum (= mês atual em UTC). Só um deles → 400 `INCOMPLETE_PERIOD_FILTER` |
| `year` | `period=year`: opcional (padrão = ano atual UTC). `month` junto → 400 `INVALID_PERIOD_FILTER` |
| `limit` | 1 a 100, padrão 50 |
| limites | `year` entre 2000 e 2100; `month` 1–12; valores não inteiros → 400 `VALIDATION_ERROR` |

Períodos são intervalos **UTC** semiabertos `[start, end)` (`range` na resposta),
os mesmos usados para montar o agregado mensal.

## Fonte dos dados e performance
- A classificação é lida **somente de `user_monthly_scores`** (junto com
  `users`): no mensal, 1 linha por usuário via índice
  `(year, month, total_points DESC)`; no anual, `SUM` de no máximo 12 linhas por
  usuário (prefixo `year` do mesmo índice). O custo não depende do volume do
  ledger.
- A query devolve o top `limit` **mais todos os empatados com o último colocado**
  (CTE `cutoff` com `OFFSET limit-1`), para que o desempate decida quem entra no
  corte. `totalParticipants` = usuários com linha no agregado do período.
- O ledger (`score_events`) só é consultado **quando há empate de pontos**, e
  apenas para os usuários empatados e o intervalo do período
  (`WHERE user_id = ANY($ids) AND occurred_at >= $start AND occurred_at < $end`),
  atendido pelo índice `(user_id, occurred_at)`. Sem empates, zero leituras no
  ledger.

## Ordenação e desempate
1. **Pontos** do período, decrescente.
2. **Quem alcançou o total primeiro:** para cada empatado, percorre os eventos do
   período em ordem `(occurred_at, id)` e toma o `occurred_at` do **primeiro
   evento em que o acumulado ficou ≥ ao total final do período**. Vence o
   instante mais antigo. Com eventos só positivos, é o evento que completou o
   total; com estornos/ajustes negativos, conta quando o usuário chegou ao valor
   pela primeira vez (ex.: +50, +10, −10 → total 50, alcançado no 1º evento).
3. **Nome** em ordem alfabética (collation pt-BR, sem diferenciar acentos e
   maiúsculas).
4. `userId` crescente (garante ordem total e estável).

`rank` é **sequencial (1..N)** depois do desempate: não há posições repetidas,
pois os critérios acima sempre separam os empatados. Exemplo real: em ago/2026,
Bruno (id 6) e Rafael (id 5) têm 230 pontos; Bruno chegou a 230 em 22/08 e
Rafael em 30/08, então Bruno fica em 1º.

## Quem aparece
- Usuários **ADMIN** nunca aparecem.
- Usuários **sem linha no agregado do período** não aparecem (ex.: recém-contratados,
  mês sem eventos → lista vazia).
- Totais **zero ou negativos aparecem** (no fim da lista), sem serem escondidos. Um
  total negativo acontece quando um estorno/ajuste negativo é lançado num mês em
  que o usuário pontuou pouco: o estorno entra no **mês em que é feito**, não no
  mês do evento original (ver `admin.md`). No anual, os dois se compensam se
  forem do mesmo ano.

`GET /api/ranking/periods` (público) lista os anos e meses que têm dados no
agregado (para o filtro "Meses anteriores"), mais o mês atual em `current`
(que pode não ter dados ainda).

## Mês atual (padrão, sem filtros) — 200

```bash
curl -s 'http://localhost:3000/api/ranking?limit=5'
```

```json
{
  "period": "month",
  "year": 2026,
  "month": 9,
  "range": {
    "start": "2026-09-01T00:00:00.000Z",
    "end": "2026-10-01T00:00:00.000Z"
  },
  "generatedAt": "2026-09-29T21:18:53.029Z",
  "limit": 5,
  "totalParticipants": 12,
  "items": [
    {
      "rank": 1,
      "userId": 12,
      "name": "Beatriz Melo",
      "department": "Produto",
      "points": 260
    },
    {
      "rank": 2,
      "userId": 2,
      "name": "Fernando Dias",
      "department": "Produto",
      "points": 250
    },
    {
      "rank": 3,
      "userId": 11,
      "name": "Juliana Nascimento",
      "department": "Engenharia",
      "points": 200
    },
    {
      "rank": 4,
      "userId": 6,
      "name": "Bruno Ribeiro",
      "department": "Engenharia",
      "points": 130
    },
    {
      "rank": 5,
      "userId": 5,
      "name": "Rafael Castro",
      "department": "Recursos Humanos",
      "points": 70
    }
  ]
}
```

## Mês anterior com empate no 1º lugar — 200

```bash
curl -s 'http://localhost:3000/api/ranking?period=month&year=2026&month=8&limit=5'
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
  "generatedAt": "2026-09-29T21:18:53.038Z",
  "limit": 5,
  "totalParticipants": 11,
  "items": [
    {
      "rank": 1,
      "userId": 6,
      "name": "Bruno Ribeiro",
      "department": "Engenharia",
      "points": 230
    },
    {
      "rank": 2,
      "userId": 5,
      "name": "Rafael Castro",
      "department": "Recursos Humanos",
      "points": 230
    },
    {
      "rank": 3,
      "userId": 24,
      "name": "Sabrina Azevedo",
      "department": "Comercial",
      "points": 210
    },
    {
      "rank": 4,
      "userId": 21,
      "name": "Renata Oliveira",
      "department": "Engenharia",
      "points": 200
    },
    {
      "rank": 5,
      "userId": 13,
      "name": "Gabriela Souza",
      "department": "Operações",
      "points": 130
    }
  ]
}
```

## Empate na fronteira do limit — 200

```bash
curl -s 'http://localhost:3000/api/ranking?period=month&year=2026&month=8&limit=1'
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
  "generatedAt": "2026-09-29T21:18:53.047Z",
  "limit": 1,
  "totalParticipants": 11,
  "items": [
    {
      "rank": 1,
      "userId": 6,
      "name": "Bruno Ribeiro",
      "department": "Engenharia",
      "points": 230
    }
  ]
}
```

## Anual — 200

```bash
curl -s 'http://localhost:3000/api/ranking?period=year&year=2026&limit=5'
```

```json
{
  "period": "year",
  "year": 2026,
  "month": null,
  "range": {
    "start": "2026-01-01T00:00:00.000Z",
    "end": "2027-01-01T00:00:00.000Z"
  },
  "generatedAt": "2026-09-29T21:18:53.053Z",
  "limit": 5,
  "totalParticipants": 27,
  "items": [
    {
      "rank": 1,
      "userId": 13,
      "name": "Gabriela Souza",
      "department": "Operações",
      "points": 990
    },
    {
      "rank": 2,
      "userId": 21,
      "name": "Renata Oliveira",
      "department": "Engenharia",
      "points": 980
    },
    {
      "rank": 3,
      "userId": 12,
      "name": "Beatriz Melo",
      "department": "Produto",
      "points": 960
    },
    {
      "rank": 4,
      "userId": 2,
      "name": "Fernando Dias",
      "department": "Produto",
      "points": 950
    },
    {
      "rank": 5,
      "userId": 24,
      "name": "Sabrina Azevedo",
      "department": "Comercial",
      "points": 860
    }
  ]
}
```

## Período sem dados — 200

```bash
curl -s 'http://localhost:3000/api/ranking?period=month&year=2025&month=12'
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
  "generatedAt": "2026-09-29T21:18:53.057Z",
  "limit": 50,
  "totalParticipants": 0,
  "items": []
}
```

## Total negativo no mês (após estorno de evento antigo) — 200

```bash
curl -s 'http://localhost:3000/api/ranking?limit=100'
```

```json
{
  "period": "month",
  "year": 2026,
  "month": 9,
  "range": {
    "start": "2026-09-01T00:00:00.000Z",
    "end": "2026-10-01T00:00:00.000Z"
  },
  "generatedAt": "2026-09-29T21:18:53.266Z",
  "limit": 100,
  "totalParticipants": 13,
  "items": [
    {
      "rank": 1,
      "userId": 12,
      "name": "Beatriz Melo",
      "department": "Produto",
      "points": 260
    },
    {
      "rank": 2,
      "userId": 2,
      "name": "Fernando Dias",
      "department": "Produto",
      "points": 250
    },
    {
      "rank": 3,
      "userId": 11,
      "name": "Juliana Nascimento",
      "department": "Engenharia",
      "points": 200
    },
    {
      "rank": 4,
      "userId": 6,
      "name": "Bruno Ribeiro",
      "department": "Engenharia",
      "points": 130
    },
    {
      "rank": 5,
      "userId": 24,
      "name": "Sabrina Azevedo",
      "department": "Comercial",
      "points": 60
    },
    {
      "rank": 6,
      "userId": 22,
      "name": "Felipe Lima",
      "department": "Produto",
      "points": 60
    },
    {
      "rank": 7,
      "userId": 13,
      "name": "Gabriela Souza",
      "department": "Operações",
      "points": 50
    },
    {
      "rank": 8,
      "userId": 19,
      "name": "Thiago Cardoso",
      "department": "Comercial",
      "points": 50
    },
    {
      "rank": 9,
      "userId": 5,
      "name": "Rafael Castro",
      "department": "Recursos Humanos",
      "points": 35
    },
    {
      "rank": 10,
      "userId": 20,
      "name": "Débora Martins",
      "department": "Recursos Humanos",
      "points": 10
    },
    {
      "rank": 11,
      "userId": 18,
      "name": "Diego Fernandes",
      "department": "Operações",
      "points": 10
    },
    {
      "rank": 12,
      "userId": 26,
      "name": "Henrique Rocha",
      "department": "Engenharia",
      "points": 10
    },
    {
      "rank": 13,
      "userId": 4,
      "name": "Igor Moreira",
      "department": "Comercial",
      "points": -50
    }
  ]
}
```

## Períodos disponíveis — 200

```bash
curl -s 'http://localhost:3000/api/ranking/periods'
```

```json
{
  "current": {
    "year": 2026,
    "month": 9
  },
  "years": [
    {
      "year": 2026,
      "months": [
        9,
        8,
        7,
        6,
        5,
        4,
        3,
        2,
        1
      ]
    },
    {
      "year": 2025,
      "months": [
        11,
        10
      ]
    }
  ]
}
```

## Filtro incompleto — 400

```bash
curl -s 'http://localhost:3000/api/ranking?period=month&year=2026'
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
  "path": "/api/ranking",
  "timestamp": "2026-09-29T21:18:53.066Z"
}
```

## month com period=year — 400

```bash
curl -s 'http://localhost:3000/api/ranking?period=year&month=3'
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "INVALID_PERIOD_FILTER",
  "message": "O filtro month só pode ser usado com period=month.",
  "details": {
    "period": "year"
  },
  "path": "/api/ranking",
  "timestamp": "2026-09-29T21:18:53.067Z"
}
```

## limit fora do intervalo — 400

```bash
curl -s 'http://localhost:3000/api/ranking?limit=500'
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
        "limit deve estar entre 1 e 100."
      ]
    }
  ],
  "path": "/api/ranking",
  "timestamp": "2026-09-29T21:18:53.068Z"
}
```
