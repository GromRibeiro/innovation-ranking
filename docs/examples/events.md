# Eventos de pontuação (endpoint simulado)

`POST /api/events` recebe ações de usuários que geram pontos **automáticos**
(`IDEA_SUBMITTED`, `IDEA_APPROVED`, `IDEA_IMPLEMENTED`). **Público de propósito**:
é o endpoint simulado exigido pelo desafio (integração de outro sistema que
reporta as ações). Não permite escolher usuário nem pontos (autor da ideia e
peso vigente) e é idempotente. Em produção exigiria autenticação de serviço
(ex.: client credentials/mTLS). As rotas de ideias (`ideas.md`) exigem JWT.

Regras:
- o usuário pontuado é sempre o **autor da ideia** (não vem no body);
- a ideia precisa já ter alcançado a etapa do evento (ex.: `IDEA_IMPLEMENTED`
  exige ideia implementada), senão 422;
- `occurredAt` é opcional; padrão = data em que a ideia chegou à etapa. Precisa
  ficar entre a data da etapa correspondente (`submittedAt` para
  `IDEA_SUBMITTED`, `approvedAt` para `IDEA_APPROVED`, `implementedAt` para
  `IDEA_IMPLEMENTED`; o próprio instante é aceito) e agora: no futuro → 422
  `EVENT_IN_FUTURE`; antes da etapa → 422 `EVENT_BEFORE_STAGE`. A checagem vem
  antes da idempotência: repetir um evento **já existente** com `occurredAt`
  anterior à etapa responde **422** `EVENT_BEFORE_STAGE`, e não 200
  `created: false`. Define
  o mês (UTC) do agregado;
- `points` = snapshot do peso vigente em `scoring_rules`; evento + agregado
  mensal na mesma transação;
- `MANUAL_ADJUSTMENT`/`REVERSAL` não são aceitos aqui (400): são ações do
  módulo admin, com justificativa e auditoria.

**Idempotência:** `(ideaId, eventType)` é único. Repetir devolve **200** com o
evento original e `created: false`, sem somar pontos. A primeira gravação
devolve **201** com `created: true`. Duas requisições simultâneas também são
seguras: o INSERT usa `ON CONFLICT DO NOTHING` no índice único parcial, e a
perdedora recebe o evento vencedor (verificado no smoke test com 6 requisições
paralelas: um 201, cinco 200, +10 pontos uma única vez).

Nos exemplos abaixo, a ideia 160 foi inserida direto no banco já aprovada e sem
eventos no ledger, simulando dados importados.

## Evento novo — 201

```bash
curl -s -X POST http://localhost:3000/api/events \
  -H 'Content-Type: application/json' \
  -d '{"ideaId":160,"eventType":"IDEA_APPROVED"}'
```

```json
{
  "created": true,
  "event": {
    "id": 295,
    "userId": 7,
    "ideaId": 160,
    "eventType": "IDEA_APPROVED",
    "points": 50,
    "occurredAt": "2026-09-28T20:41:01.784Z",
    "createdAt": "2026-09-29T20:41:01.915Z"
  }
}
```

## Evento repetido (idempotente) — 200

```bash
curl -s -X POST http://localhost:3000/api/events \
  -H 'Content-Type: application/json' \
  -d '{"ideaId":160,"eventType":"IDEA_APPROVED"}'
```

```json
{
  "created": false,
  "event": {
    "id": 295,
    "userId": 7,
    "ideaId": 160,
    "eventType": "IDEA_APPROVED",
    "points": 50,
    "occurredAt": "2026-09-28T20:41:01.784Z",
    "createdAt": "2026-09-29T20:41:01.915Z"
  }
}
```

## Evento com occurredAt informado — 201

Aceito somente se `occurredAt` não for anterior ao `submittedAt` da ideia
(senão 422 `EVENT_BEFORE_STAGE`, ver Erros) nem estiver no futuro.

```bash
curl -s -X POST http://localhost:3000/api/events \
  -H 'Content-Type: application/json' \
  -d '{"ideaId":160,"eventType":"IDEA_SUBMITTED","occurredAt":"2026-09-26T14:00:00.000Z"}'
```

