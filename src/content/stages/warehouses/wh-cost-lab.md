id: wh-cost-lab
title: Warehouse cost estimation workshop
level: advanced
keywords: warehouse cost estimation bytes scanned per tb on demand capacity slots credits partition pruning clustering column pruning query log top queries materialized view auto suspend idle break even finops
summary: Estimate what a query costs before running it: bytes scanned, pruning, query-log analysis, break-even between pricing models and idle compute.

## explain
The earlier cost lesson showed *techniques* (pruning, pre-aggregation, incremental models). Here you practise the **arithmetic** a data engineer uses to decide which technique is worth doing, and to defend the decision with numbers.

> **About prices.** Every number below is **illustrative** (for example "$6 per TB scanned" or "$3 per compute hour"). Real prices depend on the vendor, edition, region and contract and change over time, so always plug in your own price list. The method is what transfers.

### Two pricing shapes
1. **Pay per data scanned** (on-demand query pricing, e.g. BigQuery on-demand, Athena): `cost = TB scanned × price per TB`. Only bytes matter; query time does not.
2. **Pay for compute time** (virtual warehouses, clusters, slots/capacity, e.g. Snowflake, Redshift, Databricks SQL): `cost = compute hours × price per hour × size factor`, billed while the compute is running, **even if idle**. Bigger sizes cost proportionally more per hour but can finish sooner.
Storage is billed separately in both (cheap per TB per month compared with compute).

### Estimating bytes scanned
- **Columnar storage reads only the columns you reference**, so `SELECT *` over a 40-column table can scan ten or more times what three columns need.
- Bytes scanned ≈ `rows read × average bytes per referenced column` (before compression; compressed storage often makes the billed size smaller, so treat your estimate as an upper bound).
- **Partition pruning** (filtering on the partition column, such as the event date) reads only the matching partitions. **Clustering/sorting** shrinks the scan further inside a partition.
- A filter on a non-partition column does **not** reduce what is scanned in a pay-per-scan system (the rows are read, then filtered).

### The cost levers, in the order they usually pay off
1. Stop scanning what you do not need: select needed columns, prune partitions, add clustering.
2. **Pre-aggregate** or materialize results that many queries share.
3. Make heavy models **incremental** (process new partitions only).
4. **Right-size and auto-suspend** compute; schedule heavy jobs together so compute is busy while on.
5. Look for **repeated expensive queries** in the query log. A handful of queries usually cause most of the bill.
6. Only then consider commitments or capacity pricing.

### Decision arithmetic
- **Break-even between models**: if flat capacity costs `F` per month and on-demand costs `P` per TB, capacity wins above `F / P` TB scanned per month, *if* the capacity can actually run those queries.
- **Savings from a materialized table** = (queries per day × bytes saved per query × days × price) − the cost of refreshing it.
- **Idle waste** = compute minutes billed but not running queries. Auto-suspend and minimum billing intervals decide how much.

## analogy
Cost estimation is **reading the taxi meter before you get in**: the fare depends on distance (bytes scanned) or on how long the cab waits for you (compute time). You cannot change the traffic, but you can choose a shorter route (pruning), share a ride (materialization), or stop paying for a taxi that sits idle outside your house (auto-suspend).

## realWorld
A finance dashboard refreshed every five minutes scans a 3 TB table each time. The query log shows it is 60% of the monthly bill. Selecting four columns instead of `*`, filtering on the partition date, and reading a daily pre-aggregated table cuts its scan by more than 99%. The engineer proves it first with arithmetic like the examples below, then confirms with the warehouse's dry-run or query profile.

## takeaways
- Know which pricing shape you have: per byte scanned or per compute time.
- Columnar scans cost by the columns you name; partition filters cut rows scanned, other filters do not (in pay-per-scan systems).
- Estimate first: rows × bytes per column × price, then verify with a dry run or the query profile.
- A few queries usually dominate the bill; rank the query log by total cost and fix the top ones.
- Compute billed while idle is pure waste: suspend it, right-size it, batch the work.

