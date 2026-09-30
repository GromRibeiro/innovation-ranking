# Histórico do usuário

`GET /api/users/:id/history?page=&pageSize=` — **exige autenticação**.

Acesso:
- usuário comum só vê o **próprio** histórico; outro id → **403**
  `FORBIDDEN_HISTORY`. A permissão é checada antes da existência, então um
  usuário comum não descobre quais ids existem;
- ADMIN vê qualquer usuário; id inexistente → **404** `USER_NOT_FOUND`;
- sem token → **401**.

Resposta:
- `user`: id, nome e departamento (sem e-mail);
- `monthlyTotals`: totais do agregado `user_monthly_scores`, do mês mais recente
  ao mais antigo (inclui meses negativos); `totalPoints` é a soma deles;
- `events`: eventos do ledger paginados (`page` padrão 1, `pageSize` padrão 20,
  máximo 100), do mais recente ao mais antigo (`occurred_at DESC, id DESC`, índice
  `(user_id, occurred_at)`). Cada evento traz `ideaTitle` (quando ligado a uma
  ideia), `justification` (ajustes/estornos), `reversedEventId` (no REVERSAL) e
  `reversedByEventId` (no evento que foi estornado).

Botão de estorno (área admin): habilitar somente quando
`eventType !== 'REVERSAL' && reversedByEventId === null`. Um REVERSAL não pode
ser estornado (422 `CANNOT_REVERSE_REVERSAL`) e um evento já estornado responde
409 `EVENT_ALREADY_REVERSED`. O estorno é `POST /api/admin/events/:id/revert`
(ver `admin.md`).

## Próprio histórico (USER) — 200

```bash
curl -s 'http://localhost:3000/api/users/5/history?pageSize=3' \
  -H "Authorization: Bearer $USER_TOKEN"
```

```json
{
  "user": {
    "id": 5,
    "name": "Rafael Castro",
    "department": "Recursos Humanos"
  },
  "totalPoints": 840,
  "monthlyTotals": [
    {
      "year": 2026,
      "month": 9,
      "points": 70
    },
    {
      "year": 2026,
      "month": 8,
      "points": 230
    },
    {
      "year": 2026,
      "month": 7,
      "points": 60
    },
    {
      "year": 2026,
      "month": 5,
      "points": 120
    },
    {
      "year": 2026,
      "month": 4,
      "points": 130
    },
    {
      "year": 2026,
      "month": 3,
      "points": 10
    },
    {
      "year": 2026,
      "month": 2,
      "points": 50
    },
    {
      "year": 2026,
      "month": 1,
      "points": 70
    },
    {
      "year": 2025,
      "month": 11,
      "points": 10
    },
    {
      "year": 2025,
      "month": 10,
      "points": 90
    }
  ],
  "events": {
    "items": [
      {
        "id": 275,
        "eventType": "IDEA_APPROVED",
        "points": 50,
        "occurredAt": "2026-09-24T14:17:00.000Z",
        "ideaId": 139,
        "justification": null,
        "reversedEventId": null,
        "ideaTitle": "Criar indicadores para o atendimento ao cliente com alertas automáticos",
        "reversedByEventId": null
      },
      {
        "id": 268,
        "eventType": "IDEA_SUBMITTED",
        "points": 10,
        "occurredAt": "2026-09-17T13:25:00.000Z",
        "ideaId": 148,
        "justification": null,
        "reversedEventId": null,
        "ideaTitle": "Padronizar a gestão de contratos com chatbot interno",
        "reversedByEventId": null
      },
      {
        "id": 264,
        "eventType": "IDEA_SUBMITTED",
        "points": 10,
        "occurredAt": "2026-09-13T10:33:00.000Z",
        "ideaId": 144,
        "justification": null,
        "reversedEventId": null,
        "ideaTitle": "Reduzir o tempo de o controle de estoque via RPA",
        "reversedByEventId": null
      }
    ],
    "page": 1,
    "pageSize": 3,
    "total": 29,
    "totalPages": 10
  }
}
```

## ADMIN consulta outro usuário — 200

