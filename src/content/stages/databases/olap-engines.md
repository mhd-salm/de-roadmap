id: olap-engines
title: OLAP engines & rollups
level: intermediate
summary: Use the analytical SQL features OLAP engines are built for: ROLLUP, CUBE, GROUPING SETS and pre-aggregation.
keywords: olap engine clickhouse druid pinot starrocks columnar rollup cube grouping sets pre-aggregation materialized view

## explain
General warehouses (Snowflake, BigQuery) are great for flexible analytics. **Real-time OLAP engines** (ClickHouse, Apache Druid, Apache Pinot, StarRocks) are built for **sub-second queries on huge, fresh data**, typically powering customer-facing dashboards and high-concurrency analytics. They achieve speed with:
- **Columnar storage** with heavy compression and vectorised execution.
- **Sorted data / indexes** (primary key = sort order, sparse indexes, inverted indexes).
- **Pre-aggregation**: rollups or materialized views that store partial aggregates at ingest, so queries read far fewer rows.
- **Partitioning** by time and distributed execution.
- Trade-offs: limited joins and updates (best on denormalised, append-mostly data), operational complexity.

Choose by workload: ad-hoc, join-heavy analytics → warehouse; high-concurrency, low-latency dashboards on event data → real-time OLAP engine.

SQL has built-in tools for multi-level aggregation that these engines accelerate: **ROLLUP**, **CUBE** and **GROUPING SETS**.

## analogy
A warehouse is a well-stocked library for researchers; a real-time OLAP engine is a scoreboard that is always up to date because the totals are kept as the game happens.

## realWorld
A product shows each customer a live analytics page with per-day, per-country counts: events are rolled up by (day, country) on ingest and served in milliseconds.

## takeaways
- Real-time OLAP engines trade flexibility for speed and concurrency.
- Pre-aggregate at ingest to cut scanned data.
- ROLLUP/CUBE/GROUPING SETS compute many aggregation levels in one query.
- Pick the engine by workload.

## example: ROLLUP (subtotals and grand total)
```sql
SELECT p.category, o.status, SUM(oi.quantity) AS units
FROM order_items oi JOIN products p USING (product_id) JOIN orders o USING (order_id)
GROUP BY ROLLUP (p.category, o.status)
ORDER BY p.category NULLS LAST, o.status NULLS LAST LIMIT 8;
```
The NULLs mark subtotal rows: per category (status NULL) and the grand total (both NULL).

## example: GROUPING SETS and the GROUPING() flag
```sql
SELECT CASE WHEN GROUPING(country) = 1 THEN 'ALL' ELSE country END AS country,
       CASE WHEN GROUPING(city) = 1 THEN 'ALL' ELSE city END AS city,
       COUNT(*) AS customers
FROM customers
GROUP BY GROUPING SETS ((country, city), (country), ())
ORDER BY 1, 2 LIMIT 8;
```
`GROUPING()` distinguishes a real NULL from a subtotal marker.

## example: Pre-aggregated rollup table
```sql
CREATE TEMP TABLE rollup_daily AS
SELECT o.order_date, o.status, COUNT(*) AS orders FROM orders o GROUP BY 1, 2;
SELECT (SELECT COUNT(*) FROM orders) AS raw_rows, (SELECT COUNT(*) FROM rollup_daily) AS rollup_rows;
```
Queries read the small rollup instead of every raw row; the engine's materialized views do this automatically as data arrives.

## challenge: easy ordered
Return the **grand total** of `quantity` across `order_items` as `total_units` using `GROUP BY ROLLUP`, keeping only the grand-total row (`GROUPING(product_id) = 1`).

### solution
```sql
SELECT SUM(quantity) AS total_units FROM order_items
GROUP BY ROLLUP (product_id) HAVING GROUPING(product_id) = 1;
```

## challenge: medium ordered
Using `GROUPING SETS ((country), ())` on `customers`, return `country` (use `'ALL'` for the total row) and `customers`, ordered with the total last.

### solution
```sql
SELECT COALESCE(country, 'ALL') AS country, COUNT(*) AS customers
FROM customers GROUP BY GROUPING SETS ((country), ())
ORDER BY (country IS NULL), country;
```

## quiz
### What does a rollup do in a real-time OLAP engine?
- [ ] Deletes old data
- [x] Stores pre-aggregated data so queries scan far fewer rows
- [ ] Encrypts data
- [ ] Joins tables
> Aggregates are computed at ingest.

### Which engine type for sub-second dashboards on fresh event data?
- [ ] OLTP database only
- [x] A real-time OLAP engine such as ClickHouse, Druid or Pinot
- [ ] A spreadsheet
- [ ] A message queue
> They are optimised for high-concurrency, low-latency aggregation.

## mistake: Using a real-time OLAP engine for join-heavy ad-hoc analysis
Joins and updates are limited. Use a warehouse.

## mistake: Over-aggregating at ingest
You cannot recover detail you did not keep. Keep raw data somewhere too.

## study
- Run ClickHouse locally with Docker and load a CSV; compare aggregation speed with Postgres.
- Write the same dashboard query with ROLLUP and with a pre-aggregated table.

## resources
- [ClickHouse documentation](https://clickhouse.com/docs) — official
- [PostgreSQL: GROUPING SETS, CUBE, ROLLUP](https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-GROUPING-SETS) — official
