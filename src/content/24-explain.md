id: explain
order: 24
title: EXPLAIN & Query Performance
level: expert
icon: 🔬
prereqs: indexes
keywords: explain analyze query plan seq scan index scan nested loop hash join cost buffers vacuum statistics
summary: Read query plans to see how PostgreSQL executes your SQL, and learn what makes queries slow or fast.

## explain
SQL says *what* you want; the **query planner** decides *how* to get it. `EXPLAIN` shows the plan it picked.

```sql
EXPLAIN SELECT * FROM orders WHERE customer_id = 1;
EXPLAIN ANALYZE SELECT * FROM orders WHERE customer_id = 1;   -- actually runs it and shows real timings
```
⚠️ `EXPLAIN ANALYZE` **executes** the statement. To analyze an UPDATE/DELETE safely, wrap it in `BEGIN; … ROLLBACK;`.

### Reading a plan
A plan is a **tree of nodes**. Read it from the most-indented node (it runs first) up to the top. Each line looks like:
```
Seq Scan on orders  (cost=0.00..1.25 rows=1 width=44) (actual time=0.010..0.012 rows=3 loops=1)
```
- **cost=startup..total**: the planner's estimate in arbitrary units (not milliseconds). Compare costs between plans.
- **rows**: estimated rows; with ANALYZE you also see the **actual** rows. A big gap between estimated and actual rows is the #1 clue to a bad plan.
- **width**: average row size in bytes.
- **loops**: how many times the node ran (the time shown is per loop).

### Common scan nodes
| Node | Meaning |
|---|---|
| **Seq Scan** | read the whole table (fine for small tables or when most rows are needed) |
| **Index Scan** | walk the index, then fetch matching rows from the table |
| **Index Only Scan** | answer from the index alone (needs all columns in the index) |
| **Bitmap Heap Scan** | collect matches from the index first, then read table pages in order (medium selectivity) |

### Join nodes
| Node | Good when |
|---|---|
| **Nested Loop** | the outer side is small and the inner side is indexed |
| **Hash Join** | joining large sets on equality; builds a hash table from one side |
| **Merge Join** | both inputs are already sorted on the join key |

Other nodes: **Sort**, **Aggregate / HashAggregate**, **Limit**, **Filter** (rows removed after reading).

### Statistics
The planner relies on table statistics (row counts, value distributions) collected by `ANALYZE` (run automatically by autovacuum). After a big data load, run `ANALYZE table;` so estimates are accurate.

### VACUUM
Because of MVCC, UPDATE and DELETE leave dead row versions behind. **VACUUM** reclaims that space; autovacuum does it in the background. Badly bloated tables get slower.

### A performance checklist
1. Find slow queries (in production: the `pg_stat_statements` extension).
2. `EXPLAIN (ANALYZE, BUFFERS)` them.
3. Look for Seq Scans on big tables with selective filters → add or adjust an **index**.
4. Look for estimated vs actual row mismatches → `ANALYZE`, or rewrite the query.
5. Avoid `SELECT *` (more data to move), functions on indexed columns, and `OFFSET` on deep pages.
6. Aggregate before joining when one side fans out.
7. Measure again. Never guess.

## analogy
EXPLAIN is a **GPS showing the route** before you drive: which roads (indexes or full scans), which turns (join methods) and the estimated time (cost). EXPLAIN ANALYZE is **actually driving it** with a stopwatch, and comparing the estimate with reality.

## syntax
```sql
EXPLAIN query;
EXPLAIN ANALYZE query;
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) query;
ANALYZE table_name;
VACUUM [ANALYZE] table_name;
```

## realWorld
When an API endpoint takes 4 seconds, a backend engineer runs EXPLAIN ANALYZE on its query, spots a Seq Scan over millions of rows, adds a composite index and gets it down to 5 ms. Reading plans is a core skill for senior developers, DBAs and data engineers.

## takeaways
- EXPLAIN shows the plan; EXPLAIN ANALYZE runs the query and shows real numbers.
- Read the plan tree from the innermost node outwards.
- Seq Scan isn't always bad: it's ideal for small tables or reading most rows.
- Large estimated-vs-actual row differences point to bad statistics or a poor query.
- Use indexes, ANALYZE and query rewrites, and always measure.

## example: A simple plan
```sql
EXPLAIN SELECT * FROM orders WHERE customer_id = 1;
```
A tiny table, so: Seq Scan with a Filter.

## example: EXPLAIN ANALYZE with real numbers
```sql
EXPLAIN ANALYZE
SELECT c.first_name, COUNT(*)
FROM customers c JOIN orders o ON o.customer_id = c.customer_id
GROUP BY c.first_name;
```
Find the join node (probably a Hash Join, though on tiny tables the planner may choose a Nested Loop) and compare the estimated and actual rows.

