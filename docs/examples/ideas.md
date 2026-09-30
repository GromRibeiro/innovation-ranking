# Ideias (ciclo de vida + pontuação automática)

Respostas reais capturadas contra o seed determinístico (29/09/2026; as
seções de permissão, `allowedTransitions` e justificativa do ADMIN em
30/09/2026). Todas com a API em `PORT=3001`, **sem** `AI_API_KEY` (provider
heurístico); as de `IDEA_SELF_REVIEW=false` com a API reiniciada com a flag
desligada.

**Todas as rotas exigem JWT** (`Authorization: Bearer <token>`; sem token →
**401** `AUTHENTICATION_REQUIRED`). Tokens: ver `auth.md` (`$USER_TOKEN` = usuário
5, `$OTHER_TOKEN` = usuário 6, `$ADMIN_TOKEN` = usuário 31).

| Método | Rota | Body | Sucesso |
|---|---|---|---|
| GET | `/api/ideas/mine` | — | 200 lista das ideias do usuário do token (com `allowedTransitions`) |
| POST | `/api/ideas` | `{ title, description }` | 201 `{ idea, scoreEvent }` (ADMIN → 422) |
| PATCH | `/api/ideas/:id/status` | `{ status, justification? }` | 200 `{ idea, scoreEvent }` |

Autoria e permissão:
- o **autor é sempre o usuário do token**. O body não aceita `authorId`
  (campo extra → **400** `VALIDATION_ERROR`);
- **ADMIN não envia ideias**: `POST /api/ideas` com token de ADMIN →
  **422** `ADMIN_NOT_SCORABLE` (administradores não participam do ranking,
  mesma regra do ajuste manual);
- `PATCH /:id/status` depende de quem pede e da variável `IDEA_SELF_REVIEW`:

| Quem pede | `IDEA_SELF_REVIEW` | Resultado |
|---|---|---|
| ADMIN (qualquer ideia) | qualquer | `justification` **obrigatória** (10–1000 caracteres após trim). Ausente → **400** `INVALID_JUSTIFICATION`; curta/longa → **400** `VALIDATION_ERROR` (campo `justification`). Com justificativa válida: 200 e registro em `audit_logs` (`IDEA_STATUS_CHANGE`, alvo `IDEA`, payload `{ from, to, authorId, scoreEventId }`, ator = admin do token) **na mesma transação** da mudança de status + evento + agregado. Nada é gravado se a justificativa falhar. |
| Autor (USER) | `true` (demo) | **Simulação do fluxo de avaliação**: pode aprovar/implementar/rejeitar a própria ideia. `justification` é opcional e **ignorada** (não há auditoria para o próprio autor); se enviada, precisa ser válida (senão 400 `VALIDATION_ERROR`). |
| Autor (USER) | `false` (padrão no código) | **403** `SELF_REVIEW_DISABLED` |
| Outro USER | qualquer | **403** `FORBIDDEN_IDEA` (checado depois da existência: ideia inexistente → 404) |

  `IDEA_SELF_REVIEW` ausente/vazia/inválida = `false` (seguro por padrão). O
  `.env.example` da demo usa `true`. **Em produção**, aprovar/implementar/
  rejeitar é restrito a avaliadores (ADMIN), nunca ao próprio autor;
- `POST /api/events` continua **público** como endpoint simulado de ações
  (ver `events.md`).

Ciclo: `SUBMITTED → APPROVED_FOR_EVALUATION → IMPLEMENTED`;
`SUBMITTED | APPROVED_FOR_EVALUATION → REJECTED`. Qualquer outra transição é 400.
Cada etapa pontuável grava o evento no ledger (para o **autor**, mesmo quando
quem avança é o ADMIN) e atualiza o agregado mensal **na mesma transação** da
ideia. `points` é o snapshot do peso vigente em `scoring_rules`. `REJECTED` não
gera pontos (`scoreEvent: null`).

## Classificação por IA (assíncrona)

Toda ideia recebe **categoria** e **resumo de uma linha** gerados por IA, fora
do ciclo da requisição:

