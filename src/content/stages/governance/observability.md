id: observability
title: Data observability: freshness, volume & anomalies
level: intermediate
summary: Monitor pipelines with SQL: freshness, row-count anomalies, null rates and duplicate detection.
keywords: observability monitoring freshness volume anomaly null rate schema drift alerts z-score data downtime

## explain
**Data observability** means knowing, automatically, whether your data is healthy. The five common pillars:

1. **Freshness**: how old is the latest data? (`now() - max(loaded_at)`).
2. **Volume**: are row counts within the normal range?
3. **Distribution**: null rates, value ranges and category proportions stable?
4. **Schema**: did columns appear, vanish or change type?
5. **Lineage**: which upstream failure affects which downstream assets?

Monitors are mostly SQL queries run on a schedule; thresholds can be fixed or **statistical** (compare today to the recent mean and standard deviation, a z-score). Alerts must be **actionable** (owner, failing table, last good run, runbook) to avoid alert fatigue. Tools: Monte Carlo, Soda, Great Expectations, dbt source freshness, Elementary.

## analogy
Smoke detectors for data: you do not watch the stove all day; you get a signal when something is wrong, and the signal says which room.

## realWorld
An upstream job silently stops: freshness monitors page the owner before the CFO notices a stale dashboard.

## takeaways
- Monitor freshness, volume, distribution and schema.
- Use statistical thresholds for volatile metrics.
- Alerts need an owner and context.
- Most monitors are simple scheduled SQL.

## example: Freshness
```sql
CREATE TEMP TABLE loads (table_name text, loaded_at timestamp);
INSERT INTO loads VALUES ('orders', now() - interval '2 hours'), ('customers', now() - interval '3 days');
SELECT table_name,
       now() - loaded_at > interval '24 hours' AS is_stale
FROM loads ORDER BY table_name;
```
`customers` has not loaded for three days, so it is flagged.

## example: Volume anomaly against recent history
```sql
WITH daily AS (
  SELECT d::date AS day, 100 + (CASE WHEN d::date = '2024-06-10' THEN -80 ELSE 0 END) AS n
  FROM generate_series('2024-06-01'::date, '2024-06-10'::date, interval '1 day') d
), stats AS (
  SELECT avg(n) FILTER (WHERE day < '2024-06-10') AS mean,
         stddev_samp(n) FILTER (WHERE day < '2024-06-10') AS sd FROM daily
)
SELECT d.day::text, d.n, s.mean, (d.n - s.mean) < -20 AS dropped_a_lot
FROM daily d, stats s WHERE d.day = '2024-06-10';
```
The last day has far fewer rows than the history, so a drop alert fires. (Real monitors use a z-score on a longer window.)

## example: Null rate and duplicates
```sql
CREATE TEMP TABLE t (id int, email text);
INSERT INTO t VALUES (1, 'a@x'), (2, NULL), (2, 'b@x'), (3, NULL);
SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE email IS NULL) / COUNT(*), 1) AS null_pct,
       COUNT(*) - COUNT(DISTINCT id) AS duplicate_ids
FROM t;
```
Two simple health metrics: half the emails are missing, and one id appears twice.

## challenge: easy ordered
For `orders`, return the latest `order_date` as `latest` and the number of orders as `n`.

### solution
```sql
SELECT MAX(order_date) AS latest, COUNT(*) AS n FROM orders;
```

## challenge: medium ordered
Return the null percentage (rounded to 1 decimal) of each of `city` and `country` in `customers`, as `city_null_pct`, `country_null_pct` (one row).

### solution
```sql
SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE city IS NULL) / COUNT(*), 1) AS city_null_pct,
       ROUND(100.0 * COUNT(*) FILTER (WHERE country IS NULL) / COUNT(*), 1) AS country_null_pct
FROM customers;
```

## quiz
### Which metric tells you a job silently stopped?
- [ ] Null rate
- [x] Freshness
- [ ] Schema
- [ ] Distribution
> The newest timestamp stops advancing.

### Why statistical thresholds?
- [ ] They are simpler
- [x] Normal volume varies by day, so a fixed number gives false alarms
- [ ] They replace tests
- [ ] They are required
> Compare to the metric's own history.

## mistake: Alert fatigue
Too many alerts get ignored. Alert only on actionable problems with an owner.

## mistake: Monitoring only the final table
The break happened upstream. Monitor each layer.

## study
- Write freshness and volume monitors for your three most important tables.
- Add dbt source freshness checks to a project.

## resources
- [dbt source freshness](https://docs.getdbt.com/docs/deploy/source-freshness) — official
- [Soda docs](https://docs.soda.io/) — checks as code