## example: Measure column widths, then estimate a scan
```sql
CREATE TEMP TABLE sample AS
SELECT g AS id,
       (g % 20000)::int AS customer_id,
       timestamp '2024-01-01' + (g || ' seconds')::interval AS event_time,
       (ARRAY['view','click','buy'])[1 + g % 3] AS kind,
       md5(g::text) AS payload
FROM generate_series(1, 20000) g;

SELECT ROUND(AVG(pg_column_size(id)))          AS id_bytes,
       ROUND(AVG(pg_column_size(customer_id))) AS customer_bytes,
       ROUND(AVG(pg_column_size(event_time)))  AS time_bytes,
       ROUND(AVG(pg_column_size(kind)))        AS kind_bytes,
       ROUND(AVG(pg_column_size(payload)))     AS payload_bytes
FROM sample;
```
Measure a sample instead of guessing: the wide `payload` column is several times the size of the others. If the real table has 5 billion rows, selecting only `id` and `kind` avoids reading `payload` entirely.

## example: Cost of SELECT * vs two columns
```sql
WITH t(rows_total, id_b, kind_b, time_b, customer_b, payload_b, price_per_tb) AS (
  VALUES (5e9::numeric, 8, 8, 8, 4, 36, 6.0::numeric)
)
SELECT ROUND(rows_total * (id_b + kind_b + time_b + customer_b + payload_b) / 1e12, 2) AS tb_select_star,
       ROUND(rows_total * (id_b + kind_b) / 1e12, 3)                                   AS tb_two_columns,
       ROUND(rows_total * (id_b + kind_b + time_b + customer_b + payload_b) / 1e12 * price_per_tb, 2) AS usd_select_star,
       ROUND(rows_total * (id_b + kind_b) / 1e12 * price_per_tb, 2)                    AS usd_two_columns
FROM t;
```
At the illustrative $6/TB, the same question costs about $1.92 with `SELECT *` and about $0.48 with two columns. Run it 200 times a day and the difference is real money.

## example: Partition pruning on a daily-partitioned table
```sql
WITH t(days, gb_per_day, days_queried, price_per_tb) AS (VALUES (365, 2.0::numeric, 7, 6.0::numeric))
SELECT days * gb_per_day / 1000 AS tb_full_scan,
       days_queried * gb_per_day / 1000 AS tb_pruned,
       ROUND(100.0 * (1 - days_queried::numeric / days), 1) AS pct_saved,
       ROUND(days * gb_per_day / 1000 * price_per_tb, 2) AS usd_full,
       ROUND(days_queried * gb_per_day / 1000 * price_per_tb, 3) AS usd_pruned
FROM t;
```
Filtering the last 7 of 365 daily partitions scans 1.9% of the data. If the filter were `WHERE DATE(event_time) = ...` on a partition column wrapped in a function, many engines could **not** prune, which is why you should check the query's dry-run bytes.

## example: Rank a query log by total monthly cost
```sql
CREATE TEMP TABLE query_log (query_id text, owner text, gb_scanned numeric, runs_per_day int);
INSERT INTO query_log VALUES
  ('dash_revenue', 'bi',   900, 288), ('adhoc_explore', 'ana', 150, 20), ('etl_orders', 'de', 400, 24),
  ('dash_ops',     'bi',   120, 288), ('ml_features',   'ds',  600, 4),  ('export_csv',  'ana', 80, 2);

SELECT query_id,
       ROUND(gb_scanned * runs_per_day * 30 / 1000 * 6.0, 0) AS monthly_usd,
       ROUND(100.0 * SUM(gb_scanned * runs_per_day) OVER (ORDER BY gb_scanned * runs_per_day DESC)
             / SUM(gb_scanned * runs_per_day) OVER (), 1) AS cumulative_pct
FROM query_log
ORDER BY gb_scanned * runs_per_day DESC;
```
The first dashboard accounts for the large majority of the bill. This "top offenders" view is the first thing to build; fixing one query beats shaving ten.

