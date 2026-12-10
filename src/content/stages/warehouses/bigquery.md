id: bigquery
title: BigQuery: slots, partitions & nested data
level: tool
summary: Learn BigQuery's pricing and pruning model and practise its nested-data idioms (UNNEST, arrays) with Postgres equivalents.
keywords: bigquery slots on-demand bytes scanned partition cluster unnest array struct approx_count_distinct information_schema cost

## explain
**BigQuery** is Google Cloud's serverless warehouse: no clusters to size. You run SQL; it allocates **slots** (units of compute) automatically.

### Pricing and cost control
- **On-demand**: you pay per **bytes scanned** (columns read, not rows returned). `LIMIT` does not reduce the bytes billed; selecting fewer columns and pruning partitions do.
- **Capacity (slots/editions)**: pay for reserved compute for predictable workloads.
- Tools: **dry run** (shows bytes before running), `maximum_bytes_billed`, budgets and quotas.

### Layout
- **Partitioned tables** by date/timestamp or integer range: filters on the partition column prune partitions. Consider **require partition filter**.
- **Clustering** sorts data within partitions by up to four columns to cut scans further.
- Columnar storage (Capacitor); **nested and repeated fields** (`STRUCT`, `ARRAY`) let you keep one-to-many data in a single row and avoid joins; use `UNNEST` to expand.

### Handy functions
`APPROX_COUNT_DISTINCT` (fast, small error), `QUALIFY`, `SAFE_DIVIDE`, `DATE_TRUNC`, `GENERATE_DATE_ARRAY`, wildcard tables, and `INFORMATION_SCHEMA.JOBS` to find expensive queries.

Postgres supports arrays and `unnest`, so you can practise the idioms here.

## analogy
On-demand pricing is a taxi meter running on distance: the shorter the route (fewer columns, pruned partitions), the cheaper, no matter how few passengers get out.

## realWorld
A dashboard querying `SELECT *` over a 5 TB table cost hundreds of dollars a day; selecting four columns and filtering the partition date dropped it to a few dollars.

## takeaways
- On-demand cost = bytes scanned: select columns, filter partitions, use dry runs.
- LIMIT does not cut cost.
- Partition by date, cluster by commonly filtered columns.
- Nested and repeated fields avoid joins; UNNEST expands them.

## example: UNNEST arrays
```sql
-- BigQuery: SELECT order_id, tag FROM orders, UNNEST(tags) AS tag
CREATE TEMP TABLE orders_t (order_id int, tags text[]);
INSERT INTO orders_t VALUES (1, ARRAY['gift', 'express']), (2, ARRAY['gift']), (3, ARRAY[]::text[]);
SELECT order_id, tag FROM orders_t, unnest(tags) AS tag ORDER BY order_id, tag;
```
One order with two tags becomes two rows; an order with an empty array disappears (use `LEFT JOIN UNNEST` to keep it in BigQuery, `LEFT JOIN LATERAL ... ON true` in Postgres).

## example: Aggregating back into arrays
```sql
SELECT customer_id, ARRAY_AGG(order_id ORDER BY order_id) AS order_ids, COUNT(*) AS n
FROM orders GROUP BY customer_id ORDER BY customer_id LIMIT 3;
```
`ARRAY_AGG` builds the repeated field: this is how denormalised, join-free tables are created.

## example: Simulating bytes scanned
```sql
CREATE TEMP TABLE events AS
SELECT d::date AS day, g AS id, md5(g::text) AS payload
FROM generate_series('2024-01-01'::date, '2024-01-10'::date, interval '1 day') d, generate_series(1, 100) g;
SELECT COUNT(*) FILTER (WHERE day = '2024-01-05') AS rows_in_one_partition,
       COUNT(*) AS rows_total,
       ROUND(100.0 * COUNT(*) FILTER (WHERE day = '2024-01-05') / COUNT(*), 1) AS pct_scanned_with_partition_filter
FROM events;
```
With a partition filter on one day of ten, only about 10% of the data is scanned and billed.

## challenge: easy ordered
Expand `ARRAY[1,2,3]` into rows and return their sum as `total`.

### solution
```sql
SELECT SUM(x)::int AS total FROM unnest(ARRAY[1, 2, 3]) AS x;
```

## challenge: medium ordered
For each `category` in `products`, return the array of product names ordered alphabetically as `names` and the count as `n`, ordered by category.

### solution
```sql
SELECT category, ARRAY_AGG(name ORDER BY name) AS names, COUNT(*) AS n
FROM products GROUP BY category ORDER BY category;
```

## quiz
### Does LIMIT reduce on-demand BigQuery cost?
- [ ] Yes, proportionally
- [x] No, bytes are billed for the columns scanned
- [ ] Only for partitioned tables
- [ ] Only with clustering
> Use fewer columns and partition filters instead.

### What does UNNEST do?
- [ ] Deletes arrays
- [x] Expands an array into one row per element
- [ ] Creates a partition
- [ ] Sorts rows
> It is the key operation for repeated fields.

## mistake: SELECT * on wide tables
Every column is billed. Select only what you need.

## mistake: Forgetting to filter the partition column
The whole table is scanned. Require a partition filter on large tables.

## study
- Use the BigQuery sandbox (free) to query a public dataset and compare bytes scanned with dry run.
- Partition and cluster a copy of a table and measure the difference.

## resources
- [BigQuery documentation](https://cloud.google.com/bigquery/docs) — official
- [BigQuery: partitioned tables](https://cloud.google.com/bigquery/docs/partitioned-tables) — official