```bash
curl -s 'http://localhost:3000/api/users/6/history?page=1&pageSize=2' \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
{
  "user": {
    "id": 6,
    "name": "Bruno Ribeiro",
    "department": "Engenharia"
  },
  "totalPoints": 790,
  "monthlyTotals": [
    {
      "year": 2026,
      "month": 9,
      "points": 130
    },
    {
      "year": 2026,
      "month": 8,
      "points": 230
    },
    {
      "year": 2026,
      "month": 7,
      "points": 10
    },
    {
      "year": 2026,
      "month": 6,
      "points": 50
    },
    {
      "year": 2026,
      "month": 5,
      "points": 20
    },
    {
      "year": 2026,
      "month": 4,
      "points": -200
    },
    {
      "year": 2026,
      "month": 3,
      "points": 460
    },
    {
      "year": 2026,
      "month": 2,
      "points": 20
    },
    {
      "year": 2026,
      "month": 1,
      "points": 70
    }
  ],
  "events": {
    "items": [
      {
        "id": 274,
        "eventType": "IDEA_SUBMITTED",
        "points": 10,
        "occurredAt": "2026-09-22T13:51:00.000Z",
        "ideaId": 149,
        "justification": null,
        "reversedEventId": null,
        "ideaTitle": "Reduzir o tempo de o onboarding de novos colaboradores com chatbot interno",
        "reversedByEventId": null
      },
      {
        "id": 273,
        "eventType": "IDEA_APPROVED",
        "points": 50,
        "occurredAt": "2026-09-22T09:52:00.000Z",
        "ideaId": 146,
        "justification": null,
        "reversedEventId": null,
        "ideaTitle": "Simplificar o atendimento ao cliente com alertas automáticos",
        "reversedByEventId": null
      }
    ],
    "page": 1,
    "pageSize": 2,
    "total": 22,
    "totalPages": 11
  }
}
```

## Extrato com evento estornado (ADMIN) — 200

O evento 138 (`IDEA_APPROVED`) foi estornado pelo 141 (`REVERSAL`): o original
traz `reversedByEventId: 141` e o estorno traz `reversedEventId: 138`. Nenhum
dos dois pode ser estornado de novo (botão desabilitado nos dois).

```bash
curl -s 'http://localhost:3000/api/users/10/history?pageSize=3' \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
{
  "user": {
    "id": 10,
    "name": "Vinícius Almeida",
    "department": "Recursos Humanos"
  },
  "totalPoints": 280,
  "monthlyTotals": [
    {
      "year": 2026,
      "month": 5,
      "points": 200
    },
    {
      "year": 2026,
      "month": 4,
      "points": 0
    },
    {
      "year": 2026,
      "month": 3,
      "points": 20
    },
    {
      "year": 2026,
      "month": 1,
      "points": 60
    }
  ],
  "events": {
    "items": [
      {
        "id": 157,
        "eventType": "IDEA_IMPLEMENTED",
        "points": 200,
        "occurredAt": "2026-05-14T10:32:00.000Z",
        "ideaId": 70,
        "justification": null,
        "reversedEventId": null,
        "ideaTitle": "Reformular o atendimento ao cliente via RPA",
        "reversedByEventId": null
      },
      {
        "id": 141,
        "eventType": "REVERSAL",
        "points": -50,
        "occurredAt": "2026-04-23T15:26:00.000Z",
        "ideaId": 70,
        "justification": "Estorno: aprovação registrada por engano pelo comitê",
        "reversedEventId": 138,
        "ideaTitle": "Reformular o atendimento ao cliente via RPA",
        "reversedByEventId": null
      },
      {
        "id": 138,
        "eventType": "IDEA_APPROVED",
        "points": 50,
        "occurredAt": "2026-04-16T13:39:00.000Z",
        "ideaId": 70,
        "justification": null,
        "reversedEventId": null,
        "ideaTitle": "Reformular o atendimento ao cliente via RPA",
        "reversedByEventId": 141
      }
    ],
    "page": 1,
    "pageSize": 3,
    "total": 7,
    "totalPages": 3
  }
}
```

## USER consulta outro usuário — 403

```bash
curl -s 'http://localhost:3000/api/users/6/history' \
  -H "Authorization: Bearer $USER_TOKEN"
```

```json
{
  "statusCode": 403,
  "error": "Forbidden",
  "code": "FORBIDDEN_HISTORY",
  "message": "Você só pode consultar o próprio histórico.",
  "path": "/api/users/6/history",
  "timestamp": "2026-09-29T21:18:53.104Z"
}
```

## Usuário inexistente (ADMIN) — 404

```bash
curl -s 'http://localhost:3000/api/users/999/history' \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
{
  "statusCode": 404,
  "error": "Not Found",
  "code": "USER_NOT_FOUND",
  "message": "Usuário não encontrado.",
  "details": {
    "userId": 999
  },
  "path": "/api/users/999/history",
  "timestamp": "2026-09-29T21:18:53.107Z"
}
```

## Sem token — 401

```bash
curl -s 'http://localhost:3000/api/users/5/history'
```

```json
{
  "statusCode": 401,
  "error": "Unauthorized",
  "code": "AUTHENTICATION_REQUIRED",
  "message": "Autenticação necessária.",
  "path": "/api/users/5/history",
  "timestamp": "2026-09-29T21:18:53.109Z"
}
```
