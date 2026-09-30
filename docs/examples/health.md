# Health

`GET /health` (fora do prefixo `/api`). Executa `SELECT 1` no banco.
Sem autenticação.

## Banco disponível — 200

```bash
curl -s http://localhost:3000/health
```

```json
{
  "status": "ok",
  "checks": {
    "database": "up"
  },
  "timestamp": "2026-09-29T20:40:56.459Z"
}
```

## Banco indisponível — 503

Mesmo formato padrão de erro da API, com o relatório em `details`
(exemplo construído a partir do teste unitário do controller; não capturado no
smoke test porque exigiria derrubar o banco).

```json
{
  "statusCode": 503,
  "error": "Service Unavailable",
  "code": "DATABASE_UNAVAILABLE",
  "message": "Serviço indisponível: banco de dados não respondeu.",
  "details": {
    "status": "error",
    "checks": { "database": "down" },
    "timestamp": "2026-09-29T20:40:56.459Z"
  },
  "path": "/health",
  "timestamp": "2026-09-29T20:40:56.470Z"
}
```