## example: Seq Scan vs Index Scan on a bigger table
```sql
DROP TABLE IF EXISTS events;
CREATE TABLE events AS
SELECT g AS id, (g % 1000) AS user_id, now() - (g || ' minutes')::interval AS created_at
FROM generate_series(1, 100000) AS g;
CREATE INDEX ON events (user_id);
ANALYZE events;
EXPLAIN ANALYZE SELECT * FROM events WHERE user_id = 42;
```
About 100 matching rows out of 100,000, so the planner uses the index (a Bitmap or Index Scan). Change it to `WHERE user_id > 10` in the Lab and watch it switch to a Seq Scan, because that matches almost every row.

## example: Plans for ORDER BY + LIMIT
```sql
DROP TABLE IF EXISTS logs;
CREATE TABLE logs AS SELECT g AS id, md5(g::text) AS msg FROM generate_series(1, 50000) g;
ALTER TABLE logs ADD PRIMARY KEY (id);
ANALYZE logs;
EXPLAIN SELECT * FROM logs ORDER BY id DESC LIMIT 5;
```
"Index Scan Backward" + Limit: the index is already sorted, so no Sort node is needed.

## example: Safely analyzing an UPDATE
```sql
BEGIN;
EXPLAIN ANALYZE UPDATE products SET stock = stock + 1 WHERE category = 'Home';
ROLLBACK;
```
EXPLAIN ANALYZE really ran the UPDATE, and ROLLBACK undid it.

## example: Table statistics
```sql
SELECT relname, n_live_tup, n_dead_tup, last_analyze, last_autoanalyze
FROM pg_stat_user_tables
ORDER BY relname;
```

## challenge: easy
Use `EXPLAIN` to show the query plan for `SELECT * FROM products WHERE price > 100`.

### hint
Just put EXPLAIN in front of the query.

### solution
```sql
EXPLAIN SELECT * FROM products WHERE price > 100;
```

## challenge: medium
Return the **number of live rows** that `pg_stat_user_tables` reports for the `orders` table. (Run `ANALYZE orders;` first so the statistics are fresh.)

### hint
`ANALYZE orders; SELECT n_live_tup FROM pg_stat_user_tables WHERE relname = 'orders';`

### solution
```sql
ANALYZE orders;
SELECT n_live_tup FROM pg_stat_user_tables WHERE relname = 'orders';
```

## challenge: hard
Make this query able to use an index: `SELECT * FROM customers WHERE LOWER(last_name) = 'smith'`. Create a suitable index named **`idx_cust_lower_last`**.

### check
```sql
SELECT indexname, indexdef ILIKE '%lower(last_name)%' AS ok FROM pg_indexes WHERE indexname = 'idx_cust_lower_last';
```

### solution
```sql
CREATE INDEX idx_cust_lower_last ON customers (LOWER(last_name));
```

## quiz
### What's the difference between EXPLAIN and EXPLAIN ANALYZE?
- [ ] No difference
- [x] ANALYZE actually runs the query and reports real times and row counts
- [ ] ANALYZE updates statistics only
- [ ] EXPLAIN runs the query; ANALYZE doesn't
> EXPLAIN only estimates. EXPLAIN ANALYZE executes, so be careful with data-modifying statements.

### What does the "cost" number mean?
- [ ] Milliseconds
- [ ] Dollars
- [x] An estimate in arbitrary planner units, useful for comparing plans
- [ ] The number of rows
> Costs are relative estimates based on configured page and CPU costs.

### A plan estimates 10 rows but actually gets 500,000. The likely cause?
- [ ] Too many indexes
- [x] Outdated or insufficient statistics, or a misleading query shape
- [ ] The query is cached
- [ ] Not enough RAM
> Run ANALYZE and look at how the filter is written. Bad estimates lead to bad join choices.

### When is a Seq Scan the best plan?
- [ ] Never
- [x] For small tables, or when a large share of the rows is needed
- [ ] Only for tables without a primary key
- [ ] Only inside transactions
> Reading pages sequentially is very efficient when you need most of them.

## mistake: Running EXPLAIN ANALYZE on a DELETE in production
It really deletes. Wrap it in BEGIN … ROLLBACK.

## mistake: Tuning on tiny data
On a 15-row table every plan is fast and indexes are ignored. Test performance with realistic data volumes (generate_series helps).

## mistake: Adding indexes without measuring
Guessing leads to useless indexes. Measure before and after; check that the plan actually changed.

## study
- Run the events example and try different WHERE clauses; note when the plan switches.
- Practise reading every node of a 3-table join plan out loud.
- Generate a 200k-row table, find a slow query, fix it with an index, and record before/after timings on a sticky note.
- Do the Practice tasks.
- Read the official "Using EXPLAIN" chapter. It's the best introduction there is.

## resources
- [Using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html) — official, essential reading
- [Performance Tips chapter](https://www.postgresql.org/docs/current/performance-tips.html) — official
- [Routine Vacuuming](https://www.postgresql.org/docs/current/routine-vacuuming.html) — VACUUM & ANALYZE explained
- [explain.depesz.com](https://explain.depesz.com/) — paste a plan to get it colour-coded
- [Use The Index, Luke!](https://use-the-index-luke.com/) — performance from the developer's side