1. `POST /api/ideas` grava a ideia + `IDEA_SUBMITTED` na transação e responde
   **201 imediatamente** com `aiStatus: "PENDING"` (campos de IA nulos). A IA
   **não** faz parte da transação: nenhuma falha de IA derruba a criação.
2. Após o commit, a ideia entra numa fila em memória (concorrência 2). O
   provider recebe **somente título e descrição** (e-mail, telefone, CPF e CNPJ
   mascarados antes do envio ao LLM) — nunca autor, id, nome, e-mail ou
   departamento.
3. O resultado é gravado num único UPDATE:
   - `COMPLETED`: `category`, `summary` (1 linha, ≤ 280), `aiProvider`
     (`claude` ou `heuristic`) e `aiProcessedAt`;
   - `FAILED` (falha até do heurístico, improvável): `category`/`summary`
     nulos, `aiProcessedAt` preenchido, `aiProvider` = último tentado.
4. No boot, até `AI_REPROCESS_LIMIT` (padrão 50) ideias ainda `PENDING` são
   reenfileiradas (ex.: fila perdida num reinício).

Provider: sem `AI_API_KEY` → **heurístico** (palavras-chave + template, sem
rede); com chave → **Claude com fallback heurístico** (timeout, rate limit,
erro, recusa ou saída inválida → heurístico, gravado como
`aiProvider: "heuristic"`). Os exemplos abaixo foram capturados **sem chave**.

| Campo | Tipo | Valores |
|---|---|---|
| `category` | string \| null | `PROCESS`, `PRODUCT`, `COST`, `SUSTAINABILITY`, `OTHER` (rótulos pt-BR na UI: Processo, Produto, Custo, Sustentabilidade, Outro); null enquanto PENDING ou se FAILED |
| `summary` | string \| null | uma linha, ≤ 280 caracteres |
| `aiStatus` | string | `PENDING`, `COMPLETED`, `FAILED` |
| `aiProvider` | string \| null | `claude` ou `heuristic`; null enquanto PENDING |
| `aiProcessedAt` | string ISO \| null | momento da classificação (ou da falha) |

Para a UI: `PENDING` = "classificando…" (refazer o GET depois de alguns
segundos); `FAILED` = sem categoria (não há retry automático fora do boot).

## GET /api/ideas/mine — ideias do usuário autenticado — 200

- ordem: mais recentes primeiro (`submittedAt DESC, id DESC`); sem paginação;
- `points`: soma dos eventos da ideia no ledger (10/50/200 conforme as etapas,
  com estornos ligados à ideia já descontados); 0 se não houver eventos;
- `allowedTransitions: IdeaStatus[]` (**calculado no servidor**; o frontend
  não duplica a regra): status para os quais **este usuário** pode mover a
  ideia agora pelo `PATCH`. Regras:
  - `IDEA_SELF_REVIEW=true` e usuário USER → transições do ciclo a partir do
    status atual: `SUBMITTED` → `["APPROVED_FOR_EVALUATION","REJECTED"]`;
    `APPROVED_FOR_EVALUATION` → `["IMPLEMENTED","REJECTED"]`;
    `IMPLEMENTED`/`REJECTED` → `[]` (status final);
  - `IDEA_SELF_REVIEW=false` → sempre `[]` (só ADMIN avança, pelo PATCH com
    justificativa);
  - ADMIN → sempre `[]` (admin não tem ideias próprias; avalia as dos outros).
  A ordem do array é estável (avanço primeiro, `REJECTED` por último);
- campos de IA: ver tabela acima;
- lista vazia `[]` quando o usuário não tem ideias (ex.: ADMIN).

Tipo (TypeScript) consumido pelo frontend:

```ts
type IdeaStatus = 'SUBMITTED' | 'APPROVED_FOR_EVALUATION' | 'IMPLEMENTED' | 'REJECTED';
interface MyIdea {
  id: number;
  title: string;
  description: string;
  status: IdeaStatus;
  submittedAt: string;          // ISO
  approvedAt: string | null;
  implementedAt: string | null;
  rejectedAt: string | null;
  category: 'PROCESS' | 'PRODUCT' | 'COST' | 'SUSTAINABILITY' | 'OTHER' | null;
  summary: string | null;
  aiStatus: 'PENDING' | 'COMPLETED' | 'FAILED';
  aiProvider: string | null;
  aiProcessedAt: string | null;
  points: number;
  allowedTransitions: IdeaStatus[];
}
```

