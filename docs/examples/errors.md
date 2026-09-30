# Formato padrão de erro

Toda resposta de erro da API (inclusive rotas inexistentes e erros do banco)
segue o mesmo formato, produzido pelo `AllExceptionsFilter` global:

```ts
{
  statusCode: number;   // status HTTP
  error: string;        // frase do status ("Bad Request", "Not Found"...)
  code: string;         // código estável para o frontend (ex.: INVALID_STATUS_TRANSITION)
  message: string;      // mensagem legível, em pt-BR
  details?: unknown;    // contexto opcional (campos inválidos, ids, constraint)
  path: string;         // rota, SEM query string (pode conter dados pessoais)
  timestamp: string;    // ISO 8601 (UTC)
}
```

Nunca são devolvidos stack trace, SQL ou valores de linhas do Postgres. Erros
5xx são logados no servidor (JSON, com stack) e o cliente recebe só
`"Erro interno do servidor."` ou `"Erro interno ao acessar o banco de dados."`.

| Origem | Status | `code` |
|---|---|---|
| Validação do body (class-validator) | 400 | `VALIDATION_ERROR` (`details` = campos) |
| Id de rota inválido | 400 | `INVALID_ID` |
| Transição de status inválida | 400 | `INVALID_STATUS_TRANSITION` |
| Filtro de período do ranking incoerente | 400 | `INCOMPLETE_PERIOD_FILTER`, `INVALID_PERIOD_FILTER` |
| Tipo de evento inválido na rota de pesos | 400 | `INVALID_EVENT_TYPE` |
| Filtros de auditoria incoerentes | 400 | `TARGET_TYPE_REQUIRED`, `INVALID_DATE_RANGE` |
| Justificativa inválida no caso de uso (defesa além do DTO; também ADMIN sem `justification` em `PATCH /api/ideas/:id/status`) | 400 | `INVALID_JUSTIFICATION` |
| Sem token / token inválido / expirado | 401 | `AUTHENTICATION_REQUIRED`, `INVALID_TOKEN`, `TOKEN_EXPIRED` |
| Login com usuário inexistente | 401 | `INVALID_CREDENTIALS` |
| Rota de admin com papel USER | 403 | `FORBIDDEN_ROLE` |
| Histórico de outro usuário (papel USER) | 403 | `FORBIDDEN_HISTORY` |
| Status de ideia de outro autor (papel USER) | 403 | `FORBIDDEN_IDEA` |
| Autor avança a própria ideia com `IDEA_SELF_REVIEW=false` | 403 | `SELF_REVIEW_DISABLED` |
| JSON malformado | 400 | `BAD_REQUEST` |
| Recurso da rota inexistente | 404 | `IDEA_NOT_FOUND`, `USER_NOT_FOUND`, `SCORE_EVENT_NOT_FOUND`, `SCORING_RULE_NOT_FOUND`, `RECORD_NOT_FOUND` (P2025) |
| Rota inexistente | 404 | `NOT_FOUND` |
| Alteração concorrente de status | 409 | `IDEA_STATUS_CONFLICT` |
| P2002 em `score_events_idea_id_event_type_auto_key` | 409 | `DUPLICATE_SCORE_EVENT` |
| Estorno duplo (checagem prévia no caso de uso ou P2002 em `score_events_reversed_event_id_key` numa corrida) | 409 | `EVENT_ALREADY_REVERSED` |
| Outro P2002 | 409 | `UNIQUE_CONSTRAINT_VIOLATION` |
| Payload acima do limite do body-parser | 413 | `PAYLOAD_TOO_LARGE` |
| Regra de negócio (autor inexistente, ADMIN enviando ideia, evento não aplicável, data futura ou anterior à etapa) | 422 | `AUTHOR_NOT_FOUND`, `ADMIN_NOT_SCORABLE`, `EVENT_NOT_APPLICABLE`, `EVENT_IN_FUTURE`, `EVENT_BEFORE_STAGE` |
| Regra de negócio da área admin | 422 | `CANNOT_REVERSE_REVERSAL`, `ADMIN_NOT_SCORABLE`, `INVALID_ADJUSTMENT_POINTS`, `ADJUSTMENT_OUT_OF_RANGE`, `INVALID_RULE_POINTS` |
| P2003 (FK) | 422 | `FOREIGN_KEY_VIOLATION` |
| CHECK (23514) / trigger de validação | 422 | `INTEGRITY_RULE_VIOLATION` (`details.constraint`) |
| Trigger de imutabilidade do ledger (23001) | 422 | `IMMUTABLE_RECORD` |
| Regra de pontuação ausente/inválida | 500 | `SCORING_RULE_NOT_CONFIGURED`, `SCORING_RULE_INVALID` |
| Banco indisponível em /health | 503 | `DATABASE_UNAVAILABLE` |
| Qualquer outro erro | 500 | `INTERNAL_ERROR` / `DATABASE_ERROR` |

