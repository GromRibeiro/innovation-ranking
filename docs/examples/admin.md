# Área administrativa (`/api/admin`)

Todas as rotas exigem JWT (**401** sem token/token inválido) com papel **ADMIN**
(**403** `FORBIDDEN_ROLE` para usuário comum). Ver `auth.md`.

| Método | Rota | Body | Sucesso |
|---|---|---|---|
| GET | `/api/admin/users?search=&page=&pageSize=` | — | 200 página de usuários |
| GET | `/api/admin/scoring-rules` | — | 200 lista de regras |
| PUT | `/api/admin/scoring-rules/:eventType` | `{ points, justification }` | 200 |
| POST | `/api/admin/users/:id/adjustments` | `{ points, justification }` | 201 |
| POST | `/api/admin/events/:id/revert` | `{ justification }` | 201 |
| GET | `/api/admin/audit-logs?action=&targetType=&targetId=&from=&to=&page=&pageSize=` | — | 200 página |

Regras comuns das **mutações**:
- `justification` obrigatória: texto, sem espaços nas pontas (trim), **10 a 1000
  caracteres** → senão **400** `VALIDATION_ERROR` com `details` no campo
  `justification`. O caso de uso valida de novo (`INVALID_JUSTIFICATION`), e o
  banco tem CHECK com o mesmo limite;
- o **ator é sempre o admin do token**; o body não aceita `actorId`
  (campo extra → 400);
- a ação, o evento no ledger (quando houver), o incremento de
  `user_monthly_scores` e a linha de `audit_logs` são gravados **na mesma
  transação**: ou tudo, ou nada;
- log estruturado por ação, só com ids e números (`admin.score_adjusted`,
  `admin.score_reverted`, `admin.scoring_rule_updated`, `admin.scoring_rule_unchanged`).

## Usuários (`GET /api/admin/users`)
- Leitura (sem justificativa, sem auditoria). Única rota que devolve **e-mail**
  (restrita a ADMIN).
- `search` (opcional, até 100 caracteres): trecho de **nome, e-mail ou
  departamento**, sem diferenciar maiúsculas nem acentos (`debora` encontra
  "Débora"; `%` e `_` são tratados como texto). Vazio/só espaços lista todos.
- `page` (padrão 1) e `pageSize` (padrão 20, máximo 100); fora disso → 400
  `VALIDATION_ERROR`.
- Ordenação por nome em pt-BR (collation ICU `pt-BR-x-icu`), desempate por id.
- `totalPoints`: soma de **todos os meses** do agregado `user_monthly_scores`
  (0 quando o usuário não tem pontos). ADMINs aparecem na lista (com `role`).
- Para o extrato e o estorno, use `GET /api/users/:id/history` (ver `users.md`).

## Pesos (`PUT /api/admin/scoring-rules/:eventType`)
- Uma regra por requisição, identificada pelo tipo na rota (`IDEA_SUBMITTED`,
  `IDEA_APPROVED`, `IDEA_IMPLEMENTED`; outro valor → 400 `INVALID_EVENT_TYPE`).
  Escolhido em vez de um PUT em lote para que cada alteração tenha a sua
  justificativa e a sua linha de auditoria (`targetType=SCORING_RULE`,
  `targetId` = id da regra), sem ambiguidade em alterações parciais.
- `points`: inteiro de 0 a 10000 (0 desativa a pontuação do evento).
- A regra é lida com `SELECT ... FOR UPDATE`: alterações concorrentes são
  serializadas e `previousPoints` na auditoria é sempre o valor correto.
- **Snapshot:** o novo peso vale só para eventos futuros; eventos já gravados
  mantêm `points` (nada é recalculado).
- Peso igual ao vigente: **200** com `changed: false`, sem gravar nem auditar.
- Auditoria `SCORING_RULE_UPDATE` com `payload: { eventType, previousPoints, newPoints }`.

## Ajuste (`POST /api/admin/users/:id/adjustments`)
- Grava um novo `MANUAL_ADJUSTMENT` (o ledger nunca é alterado), `occurredAt` =
  agora, no mês UTC atual.
- `points`: inteiro diferente de zero, de **−10000 a 10000** (positivo ou
  negativo).