```bash
curl -s http://localhost:3001/api/ideas/mine -H "Authorization: Bearer $USER_TOKEN"
```

Resposta real com `IDEA_SELF_REVIEW=true` (usuário 5; trecho: a ideia criada
~1 s antes pelo `POST` abaixo, uma aprovada e uma rejeitada do seed):

```json
[
  {
    "id": 151,
    "title": "Checklist digital de segurança",
    "description": "Substituir o checklist em papel por formulário no celular com fotos.",
    "status": "SUBMITTED",
    "submittedAt": "2026-09-30T22:48:52.435Z",
    "approvedAt": null,
    "implementedAt": null,
    "rejectedAt": null,
    "category": "OTHER",
    "summary": "Iniciativa interna: checklist digital de segurança.",
    "aiStatus": "COMPLETED",
    "aiProvider": "heuristic",
    "aiProcessedAt": "2026-09-30T22:48:52.469Z",
    "points": 10,
    "allowedTransitions": [
      "APPROVED_FOR_EVALUATION",
      "REJECTED"
    ]
  },
  {
    "id": 139,
    "title": "Criar indicadores para o atendimento ao cliente com alertas automáticos",
    "description": "Proposta para criar indicadores para o atendimento ao cliente com alertas automáticos, reduzindo retrabalho e tempo de resposta da área de Recursos Humanos.",
    "status": "APPROVED_FOR_EVALUATION",
    "submittedAt": "2026-08-30T13:44:00.000Z",
    "approvedAt": "2026-09-24T14:17:00.000Z",
    "implementedAt": null,
    "rejectedAt": null,
    "category": "PRODUCT",
    "summary": "Melhoria de produto ou serviço: criar indicadores para o atendimento ao cliente com alertas automáticos.",
    "aiStatus": "COMPLETED",
    "aiProvider": "heuristic",
    "aiProcessedAt": "2026-08-30T13:48:00.000Z",
    "points": 60,
    "allowedTransitions": [
      "IMPLEMENTED",
      "REJECTED"
    ]
  },
  {
    "id": 144,
    "title": "Reduzir o tempo do controle de estoque via RPA",
    "description": "Proposta para reduzir o tempo do controle de estoque via RPA, reduzindo retrabalho e tempo de resposta da área de Recursos Humanos.",
    "status": "REJECTED",
    "submittedAt": "2026-09-13T10:33:00.000Z",
    "approvedAt": null,
    "implementedAt": null,
    "rejectedAt": "2026-09-26T17:56:00.000Z",
    "category": "COST",
    "summary": "Redução de custos: reduzir o tempo do controle de estoque via RPA.",
    "aiStatus": "COMPLETED",
    "aiProvider": "heuristic",
    "aiProcessedAt": "2026-09-13T10:37:00.000Z",
    "points": 10,
    "allowedTransitions": []
  }
]
```

Com `IDEA_SELF_REVIEW=false` (API reiniciada com a flag desligada), a mesma
rota devolve `allowedTransitions: []` em todas as ideias (trecho):

```json
[
  {
    "id": 152,
    "status": "SUBMITTED",
    "allowedTransitions": []
  }
]
```

Ideia com classificação que falhou (usuário 18, ideia 147 do seed):

```json
[
  {
    "id": 147,
    "title": "Padronizar a emissão de propostas comerciais com painel em tempo real",
    "description": "Proposta para padronizar a emissão de propostas comerciais com painel em tempo real, reduzindo retrabalho e tempo de resposta da área de Operações.",
    "status": "SUBMITTED",
    "submittedAt": "2026-09-16T17:45:00.000Z",
    "approvedAt": null,
    "implementedAt": null,
    "rejectedAt": null,
    "category": null,
    "summary": null,
    "aiStatus": "FAILED",
    "aiProvider": "heuristic",
    "aiProcessedAt": "2026-09-16T17:47:00.000Z",
    "points": 10,
    "allowedTransitions": [
      "APPROVED_FOR_EVALUATION",
      "REJECTED"
    ]
  }
]
```

