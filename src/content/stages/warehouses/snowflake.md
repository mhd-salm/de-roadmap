id: snowflake
title: Snowflake: architecture & SQL patterns
level: tool
summary: Understand Snowflake's separated storage and compute, and practise its signature SQL patterns (MERGE, QUALIFY, FLATTEN) with their Postgres equivalents.
keywords: snowflake virtual warehouse micro-partition time travel clone merge qualify flatten variant stage copy into snowpipe

## explain
### Architecture
Snowflake separates three layers:
1. **Storage**: data kept as compressed, columnar **micro-partitions** (about 50-500 MB of uncompressed data each) in cloud object storage, with metadata (min/max per column) used for **pruning**.
2. **Compute**: **virtual warehouses**: clusters you size (XS to 6XL), start, suspend and resume independently. Many warehouses can read the same data concurrently without interfering, so ETL and BI do not compete. You pay for warehouse time (credits), so use **auto-suspend**.
3. **Cloud services**: metadata, optimiser, security, transactions.

### Features worth knowing
- **Time Travel** (query or restore data as it was, up to the retention period) and **zero-copy cloning** (instant copies of tables/schemas that share storage).
- **Stages + `COPY INTO`** to load files; **Snowpipe** for continuous loading; **Streams & Tasks** for CDC and scheduling; **Dynamic Tables** for declarative pipelines.
- **VARIANT** type for semi-structured JSON; `LATERAL FLATTEN` to expand arrays.
- **Clustering keys** to improve pruning on huge tables; **result cache**.
- Roles, masking policies and row access policies for governance.

### SQL patterns
Snowflake SQL has conveniences. Here are three, with the standard-SQL/Postgres equivalent you can run in this Lab:
- `MERGE INTO`: upsert (also works in Postgres 15+).
- `QUALIFY ROW_NUMBER() OVER (...) = 1`: filter on a window function directly; in Postgres wrap it in a subquery.
- `LATERAL FLATTEN(input => col)`: expand arrays; in Postgres use `jsonb_array_elements`.

## analogy
Storage is a huge library; virtual warehouses are reading rooms you can open or close as needed, any number at once, each paying only while open.

## realWorld
A common design: one warehouse for loading, one for transformations, one for BI, each right-sized and auto-suspended, all reading the same tables.

## takeaways
- Storage and compute are separate; scale and pay for compute independently.
- Prune with micro-partition metadata; cluster only very large tables.
- Use Time Travel and clones for safe changes and testing.
- Auto-suspend warehouses and watch credit usage.

## example: MERGE (upsert)
```sql
CREATE TEMP TABLE dim (id int PRIMARY KEY, city text);
INSERT INTO dim VALUES (1, 'Paris'), (2, 'Rome');
CREATE TEMP TABLE staging (id int, city text);
INSERT INTO staging VALUES (2, 'Milan'), (3, 'Oslo');
MERGE INTO dim d USING staging s ON d.id = s.id
WHEN MATCHED THEN UPDATE SET city = s.city
WHEN NOT MATCHED THEN INSERT (id, city) VALUES (s.id, s.city);
SELECT * FROM dim ORDER BY id;
```
Row 2 updated, row 3 inserted, row 1 untouched: the classic incremental-load step in Snowflake and Postgres alike.

## example: QUALIFY equivalent: latest row per key
```sql
-- Snowflake:  SELECT * FROM t QUALIFY ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date DESC) = 1
SELECT customer_id, order_id, order_date FROM (
  SELECT customer_id, order_id, order_date,
         ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date DESC, order_id DESC) AS rn
  FROM orders
) t WHERE rn = 1 ORDER BY customer_id LIMIT 5;
```
`QUALIFY` is just a filter applied after window functions.

## example: FLATTEN equivalent
```sql
-- Snowflake: SELECT f.value:sku::string FROM t, LATERAL FLATTEN(input => t.doc:items) f
CREATE TEMP TABLE raw (doc jsonb);
INSERT INTO raw VALUES ('{"order": 1, "items": [{"sku": "A", "q": 2}, {"sku": "B", "q": 1}]}');
SELECT doc->>'order' AS order_id, i->>'sku' AS sku, (i->>'q')::int AS qty
FROM raw, jsonb_array_elements(doc->'items') AS i ORDER BY sku;
```
Semi-structured data is landed as-is, then flattened into relational columns for modeling.

## challenge: easy ordered
Using `MERGE`, upsert staging rows (2,'b2'), (3,'c') into table `t(id int PRIMARY KEY, v text)` that starts with (1,'a'), (2,'b'); return `id`, `v` ordered by id.

### solution
```sql
CREATE TEMP TABLE t (id int PRIMARY KEY, v text);
INSERT INTO t VALUES (1, 'a'), (2, 'b');
MERGE INTO t USING (VALUES (2, 'b2'), (3, 'c')) AS s(id, v) ON t.id = s.id
WHEN MATCHED THEN UPDATE SET v = s.v
WHEN NOT MATCHED THEN INSERT (id, v) VALUES (s.id, s.v);
SELECT id, v FROM t ORDER BY id;
```

## challenge: medium ordered
Return the **most expensive product per category** (QUALIFY-style): `category`, `name`, `price`, breaking price ties by name, ordered by category.

### solution
```sql
SELECT category, name, price FROM (
  SELECT category, name, price, ROW_NUMBER() OVER (PARTITION BY category ORDER BY price DESC, name) AS rn FROM products
) t WHERE rn = 1 ORDER BY category;
```

## quiz
### What does separating storage and compute allow?
- [ ] Free queries
- [x] Scaling and paying for compute independently, with many warehouses reading the same data
- [ ] No need for SQL
- [ ] Faster disks only
> Workloads do not interfere with each other.

### What does QUALIFY do?
- [ ] Grants access
- [x] Filters rows by window function results
- [ ] Creates a stage
- [ ] Clusters a table
> It is a post-window filter.

## mistake: Leaving warehouses running
Idle clusters burn credits. Set auto-suspend to a short interval.

## mistake: Clustering small tables
It costs maintenance and helps nothing. Reserve clustering keys for very large tables with selective filters.

## study
- Open a Snowflake trial and load a CSV with `COPY INTO` from a stage.
- Try Time Travel with `AT(OFFSET => -60*5)` and a clone.

## resources
- [Snowflake documentation](https://docs.snowflake.com/) — official
- [Snowflake key concepts](https://docs.snowflake.com/en/user-guide/intro-key-concepts) — architecture