## example: On-demand vs capacity break-even
```sql
WITH p(on_demand_per_tb, capacity_per_month) AS (VALUES (6.0::numeric, 2000.0::numeric))
SELECT ROUND(capacity_per_month / on_demand_per_tb, 0) AS break_even_tb_per_month,
       ROUND(250 * on_demand_per_tb, 0)  AS usd_at_250_tb_on_demand,
       ROUND(500 * on_demand_per_tb, 0)  AS usd_at_500_tb_on_demand
FROM p;
```
With these illustrative prices, capacity only pays off above about 333 TB scanned per month, and only if the committed capacity can run your workload at peak. Compare against the **last three months of the real bill**, not a guess.

## example: Idle compute with a minimum billing interval
```sql
CREATE TEMP TABLE runs (started timestamp, busy_min numeric);
INSERT INTO runs VALUES ('2024-06-01 09:00', 3), ('2024-06-01 09:20', 2), ('2024-06-01 11:00', 4);

-- assume each wake-up bills at least 1 minute and the warehouse then stays on for 10 idle minutes before auto-suspend
SELECT COUNT(*) AS wakeups,
       SUM(busy_min) AS busy_minutes,
       SUM(GREATEST(busy_min, 1) + 10) AS billed_minutes,
       ROUND(100.0 * (SUM(GREATEST(busy_min, 1) + 10) - SUM(busy_min)) / SUM(GREATEST(busy_min, 1) + 10), 0) AS pct_idle
FROM runs;
```
(The simple model counts every run as a separate wake-up.) Most of what is billed is waiting. Lowering the idle timeout to 1 minute or batching the jobs together removes most of it. Check how your vendor's minimum billing interval and auto-suspend defaults actually work.

## challenge: easy ordered
A table has 2,000,000,000 rows. A query reads three columns of 8, 8 and 16 bytes per row. At **$6 per TB** scanned (1 TB = 1e12 bytes), return `scanned_tb` (rounded to 3 decimals) and `cost_usd` (rounded to 2 decimals).

### hint
bytes = 2e9 × (8 + 8 + 16); tb = bytes / 1e12; cost = tb × 6.

### solution
```sql
SELECT ROUND(2e9::numeric * (8 + 8 + 16) / 1e12, 3) AS scanned_tb,
       ROUND(2e9::numeric * (8 + 8 + 16) / 1e12 * 6, 2) AS cost_usd;
```

### explain
64 GB scanned is 0.064 TB, which is about 38 cents per run. Multiply by runs per day to see why frequency matters as much as size.

## challenge: medium ordered
A table has **365 daily partitions of 2 GB each** (1 TB = 1000 GB). A dashboard query runs **50 times a day for 30 days** at **$6 per TB**. Return `full_cost` (scanning all partitions), `pruned_cost` (filter on the last 7 days only) and `saved_pct` (percentage saved, 1 decimal). Round costs to whole dollars.

### hint
Per run: full = 365 × 2 / 1000 TB, pruned = 7 × 2 / 1000 TB. Multiply by 50 × 30 runs and by 6. `saved_pct = 100 × (1 − pruned/full)`.

### solution
```sql
WITH c AS (
  SELECT 365 * 2.0 / 1000 * 6 * 50 * 30 AS full_cost,
         7 * 2.0 / 1000 * 6 * 50 * 30 AS pruned_cost
)
SELECT ROUND(full_cost, 0) AS full_cost,
       ROUND(pruned_cost, 0) AS pruned_cost,
       ROUND(100 * (1 - pruned_cost / full_cost), 1) AS saved_pct
FROM c;
```

### explain
Scanning every partition costs about $6,570 a month; scanning 7 partitions costs about $126. The saving is simply `1 − 7/365`, about 98.1%, so the percentage is independent of the price and the run count.

## challenge: hard ordered
The setup creates a `query_log`. Compute each query's **monthly cost** (30 days, $6 per TB, 1 TB = 1000 GB) rounded to whole dollars, and the **cumulative percentage** of total cost (1 decimal) when queries are ranked from most to least expensive. Return `query_id`, `monthly_usd`, `cumulative_pct`, ordered by cost descending (ties by `query_id`).

### starter
```sql
CREATE TEMP TABLE query_log (query_id text, owner text, gb_scanned numeric, runs_per_day int);
INSERT INTO query_log VALUES
  ('dash_revenue', 'bi',   900, 288), ('adhoc_explore', 'ana', 150, 20), ('etl_orders', 'de', 400, 24),
  ('dash_ops',     'bi',   120, 288), ('ml_features',   'ds',  600, 4),  ('export_csv',  'ana', 80, 2);

-- your query here
```

