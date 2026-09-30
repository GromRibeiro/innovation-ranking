# Recálculo do agregado (`scores:recalculate`)

Reconstrói `user_monthly_scores` a partir do ledger `score_events` (fonte da
verdade). Útil depois de uma correção manual no banco, de uma importação ou para
conferir se o agregado continua íntegro.

```bash
cd backend
npm run scores:recalculate                     # compila e aplica
npm run scores:recalculate -- --dry-run        # só compara, não grava
npm run scores:recalculate -- --dry-run --json # resumo completo em JSON
# no container (imagem já compilada):
docker exec innovation-backend node dist/cli/recalculate-scores.js --dry-run
```

Como funciona (`RecalculationService`):
1. abre **uma transação** (timeout de 120 s) e trava o agregado com
   `LOCK TABLE user_monthly_scores IN EXCLUSIVE MODE` (leituras continuam;
   gravações de novos eventos esperam o fim, e então somam sobre o agregado já
   reconstruído, sem perda);
2. soma o ledger por `(user_id, ano, mês)` com o mês em **UTC**
   (`occurred_at AT TIME ZONE 'UTC'`);
3. compara com o agregado atual (função pura `findDivergences`, mesma regra de
   `backend/prisma/sql/check-ledger-vs-aggregate.sql`: valores diferentes e linhas
   que só existem de um lado);
4. sem `--dry-run`: `DELETE` de todo o agregado + `INSERT ... SELECT ... GROUP BY`
   a partir do ledger, na mesma transação. `UPDATE/DELETE` no agregado é
   permitido; o ledger **nunca** é alterado.

Qualquer erro reverte tudo (exit code 1, "nenhuma alteração foi gravada").
Argumento desconhecido → exit code 1. A saída tem apenas ids e números (sem
nomes/e-mails).

## Execução real

Divergências criadas de propósito no agregado de desenvolvimento (o agregado
pode ser alterado; o ledger não):

```bash
docker exec innovation-db psql -U innovation -d innovation_ranking \
  -c "UPDATE user_monthly_scores SET total_points = total_points + 15 WHERE user_id = 6 AND year = 2026 AND month = 8" \
  -c "DELETE FROM user_monthly_scores WHERE user_id = 4 AND year = 2026 AND month = 6"
```

### Dry run: detecta sem gravar (exit 0)

```text
$ node dist/cli/recalculate-scores.js --dry-run
Recálculo de user_monthly_scores (DRY RUN: nada foi gravado)
Ledger: 279 eventos, 11145 pontos
Agregado antes: 131 linhas, 10960 pontos
Agregado esperado: 132 linhas, 11145 pontos
Divergências encontradas: 2
  user 4 2026-06: ledger=200 agregado=—
  user 6 2026-08: ledger=230 agregado=245
```

### Aplicação: reconstrói (exit 0)

```text
$ node dist/cli/recalculate-scores.js
Recálculo de user_monthly_scores concluído (transação confirmada)
Ledger: 279 eventos, 11145 pontos
Agregado antes: 131 linhas, 10960 pontos
Agregado depois: 132 linhas, 11145 pontos
Divergências encontradas: 2
  user 4 2026-06: ledger=200 agregado=—
  user 6 2026-08: ledger=230 agregado=245
```

### Conferência após a reconstrução (JSON)

```text
$ node dist/cli/recalculate-scores.js --dry-run --json
{
  "dryRun": true,
  "startedAt": "2026-09-29T21:17:17.880Z",
  "finishedAt": "2026-09-29T21:17:17.995Z",
  "ledger": {
    "events": 279,
    "points": 11145
  },
  "aggregateBefore": {
    "rows": 132,
    "points": 11145
  },
  "aggregateAfter": {
    "rows": 132,
    "points": 11145
  },
  "divergences": {
    "count": 0,
    "items": []
  }
}
```

### Argumento inválido (exit 1)

```text
$ node dist/cli/recalculate-scores.js --force
Argumento(s) desconhecido(s): --force. Use --dry-run e/ou --json.
```

Até 20 divergências são listadas no modo texto (o restante é resumido com
"... e mais N (use --json)").