## Validação do body — 400 (real)

Com token válido (sem token, o `JwtAuthGuard` responde 401 antes da validação).

```bash
curl -s -X POST http://localhost:3000/api/ideas \
  -H "Authorization: Bearer $USER_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"authorId":"5","title":"x","status":"IMPLEMENTED"}'
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "VALIDATION_ERROR",
  "message": "Dados de entrada inválidos.",
  "details": [
    { "field": "authorId", "messages": ["O campo authorId não é permitido."] },
    { "field": "status", "messages": ["O campo status não é permitido."] },
    { "field": "title", "messages": ["title deve ter entre 3 e 200 caracteres."] },
    {
      "field": "description",
      "messages": [
        "description deve ter entre 10 e 5000 caracteres.",
        "description deve ser um texto."
      ]
    }
  ],
  "path": "/api/ideas",
  "timestamp": "2026-09-29T22:33:36.770Z"
}
```

## JSON malformado — 400 (real)

```bash
curl -s -X POST http://localhost:3000/api/events \
  -H 'Content-Type: application/json' -d '{"ideaId":'
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "BAD_REQUEST",
  "message": "Unexpected end of JSON input",
  "path": "/api/events",
  "timestamp": "2026-09-29T20:41:05.317Z"
}
```

## Payload grande — 413 (real)

```bash
curl -s -X POST http://localhost:3000/api/ideas \
  -H 'Content-Type: application/json' --data-binary @payload-200kb.json
```

```json
{
  "statusCode": 413,
  "error": "Payload Too Large",
  "code": "PAYLOAD_TOO_LARGE",
  "message": "Requisição inválida.",
  "path": "/api/ideas",
  "timestamp": "2026-09-29T20:42:37.430Z"
}
```

## Rota inexistente — 404 (real)

```bash
curl -s http://localhost:3000/api/nope
```

```json
{
  "statusCode": 404,
  "error": "Not Found",
  "code": "NOT_FOUND",
  "message": "Cannot GET /api/nope",
  "path": "/api/nope",
  "timestamp": "2026-09-29T20:41:05.801Z"
}
```

## Autenticação, autorização e conflito (reais)

Tokens obtidos em `POST /api/auth/login` (ver `auth.md`).

### Sem token — 401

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

### Token inválido — 401

```bash
curl -s 'http://localhost:3000/api/admin/scoring-rules' \
  -H "Authorization: Bearer $USER_TOKEN"
```

```json
{
  "statusCode": 401,
  "error": "Unauthorized",
  "code": "INVALID_TOKEN",
  "message": "Token inválido.",
  "path": "/api/admin/scoring-rules",
  "timestamp": "2026-09-29T21:18:53.121Z"
}
```

### Papel insuficiente — 403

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

### Histórico de outro usuário — 403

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

### Estorno duplo — 409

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

## Logs estruturados

Com `ConsoleLogger({ json: true })` cada linha é um JSON. Eventos de negócio
levam apenas ids (sem nome, e-mail, título ou descrição). Trecho real do smoke
test:

```json
{"level":"log","pid":26932,"timestamp":1790714456925,"message":{"event":"idea.created","ideaId":158,"authorId":5,"status":"SUBMITTED"},"context":"IdeasService"}
{"level":"log","pid":26932,"timestamp":1790714456926,"message":{"event":"score_event.recorded","source":"idea_created","scoreEventId":291,"ideaId":158,"userId":5,"eventType":"IDEA_SUBMITTED","points":10},"context":"EventsService"}
{"level":"log","pid":26932,"timestamp":1790714457530,"message":{"event":"idea.status_changed","ideaId":158,"authorId":5,"from":"SUBMITTED","to":"APPROVED_FOR_EVALUATION","changedBy":5},"context":"IdeasService"}
{"level":"log","pid":25324,"timestamp":1790713818591,"message":{"event":"score_event.duplicate_ignored","source":"events_endpoint","scoreEventId":283,"ideaId":153,"userId":5,"eventType":"IDEA_IMPLEMENTED","points":200},"context":"EventsService"}
```