## POST /api/ideas — cria ideia (gera IDEA_SUBMITTED, 10 pts) — 201

Body (arquivo UTF-8 `idea.json` — no Git Bash do Windows, `-d` com acentos
não é enviado em UTF-8; use `--data-binary @arquivo`):
`{"title":"Checklist digital de segurança","description":"Substituir o checklist em papel por formulário no celular com fotos."}`

```bash
curl -s -X POST http://localhost:3001/api/ideas \
  -H "Authorization: Bearer $USER_TOKEN" \
  -H 'Content-Type: application/json' \
  --data-binary @idea.json
```

Resposta real — sempre `aiStatus: "PENDING"` (a classificação acontece depois):

```json
{
  "idea": {
    "id": 151,
    "authorId": 5,
    "title": "Checklist digital de segurança",
    "description": "Substituir o checklist em papel por formulário no celular com fotos.",
    "status": "SUBMITTED",
    "submittedAt": "2026-09-30T22:48:52.435Z",
    "approvedAt": null,
    "implementedAt": null,
    "rejectedAt": null,
    "createdAt": "2026-09-30T22:48:52.435Z",
    "updatedAt": "2026-09-30T22:48:52.438Z",
    "category": null,
    "summary": null,
    "aiStatus": "PENDING",
    "aiProvider": null,
    "aiProcessedAt": null
  },
  "scoreEvent": {
    "id": 277,
    "userId": 5,
    "ideaId": 151,
    "eventType": "IDEA_SUBMITTED",
    "points": 10,
    "occurredAt": "2026-09-30T22:48:52.435Z",
    "createdAt": "2026-09-30T22:48:52.452Z"
  }
}
```

Log estruturado emitido pela classificação em segundo plano (sem título,
descrição ou dados do autor):

```json
{"level":"log","message":{"event":"idea.ai_classified","ideaId":151,"provider":"heuristic","category":"COST","durationMs":5},"context":"IdeaClassificationService"}
```

Em falha: `{"event":"idea.ai_failed","ideaId":…,"provider":"claude","errorType":"AiProviderError","reason":"timeout"}`
(com Claude, o fallback é logado antes como `ai.provider_fallback`).

Validação do body: `title` 3–200 caracteres; `description` 10–5000 caracteres
(ambos com trim). Campos extras (inclusive `authorId`) são rejeitados.

## PATCH /api/ideas/:id/status — autor aprova a própria ideia (IDEA_SELF_REVIEW=true; IDEA_APPROVED, 50 pts) — 200

```bash
curl -s -X PATCH http://localhost:3001/api/ideas/151/status \
  -H "Authorization: Bearer $USER_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"APPROVED_FOR_EVALUATION"}'
```

```json
{
  "idea": {
    "id": 151,
    "authorId": 5,
    "title": "Checklist digital de segurança",
    "description": "Substituir o checklist em papel por formulário no celular com fotos.",
    "status": "APPROVED_FOR_EVALUATION",
    "submittedAt": "2026-09-30T22:48:52.435Z",
    "approvedAt": "2026-09-30T22:48:53.286Z",
    "implementedAt": null,
    "rejectedAt": null,
    "createdAt": "2026-09-30T22:48:52.435Z",
    "updatedAt": "2026-09-30T22:48:53.292Z",
    "category": "OTHER",
    "summary": "Iniciativa interna: checklist digital de segurança.",
    "aiStatus": "COMPLETED",
    "aiProvider": "heuristic",
    "aiProcessedAt": "2026-09-30T22:48:52.469Z"
  },
  "scoreEvent": {
    "id": 278,
    "userId": 5,
    "ideaId": 151,
    "eventType": "IDEA_APPROVED",
    "points": 50,
    "occurredAt": "2026-09-30T22:48:53.286Z",
    "createdAt": "2026-09-30T22:48:53.300Z"
  }
}
```

## PATCH /api/ideas/:id/status — ADMIN implementa ideia de outro usuário com justificativa (IDEA_IMPLEMENTED, 200 pts para o autor) — 200

Body (`implement.json`, UTF-8):
`{"status":"IMPLEMENTED","justification":"Implantada em produção pelo time de SSMA em 30/09."}`