- Usuário inexistente → 404; alvo ADMIN → **422** `ADMIN_NOT_SCORABLE`
  (administradores não participam do ranking).
- Auditoria `SCORE_ADJUSTMENT` (alvo = usuário) com `scoreEventId` e `points`.

## Estorno (`POST /api/admin/events/:id/revert`)
- Grava um novo `REVERSAL` com `points = −points` do original, mesmo usuário e
  mesma ideia (se houver). Auditoria `SCORE_REVERSAL` com `reversedEventId`.
- **Mês do estorno:** o estorno ocorre **agora** e entra no agregado do **mês
  atual**; o mês do evento original **não muda** (o ranking de meses fechados é
  estável). Por isso um mês pode ficar com total negativo; no anual do mesmo ano
  os dois se anulam. (Se o relógio estiver antes do evento original, usa-se a
  data do original, exigência do trigger do banco.)
- **Estorno duplo** → **409** `EVENT_ALREADY_REVERSED` (checagem prévia no caso
  de uso, com `details.reversalEventId`). Em corrida entre duas requisições, o
  índice único `reversed_event_id` barra a segunda (P2002 → mesmo 409); o E2E
  dispara 3 estornos simultâneos e confirma um 201 e dois 409.
- Estornar um `REVERSAL` → **422** `CANNOT_REVERSE_REVERSAL` (para desfazer, use
  um ajuste). Evento inexistente → 404 `SCORE_EVENT_NOT_FOUND`.

## Auditoria (`GET /api/admin/audit-logs`)
Somente leitura (sem justificativa). Ordem `created_at DESC, id DESC`; filtros
`action`, `targetType` + `targetId` (targetId sozinho → 400
`TARGET_TYPE_REQUIRED`), `from` (inclusivo) e `to` (exclusivo) em ISO 8601
(`from >= to` → 400 `INVALID_DATE_RANGE`); paginação `page`/`pageSize`
(padrão 20, máximo 100). O ator vem com id e nome (sem e-mail).

Logs reais da sequência abaixo:

```json
{"level":"log","pid":25332,"timestamp":1790716733156,"message":{"event":"admin.scoring_rule_updated","actorId":31,"ruleId":2,"eventType":"IDEA_APPROVED","previousPoints":50,"newPoints":60,"auditLogId":14},"context":"AdminScoringRulesService"}
{"level":"log","pid":25332,"timestamp":1790716733167,"message":{"event":"admin.scoring_rule_unchanged","actorId":31,"ruleId":2,"eventType":"IDEA_APPROVED","previousPoints":60,"newPoints":60,"auditLogId":null},"context":"AdminScoringRulesService"}
{"level":"log","pid":25332,"timestamp":1790716733197,"message":{"event":"admin.score_adjusted","actorId":31,"userId":5,"scoreEventId":277,"points":-25,"auditLogId":16},"context":"AdminScoresService"}
```

Requisições reais contra o seed determinístico, na ordem em que foram feitas
(o peso de `IDEA_APPROVED` foi alterado para 60 e depois restaurado para 50).

## Sem token — 401

```bash
curl -s 'http://localhost:3000/api/admin/scoring-rules'
```

```json
{
  "statusCode": 401,
  "error": "Unauthorized",
  "code": "AUTHENTICATION_REQUIRED",
  "message": "Autenticação necessária.",
  "path": "/api/admin/scoring-rules",
  "timestamp": "2026-09-29T21:18:53.119Z"
}
```

## Token de usuário comum — 403

```bash
curl -s 'http://localhost:3000/api/admin/scoring-rules' \
  -H "Authorization: Bearer $USER_TOKEN"
```

```json
{
  "statusCode": 403,
  "error": "Forbidden",
  "code": "FORBIDDEN_ROLE",
  "message": "Acesso restrito a administradores.",
  "details": {
    "requiredRoles": [
      "ADMIN"
    ]
  },
  "path": "/api/admin/scoring-rules",
  "timestamp": "2026-09-29T21:18:53.122Z"
}
```

## Listar usuários (primeira página) — 200

