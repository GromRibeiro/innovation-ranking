-- Conferência ledger x agregado.
-- Soma score_events por (usuário, ano, mês) em UTC e compara com
-- user_monthly_scores. Qualquer linha retornada é uma divergência
-- (inclusive linhas do agregado sem eventos e vice-versa).
-- ESPERADO: 0 linhas.
--
-- Uso: docker exec -i innovation-db psql -U innovation -d innovation_ranking < backend/prisma/sql/check-ledger-vs-aggregate.sql
SELECT
  COALESCE(e.user_id, m.user_id) AS user_id,
  COALESCE(e.year, m.year)       AS year,
  COALESCE(e.month, m.month)     AS month,
  e.total                        AS ledger_points,
  m.total_points                 AS aggregate_points
FROM (
  SELECT
    user_id,
    EXTRACT(YEAR  FROM occurred_at AT TIME ZONE 'UTC')::int AS year,
    EXTRACT(MONTH FROM occurred_at AT TIME ZONE 'UTC')::int AS month,
    SUM(points)::int AS total
  FROM score_events
  GROUP BY 1, 2, 3
) e
FULL OUTER JOIN user_monthly_scores m
  ON m.user_id = e.user_id
 AND m.year    = e.year
 AND m.month   = e.month
WHERE e.total IS DISTINCT FROM m.total_points
ORDER BY 1, 2, 3;