```json
{
  "created": true,
  "event": {
    "id": 296,
    "userId": 7,
    "ideaId": 160,
    "eventType": "IDEA_SUBMITTED",
    "points": 10,
    "occurredAt": "2026-09-26T14:00:00.000Z",
    "createdAt": "2026-09-29T20:41:02.886Z"
  }
}
```

## Erros

### Ideia ainda não chegou à etapa — 422

```bash
curl -s -X POST http://localhost:3000/api/events \
  -H 'Content-Type: application/json' \
  -d '{"ideaId":160,"eventType":"IDEA_IMPLEMENTED"}'
```

```json
{
  "statusCode": 422,
  "error": "Unprocessable Entity",
  "code": "EVENT_NOT_APPLICABLE",
  "message": "A ideia ainda não alcançou a etapa correspondente a este evento.",
  "details": {
    "ideaId": 160,
    "status": "APPROVED_FOR_EVALUATION",
    "eventType": "IDEA_IMPLEMENTED"
  },
  "path": "/api/events",
  "timestamp": "2026-09-29T20:41:03.391Z"
}
```

### Tipo manual no endpoint de eventos automáticos — 400

```bash
curl -s -X POST http://localhost:3000/api/events \
  -H 'Content-Type: application/json' \
  -d '{"ideaId":160,"eventType":"MANUAL_ADJUSTMENT"}'
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "VALIDATION_ERROR",
  "message": "Dados de entrada inválidos.",
  "details": [
    {
      "field": "eventType",
      "messages": [
        "eventType deve ser um de: IDEA_SUBMITTED, IDEA_APPROVED, IDEA_IMPLEMENTED. Ajustes e estornos são feitos pela área administrativa."
      ]
    }
  ],
  "path": "/api/events",
  "timestamp": "2026-09-29T20:41:03.917Z"
}
```

### occurredAt no futuro — 422

```bash
curl -s -X POST http://localhost:3000/api/events \
  -H 'Content-Type: application/json' \
  -d '{"ideaId":160,"eventType":"IDEA_SUBMITTED","occurredAt":"2099-01-01T00:00:00.000Z"}'
```

```json
{
  "statusCode": 422,
  "error": "Unprocessable Entity",
  "code": "EVENT_IN_FUTURE",
  "message": "A data do evento (occurredAt) não pode estar no futuro.",
  "path": "/api/events",
  "timestamp": "2026-09-29T20:41:04.391Z"
}
```

### occurredAt anterior à etapa da ideia — 422

Ideia 151 aprovada em `2026-09-30T22:48:53.286Z`; o evento
informa uma hora antes (capturado em 30/09/2026, API em `PORT=3001`). Nada é
gravado.

```bash
curl -s -X POST http://localhost:3001/api/events   -H 'Content-Type: application/json'   -d '{"ideaId": 151, "eventType": "IDEA_APPROVED", "occurredAt": "2026-09-30T21:48:53.286Z"}'
```

```json
{
  "statusCode": 422,
  "error": "Unprocessable Entity",
  "code": "EVENT_BEFORE_STAGE",
  "message": "A data do evento (occurredAt) não pode ser anterior à data da etapa correspondente da ideia.",
  "details": {
    "ideaId": 151,
    "eventType": "IDEA_APPROVED",
    "stageDate": "2026-09-30T22:48:53.286Z"
  },
  "path": "/api/events",
  "timestamp": "2026-09-30T22:48:53.395Z"
}
```

### Ideia inexistente — 404

```bash
curl -s -X POST http://localhost:3000/api/events \
  -H 'Content-Type: application/json' \
  -d '{"ideaId":999999,"eventType":"IDEA_SUBMITTED"}'
```

```json
{
  "statusCode": 404,
  "error": "Not Found",
  "code": "IDEA_NOT_FOUND",
  "message": "Ideia não encontrada.",
  "details": {
    "ideaId": 999999
  },
  "path": "/api/events",
  "timestamp": "2026-09-29T20:41:04.855Z"
}
```