```bash
curl -s 'http://localhost:3000/api/admin/users?pageSize=3' \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
{
  "items": [
    {
      "id": 31,
      "name": "Administrador do Programa",
      "email": "admin@example.com",
      "department": "Operações",
      "role": "ADMIN",
      "totalPoints": 0
    },
    {
      "id": 14,
      "name": "Ana Teixeira",
      "email": "ana.teixeira@example.com",
      "department": "Comercial",
      "role": "USER",
      "totalPoints": 270
    },
    {
      "id": 12,
      "name": "Beatriz Melo",
      "email": "beatriz.melo@example.com",
      "department": "Produto",
      "role": "USER",
      "totalPoints": 960
    }
  ],
  "page": 1,
  "pageSize": 3,
  "total": 31,
  "totalPages": 11
}
```

## Buscar usuário sem acento e em maiúsculas — 200

```bash
curl -s 'http://localhost:3000/api/admin/users?search=DEBORA' \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
{
  "items": [
    {
      "id": 20,
      "name": "Débora Martins",
      "email": "debora.martins@example.com",
      "department": "Recursos Humanos",
      "role": "USER",
      "totalPoints": 80
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1,
  "totalPages": 1
}
```

## Buscar por departamento, segunda página — 200

```bash
curl -s 'http://localhost:3000/api/admin/users?search=recursos&page=2&pageSize=2' \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
{
  "items": [
    {
      "id": 15,
      "name": "João Barbosa",
      "email": "joao.barbosa@example.com",
      "department": "Recursos Humanos",
      "role": "USER",
      "totalPoints": 10
    },
    {
      "id": 25,
      "name": "Otávio Dias",
      "email": "otavio.dias@example.com",
      "department": "Recursos Humanos",
      "role": "USER",
      "totalPoints": 60
    }
  ],
  "page": 2,
  "pageSize": 2,
  "total": 6,
  "totalPages": 3
}
```

## Listar usuários com token de usuário comum — 403

```bash
curl -s 'http://localhost:3000/api/admin/users' \
  -H "Authorization: Bearer $USER_TOKEN"
```

```json
{
  "statusCode": 403,
  "error": "Forbidden",
  "code": "FORBIDDEN_ROLE",
  "message": "Acesso restrito a administradores.",
  "details": {
    "requiredRoles": [
      "ADMIN"
    ]
  },
  "path": "/api/admin/users",
  "timestamp": "2026-09-29T22:30:26.910Z"
}
```

## pageSize acima do limite — 400

```bash
curl -s 'http://localhost:3000/api/admin/users?pageSize=500' \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "VALIDATION_ERROR",
  "message": "Dados de entrada inválidos.",
  "details": [
    {
      "field": "pageSize",
      "messages": [
        "pageSize deve estar entre 1 e 100."
      ]
    }
  ],
  "path": "/api/admin/users",
  "timestamp": "2026-09-29T22:30:27.055Z"
}
```

## Listar regras de pontuação — 200

```bash
curl -s 'http://localhost:3000/api/admin/scoring-rules' \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
[
  {
    "id": 1,
    "eventType": "IDEA_SUBMITTED",
    "points": 10,
    "description": "Peso padrão de IDEA_SUBMITTED",
    "updatedAt": "2025-10-01T00:00:00.000Z",
    "updatedBy": null
  },
  {
    "id": 2,
    "eventType": "IDEA_APPROVED",
    "points": 50,
    "description": "Peso padrão de IDEA_APPROVED",
    "updatedAt": "2025-10-01T00:00:00.000Z",
    "updatedBy": null
  },
  {
    "id": 3,
    "eventType": "IDEA_IMPLEMENTED",
    "points": 200,
    "description": "Peso padrão de IDEA_IMPLEMENTED",
    "updatedAt": "2025-10-01T00:00:00.000Z",
    "updatedBy": null
  }
]
```

## Alterar peso — 200

```bash
curl -s -X PUT 'http://localhost:3000/api/admin/scoring-rules/IDEA_APPROVED' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"points":60,"justification":"Incentivo trimestral para aprovações de ideias"}'
```