```bash
curl -s -X PATCH http://localhost:3001/api/ideas/151/status \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  --data-binary @implement.json
```

```json
{
  "idea": {
    "id": 151,
    "authorId": 5,
    "title": "Checklist digital de segurança",
    "description": "Substituir o checklist em papel por formulário no celular com fotos.",
    "status": "IMPLEMENTED",
    "submittedAt": "2026-09-30T22:48:52.435Z",
    "approvedAt": "2026-09-30T22:48:53.286Z",
    "implementedAt": "2026-09-30T22:48:53.329Z",
    "rejectedAt": null,
    "createdAt": "2026-09-30T22:48:52.435Z",
    "updatedAt": "2026-09-30T22:48:53.333Z",
    "category": "OTHER",
    "summary": "Iniciativa interna: checklist digital de segurança.",
    "aiStatus": "COMPLETED",
    "aiProvider": "heuristic",
    "aiProcessedAt": "2026-09-30T22:48:52.469Z"
  },
  "scoreEvent": {
    "id": 279,
    "userId": 5,
    "ideaId": 151,
    "eventType": "IDEA_IMPLEMENTED",
    "points": 200,
    "occurredAt": "2026-09-30T22:48:53.329Z",
    "createdAt": "2026-09-30T22:48:53.341Z"
  }
}
```

Auditoria gravada na mesma transação (consultada em `GET /api/admin/audit-logs`):

