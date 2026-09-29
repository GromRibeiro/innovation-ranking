-- Totais globais lado a lado: ledger x agregado (devem ser iguais).
SELECT
  (SELECT COUNT(*) FROM score_events)                         AS ledger_events,
  (SELECT COALESCE(SUM(points), 0) FROM score_events)         AS ledger_points,
  (SELECT COUNT(*) FROM user_monthly_scores)                  AS aggregate_rows,
  (SELECT COALESCE(SUM(total_points), 0) FROM user_monthly_scores) AS aggregate_points,
  (SELECT COUNT(DISTINCT (user_id,
          EXTRACT(YEAR  FROM occurred_at AT TIME ZONE 'UTC'),
          EXTRACT(MONTH FROM occurred_at AT TIME ZONE 'UTC')))
     FROM score_events)                                       AS ledger_user_months;