```json
{
  "rule": {
    "id": 2,
    "eventType": "IDEA_APPROVED",
    "points": 60,
    "description": "Peso padrão de IDEA_APPROVED",
    "updatedAt": "2026-09-29T21:18:53.131Z",
    "updatedBy": {
      "id": 31,
      "name": "Administrador do Programa"
    }
  },
  "previousPoints": 50,
  "changed": true,
  "auditLogId": 14
}
```

## Peso igual ao vigente (nada é gravado) — 200

```bash
curl -s -X PUT 'http://localhost:3000/api/admin/scoring-rules/IDEA_APPROVED' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"points":60,"justification":"Reenvio do mesmo peso por engano"}'
```

```json
{
  "rule": {
    "id": 2,
    "eventType": "IDEA_APPROVED",
    "points": 60,
    "description": "Peso padrão de IDEA_APPROVED",
    "updatedAt": "2026-09-29T21:18:53.131Z",
    "updatedBy": {
      "id": 31,
      "name": "Administrador do Programa"
    }
  },
  "previousPoints": 60,
  "changed": false,
  "auditLogId": null
}
```

## Tipo de evento não configurável — 400

```bash
curl -s -X PUT 'http://localhost:3000/api/admin/scoring-rules/REVERSAL' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"points":5,"justification":"Tentativa de configurar estorno"}'
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "INVALID_EVENT_TYPE",
  "message": "eventType deve ser um de: IDEA_SUBMITTED, IDEA_APPROVED, IDEA_IMPLEMENTED.",
  "path": "/api/admin/scoring-rules/REVERSAL",
  "timestamp": "2026-09-29T21:18:53.169Z"
}
```

## Alteração de peso sem justificativa — 400

```bash
curl -s -X PUT 'http://localhost:3000/api/admin/scoring-rules/IDEA_APPROVED' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"points":70}'
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "VALIDATION_ERROR",
  "message": "Dados de entrada inválidos.",
  "details": [
    {
      "field": "justification",
      "messages": [
        "justification é obrigatória (mínimo 10 caracteres)."
      ]
    }
  ],
  "path": "/api/admin/scoring-rules/IDEA_APPROVED",
  "timestamp": "2026-09-29T21:18:53.170Z"
}
```

## Ajuste manual negativo — 201

```bash
curl -s -X POST 'http://localhost:3000/api/admin/users/5/adjustments' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"points":-25,"justification":"Correção de pontos lançados em duplicidade"}'
```

```json
{
  "event": {
    "id": 277,
    "userId": 5,
    "ideaId": null,
    "eventType": "MANUAL_ADJUSTMENT",
    "points": -25,
    "occurredAt": "2026-09-29T21:18:53.184Z",
    "createdAt": "2026-09-29T21:18:53.187Z",
    "justification": "Correção de pontos lançados em duplicidade",
    "createdById": 31,
    "reversedEventId": null
  },
  "auditLogId": 16
}
```

## Ajuste sem justificativa — 400

```bash
curl -s -X POST 'http://localhost:3000/api/admin/users/5/adjustments' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"points":50}'
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "VALIDATION_ERROR",
  "message": "Dados de entrada inválidos.",
  "details": [
    {
      "field": "justification",
      "messages": [
        "justification é obrigatória (mínimo 10 caracteres)."
      ]
    }
  ],
  "path": "/api/admin/users/5/adjustments",
  "timestamp": "2026-09-29T21:18:53.199Z"
}
```

## Ajuste com justificativa curta — 400

```bash
curl -s -X POST 'http://localhost:3000/api/admin/users/5/adjustments' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"points":50,"justification":"  curta  "}'
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "VALIDATION_ERROR",
  "message": "Dados de entrada inválidos.",
  "details": [
    {
      "field": "justification",
      "messages": [
        "justification deve ter no mínimo 10 caracteres."
      ]
    }
  ],
  "path": "/api/admin/users/5/adjustments",
  "timestamp": "2026-09-29T21:18:53.202Z"
}
```

## Ajuste de zero pontos — 400