```bash
curl -s "http://localhost:3001/api/admin/audit-logs?action=IDEA_STATUS_CHANGE&targetType=IDEA&targetId=151" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

```json
{
  "items": [
    {
      "id": 14,
      "action": "IDEA_STATUS_CHANGE",
      "targetType": "IDEA",
      "targetId": 151,
      "justification": "Implantada em produção pelo time de SSMA em 30/09.",
      "payload": {
        "to": "IMPLEMENTED",
        "from": "APPROVED_FOR_EVALUATION",
        "authorId": 5,
        "scoreEventId": 279
      },
      "createdAt": "2026-09-30T22:48:53.329Z",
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

`scoreEventId` é o evento gerado por esta mudança; `null` quando a transição
não pontua (`REJECTED`) ou quando o evento automático já existia (nenhum
ponto novo). `REJECTED` responde no mesmo formato, com `rejectedAt`
preenchido e `scoreEvent: null`.

Com `IDEA_SELF_REVIEW=false` o ADMIN continua avançando normalmente (resposta
real, ideia 152 → `APPROVED_FOR_EVALUATION`, `scoreEvent` para o autor):

```json
{
  "id": 281,
  "userId": 5,
  "ideaId": 152,
  "eventType": "IDEA_APPROVED",
  "points": 50,
  "occurredAt": "2026-09-30T22:49:10.563Z",
  "createdAt": "2026-09-30T22:49:10.583Z"
}
```

## Erros

### ADMIN sem justificativa — 400 (nada é gravado)

```bash
curl -s -X PATCH http://localhost:3001/api/ideas/151/status \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"IMPLEMENTED"}'
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "INVALID_JUSTIFICATION",
  "message": "A justificativa deve ter entre 10 e 1000 caracteres.",
  "details": {
    "min": 10,
    "max": 1000
  },
  "path": "/api/ideas/151/status",
  "timestamp": "2026-09-30T22:48:53.319Z"
}
```

### ADMIN com justificativa curta — 400 (validação do body)

```bash
curl -s -X PATCH http://localhost:3001/api/ideas/151/status \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"IMPLEMENTED","justification":"ok"}'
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
  "path": "/api/ideas/151/status",
  "timestamp": "2026-09-30T22:48:53.326Z"
}
```

### Autor avança a própria ideia com IDEA_SELF_REVIEW=false — 403

```bash
curl -s -X PATCH http://localhost:3001/api/ideas/152/status \
  -H "Authorization: Bearer $USER_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"APPROVED_FOR_EVALUATION"}'
```

```json
{
  "statusCode": 403,
  "error": "Forbidden",
  "code": "SELF_REVIEW_DISABLED",
  "message": "A auto-avaliação de ideias está desativada: somente um administrador pode alterar o status.",
  "details": {
    "ideaId": 152
  },
  "path": "/api/ideas/152/status",
  "timestamp": "2026-09-30T22:49:10.539Z"
}
```

### ADMIN envia ideia — 422

Body (`admin-idea.json`, UTF-8):
`{"title":"Ideia do administrador","description":"Administradores não participam do ranking."}`

```bash
curl -s -X POST http://localhost:3001/api/ideas \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  --data-binary @admin-idea.json
```

```json
{
  "statusCode": 422,
  "error": "Unprocessable Entity",
  "code": "ADMIN_NOT_SCORABLE",
  "message": "Administradores não participam do ranking e não podem enviar ideias.",
  "details": {
    "userId": 31
  },
  "path": "/api/ideas",
  "timestamp": "2026-09-30T22:48:53.385Z"
}
```

### Usuário avança ideia de outro autor — 403

```bash
curl -s -X PATCH http://localhost:3001/api/ideas/151/status \
  -H "Authorization: Bearer $OTHER_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"IMPLEMENTED"}'
```

```json
{
  "statusCode": 403,
  "error": "Forbidden",
  "code": "FORBIDDEN_IDEA",
  "message": "Você só pode alterar o status das próprias ideias.",
  "details": {
    "ideaId": 151
  },
  "path": "/api/ideas/151/status",
  "timestamp": "2026-09-30T22:48:53.316Z"
}
```

### authorId no body — 400

```bash
curl -s -X POST http://localhost:3000/api/ideas \
  -H "Authorization: Bearer $USER_TOKEN" \
  -H 'Content-Type: application/json' \
  --data-binary @idea-author.json   # {"authorId":7,"title":...,"description":...}
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "VALIDATION_ERROR",
  "message": "Dados de entrada inválidos.",
  "details": [
    {
      "field": "authorId",
      "messages": [
        "O campo authorId não é permitido."
      ]
    }
  ],
  "path": "/api/ideas",
  "timestamp": "2026-09-29T22:30:40.255Z"
}
```

### Sem token — 401 (vale para as três rotas)

```bash
curl -s http://localhost:3000/api/ideas/mine
```

```json
{
  "statusCode": 401,
  "error": "Unauthorized",
  "code": "AUTHENTICATION_REQUIRED",
  "message": "Autenticação necessária.",
  "path": "/api/ideas/mine",
  "timestamp": "2026-09-29T22:30:40.543Z"
}
```

### Transição inválida (ex.: IMPLEMENTED → REJECTED) — 400

```bash
curl -s -X PATCH http://localhost:3000/api/ideas/158/status \
  -H "Authorization: Bearer $USER_TOKEN" \
  -H 'Content-Type: application/json' -d '{"status":"REJECTED"}'
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "INVALID_STATUS_TRANSITION",
  "message": "Transição de status inválida: IMPLEMENTED → REJECTED.",
  "details": {
    "from": "IMPLEMENTED",
    "to": "REJECTED",
    "allowed": []
  },
  "path": "/api/ideas/158/status",
  "timestamp": "2026-09-29T20:40:58.402Z"
}
```

### Ideia inexistente — 404

```bash
curl -s -X PATCH http://localhost:3000/api/ideas/999999/status \
  -H "Authorization: Bearer $USER_TOKEN" \
  -H 'Content-Type: application/json' -d '{"status":"REJECTED"}'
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
  "path": "/api/ideas/999999/status",
  "timestamp": "2026-09-29T20:40:59.838Z"
}
```

### Id de rota inválido — 400

```bash
curl -s -X PATCH http://localhost:3000/api/ideas/abc/status \
  -H "Authorization: Bearer $USER_TOKEN" \
  -H 'Content-Type: application/json' -d '{"status":"REJECTED"}'
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "INVALID_ID",
  "message": "O id informado deve ser um número inteiro positivo.",
  "path": "/api/ideas/abc/status",
  "timestamp": "2026-09-29T20:41:00.265Z"
}
```

`AUTHOR_NOT_FOUND` (422) só ocorre se o usuário do token deixou de existir no
banco (o token continua válido até expirar). Erros de validação do body (400
`VALIDATION_ERROR`) estão em `errors.md`.