### hint
`gb_scanned * runs_per_day * 30 / 1000 * 6` is the monthly cost. For the cumulative share use `SUM(cost) OVER (ORDER BY cost DESC, query_id) / SUM(cost) OVER ()`.

### solution
```sql
CREATE TEMP TABLE query_log (query_id text, owner text, gb_scanned numeric, runs_per_day int);
INSERT INTO query_log VALUES
  ('dash_revenue', 'bi',   900, 288), ('adhoc_explore', 'ana', 150, 20), ('etl_orders', 'de', 400, 24),
  ('dash_ops',     'bi',   120, 288), ('ml_features',   'ds',  600, 4),  ('export_csv',  'ana', 80, 2);

WITH cost AS (
  SELECT query_id, gb_scanned * runs_per_day * 30 / 1000 * 6 AS usd FROM query_log
)
SELECT query_id,
       ROUND(usd, 0) AS monthly_usd,
       ROUND(100.0 * SUM(usd) OVER (ORDER BY usd DESC, query_id) / SUM(usd) OVER (), 1) AS cumulative_pct
FROM cost
ORDER BY usd DESC, query_id;
```

### explain
`dash_revenue` alone is roughly 80% of the bill, and the top two queries are over 90%. The engineer's job is to fix those, for example with a pre-aggregated table refreshed once, not to scold everybody about `SELECT *`.

## quiz
### In a pay-per-scan warehouse, which change does NOT reduce the cost of a query?
- [ ] Selecting fewer columns
- [ ] Filtering on the partition column
- [x] Adding a WHERE filter on a non-partition column
- [ ] Reading a pre-aggregated table
> Rows are scanned before a non-partition filter is applied, so the bytes read stay the same (clustering can help in some engines).

### Why measure a sample of column widths instead of guessing?
- [ ] Widths never matter
- [x] Wide text/JSON columns can dominate the scan, so real averages give a realistic estimate
- [ ] The warehouse requires it
- [ ] Narrow columns cost more
> Estimates are only as good as the byte sizes you plug in.

### What does the break-even calculation `capacity price / on-demand price per TB` give?
- [ ] The number of queries per day
- [x] The TB scanned per month above which flat capacity is cheaper (if it can run the workload)
- [ ] The storage size
- [ ] The number of users
> It is only a starting point; peak concurrency and commitments also matter.

### Where do you start when the warehouse bill doubled?
- [ ] Buy committed capacity
- [x] Rank the query log by total cost and fix the top few queries
- [ ] Ask every analyst to stop querying
- [ ] Move to another vendor
> A few repeated queries usually dominate; the log tells you which.

## mistake: Optimising the wrong query
A rarely run 5 TB query matters less than a 200 GB query that runs 300 times a day. Always multiply by frequency before choosing what to fix.

## mistake: Treating illustrative prices as real
Prices, free tiers, minimums and discounts differ by vendor and contract. Use the numbers to learn the method, then use your own price list and your own bill.

## mistake: Assuming a filter always prunes
Filters on a function of the partition column, on a non-partition column, or with mismatched types may scan everything. Check the dry-run estimate or the query profile (bytes scanned) instead of trusting the WHERE clause.

## study
- Take the last month's query history from a warehouse you can access (or the free tier of one), rank it by cost and write down the top three.
- Recompute the examples with your vendor's current prices.
- Run a dry run (or EXPLAIN) before and after selecting fewer columns on a table you can access, and record both numbers.
- Do the Practice tasks.

## resources
- [BigQuery: estimate and control costs](https://cloud.google.com/bigquery/docs/best-practices-costs) — official
- [Snowflake: understanding compute cost](https://docs.snowflake.com/en/user-guide/cost-understanding-compute) — official
- [Amazon Athena: performance and cost tips](https://docs.aws.amazon.com/athena/latest/ug/performance-tuning.html) — official
- [FinOps Foundation](https://www.finops.org/introduction/what-is-finops/) — the practice behind cloud cost work