```bash
curl -s -X POST 'http://localhost:3000/api/admin/users/5/adjustments' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"points":0,"justification":"Ajuste sem efeito algum"}'
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "VALIDATION_ERROR",
  "message": "Dados de entrada inválidos.",
  "details": [
    {
      "field": "points",
      "messages": [
        "points deve ser diferente de zero."
      ]
    }
  ],
  "path": "/api/admin/users/5/adjustments",
  "timestamp": "2026-09-29T21:18:53.203Z"
}
```

## Ajuste para um administrador — 422

```bash
curl -s -X POST 'http://localhost:3000/api/admin/users/31/adjustments' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"points":10,"justification":"Tentativa de pontuar o admin"}'
```

```json
{
  "statusCode": 422,
  "error": "Unprocessable Entity",
  "code": "ADMIN_NOT_SCORABLE",
  "message": "Administradores não participam do ranking e não recebem pontos.",
  "details": {
    "userId": 31
  },
  "path": "/api/admin/users/31/adjustments",
  "timestamp": "2026-09-29T21:18:53.208Z"
}
```

## Ajuste para usuário inexistente — 404

```bash
curl -s -X POST 'http://localhost:3000/api/admin/users/999/adjustments' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"points":10,"justification":"Usuário que não existe"}'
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
  "path": "/api/admin/users/999/adjustments",
  "timestamp": "2026-09-29T21:18:53.212Z"
}
```

## Estorno — 201

```bash
curl -s -X POST 'http://localhost:3000/api/admin/events/251/revert' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"justification":"Ideia duplicada de outra já enviada pelo autor"}'
```

```json
{
  "event": {
    "id": 278,
    "userId": 5,
    "ideaId": 139,
    "eventType": "REVERSAL",
    "points": -10,
    "occurredAt": "2026-09-29T21:18:53.214Z",
    "createdAt": "2026-09-29T21:18:53.220Z",
    "justification": "Ideia duplicada de outra já enviada pelo autor",
    "createdById": 31,
    "reversedEventId": 251
  },
  "reversedEvent": {
    "id": 251,
    "eventType": "IDEA_SUBMITTED",
    "points": 10,
    "occurredAt": "2026-08-30T13:44:00.000Z"
  },
  "auditLogId": 17
}
```

## Ranking do mês do evento original após o estorno (inalterado) — 200

```bash
curl -s 'http://localhost:3000/api/ranking?period=month&year=2026&month=8&limit=3'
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
  "generatedAt": "2026-09-29T21:18:53.259Z",
  "limit": 3,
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
    }
  ]
}
```

## Estorno duplo — 409

```bash
curl -s -X POST 'http://localhost:3000/api/admin/events/251/revert' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"justification":"Segunda tentativa de estorno"}'
```

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "code": "EVENT_ALREADY_REVERSED",
  "message": "Este evento já foi estornado.",
  "details": {
    "eventId": 251,
    "reversalEventId": 278
  },
  "path": "/api/admin/events/251/revert",
  "timestamp": "2026-09-29T21:18:53.236Z"
}
```

## Estorno de um estorno — 422

```bash
curl -s -X POST 'http://localhost:3000/api/admin/events/278/revert' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"justification":"Desfazer o estorno anterior"}'
```

```json
{
  "statusCode": 422,
  "error": "Unprocessable Entity",
  "code": "CANNOT_REVERSE_REVERSAL",
  "message": "Não é possível estornar um estorno.",
  "path": "/api/admin/events/278/revert",
  "timestamp": "2026-09-29T21:18:53.242Z"
}
```

## Evento inexistente — 404

```bash
curl -s -X POST 'http://localhost:3000/api/admin/events/999999/revert' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"justification":"Evento que não existe"}'
```

```json
{
  "statusCode": 404,
  "error": "Not Found",
  "code": "SCORE_EVENT_NOT_FOUND",
  "message": "Evento de pontuação não encontrado.",
  "details": {
    "eventId": 999999
  },
  "path": "/api/admin/events/999999/revert",
  "timestamp": "2026-09-29T21:18:53.247Z"
}
```

## Estorno de evento de março (lançado no mês atual) — 201

```bash
curl -s -X POST 'http://localhost:3000/api/admin/events/117/revert' \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"justification":"Aprovação registrada por engano pelo comitê"}'
```

```json
{
  "event": {
    "id": 279,
    "userId": 4,
    "ideaId": 65,
    "eventType": "REVERSAL",
    "points": -50,
    "occurredAt": "2026-09-29T21:18:53.249Z",
    "createdAt": "2026-09-29T21:18:53.252Z",
    "justification": "Aprovação registrada por engano pelo comitê",
    "createdById": 31,
    "reversedEventId": 117
  },
  "reversedEvent": {
    "id": 117,
    "eventType": "IDEA_APPROVED",
    "points": 50,
    "occurredAt": "2026-03-15T17:34:00.000Z"
  },
  "auditLogId": 18
}
```

## Auditoria (mais recentes primeiro) — 200

```bash
curl -s 'http://localhost:3000/api/admin/audit-logs?pageSize=3' \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
{
  "items": [
    {
      "id": 18,
      "action": "SCORE_REVERSAL",
      "targetType": "USER",
      "targetId": 4,
      "justification": "Aprovação registrada por engano pelo comitê",
      "payload": {
        "points": -50,
        "eventType": "REVERSAL",
        "occurredAt": "2026-09-29T21:18:53.249Z",
        "scoreEventId": 279,
        "reversedEventId": 117
      },
      "createdAt": "2026-09-29T21:18:53.249Z",
      "actor": {
        "id": 31,
        "name": "Administrador do Programa"
      }
    },
    {
      "id": 17,
      "action": "SCORE_REVERSAL",
      "targetType": "USER",
      "targetId": 5,
      "justification": "Ideia duplicada de outra já enviada pelo autor",
      "payload": {
        "points": -10,
        "eventType": "REVERSAL",
        "occurredAt": "2026-09-29T21:18:53.214Z",
        "scoreEventId": 278,
        "reversedEventId": 251
      },
      "createdAt": "2026-09-29T21:18:53.214Z",
      "actor": {
        "id": 31,
        "name": "Administrador do Programa"
      }
    },
    {
      "id": 16,
      "action": "SCORE_ADJUSTMENT",
      "targetType": "USER",
      "targetId": 5,
      "justification": "Correção de pontos lançados em duplicidade",
      "payload": {
        "points": -25,
        "eventType": "MANUAL_ADJUSTMENT",
        "occurredAt": "2026-09-29T21:18:53.184Z",
        "scoreEventId": 277
      },
      "createdAt": "2026-09-29T21:18:53.184Z",
      "actor": {
        "id": 31,
        "name": "Administrador do Programa"
      }
    }
  ],
  "page": 1,
  "pageSize": 3,
  "total": 18,
  "totalPages": 6
}
```

## Auditoria filtrada por ação e alvo — 200

```bash
curl -s 'http://localhost:3000/api/admin/audit-logs?targetType=USER&targetId=5&action=SCORE_REVERSAL' \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
{
  "items": [
    {
      "id": 17,
      "action": "SCORE_REVERSAL",
      "targetType": "USER",
      "targetId": 5,
      "justification": "Ideia duplicada de outra já enviada pelo autor",
      "payload": {
        "points": -10,
        "eventType": "REVERSAL",
        "occurredAt": "2026-09-29T21:18:53.214Z",
        "scoreEventId": 278,
        "reversedEventId": 251
      },
      "createdAt": "2026-09-29T21:18:53.214Z",
      "actor": {
        "id": 31,
        "name": "Administrador do Programa"
      }
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1,
  "totalPages": 1
}
```

## targetId sem targetType — 400

```bash
curl -s 'http://localhost:3000/api/admin/audit-logs?targetId=5' \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "TARGET_TYPE_REQUIRED",
  "message": "Informe targetType junto com targetId.",
  "path": "/api/admin/audit-logs",
  "timestamp": "2026-09-29T21:18:53.286Z"
}
```

## Intervalo de datas inválido — 400

```bash
curl -s 'http://localhost:3000/api/admin/audit-logs?from=2026-10-01T00:00:00Z&to=2026-09-01T00:00:00Z' \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "INVALID_DATE_RANGE",
  "message": "O início do intervalo (from) deve ser anterior ao fim (to).",
  "path": "/api/admin/audit-logs",
  "timestamp": "2026-09-29T21:18:53.287Z"
}
```
