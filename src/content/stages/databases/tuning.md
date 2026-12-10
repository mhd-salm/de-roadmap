id: tuning
title: Query tuning with EXPLAIN
level: advanced
summary: Read query plans, compare sequential scans and index scans, and fix slow queries with the right index.
keywords: explain analyze index seq scan index scan bitmap cost rows plan statistics selectivity composite covering partial

## explain
`EXPLAIN` shows the plan PostgreSQL's optimiser chose; `EXPLAIN ANALYZE` also **runs** the query and shows actual time and rows. Read plans from the innermost (most indented) node outward.

### Common nodes
- **Seq Scan**: read the whole table. Fine for small tables or when most rows are needed.
- **Index Scan / Index Only Scan / Bitmap Scan**: use an index to fetch few rows.
- **Nested Loop / Hash Join / Merge Join**: join strategies, chosen by estimated sizes.
- **Sort**, **HashAggregate**, **Limit**.

### What to look for
- Big gap between **estimated** and **actual** rows → stale statistics (`ANALYZE`) or a correlation the planner cannot see.
- A Seq Scan on a big table for a selective filter → a missing index.
- Functions on indexed columns (`WHERE lower(email) = ...`) prevent index use unless you create an expression index.

### Index tips
Composite indexes help when the **leading column** is filtered (`(customer_id, order_date)` serves `customer_id = ?` and `customer_id = ? AND order_date > ?`, but not `order_date` alone). **Partial indexes** (`WHERE status = 'pending'`) are small and fast. Indexes speed reads but slow writes and use space.

## analogy
An index is the index of a book: great to find one topic fast, wasteful if you were going to read the whole book anyway.

## realWorld
Most "the dashboard is slow" tickets are a missing index, a non-sargable filter, or an accidental huge join; the plan tells you which.

## takeaways
- Use EXPLAIN (ANALYZE) and read estimates vs actuals.
- Index columns used in selective filters and joins.
- Do not wrap indexed columns in functions; or index the expression.
- Run ANALYZE so the planner has fresh statistics.

## example: A sequential scan and an index scan
```sql
CREATE TEMP TABLE big AS
SELECT g AS id, md5(g::text) AS payload FROM generate_series(1, 50000) g;
ANALYZE big;
EXPLAIN SELECT * FROM big WHERE id = 4242;   -- no index yet: Seq Scan

CREATE INDEX big_id_idx ON big (id);
ANALYZE big;
EXPLAIN SELECT * FROM big WHERE id = 4242;   -- now an index is available
```
The first plan is a Seq Scan with a filter. After the index exists, the plan uses it (Index Scan or Bitmap Heap Scan) because only one row matches. Compare the two result sets.

## example: Functions defeat plain indexes
```sql
CREATE TEMP TABLE u AS SELECT g AS id, 'User' || g || '@Example.com' AS email FROM generate_series(1, 20000) g;
CREATE INDEX u_email_idx ON u (email);
ANALYZE u;
EXPLAIN SELECT * FROM u WHERE lower(email) = 'user77@example.com';
```
The index on `email` cannot answer `lower(email) = ...`. The fix is an expression index: `CREATE INDEX ON u (lower(email));`.

## example: Estimates vs actuals
```sql
CREATE TEMP TABLE t AS SELECT g AS id, CASE WHEN g <= 100 THEN 'rare' ELSE 'common' END AS kind FROM generate_series(1, 10000) g;
ANALYZE t;
EXPLAIN ANALYZE SELECT * FROM t WHERE kind = 'rare';
```
Compare `rows=` (estimate) with `actual ... rows=` in each line. After `ANALYZE` the estimate matches reality; without fresh statistics it can be far off.

## challenge: easy ordered
Create a temp table `nums(n)` of 1..1000, index it, and return the count of rows with `n BETWEEN 10 AND 20` as column `c`.

### solution
```sql
CREATE TEMP TABLE nums AS SELECT g AS n FROM generate_series(1, 1000) g;
CREATE INDEX nums_n_idx ON nums (n);
ANALYZE nums;
SELECT COUNT(*) AS c FROM nums WHERE n BETWEEN 10 AND 20;
```

## challenge: medium
Create a temp table `emails(email)` with 5 mixed-case rows of your choice and create an **expression index** on `lower(email)` named `emails_lower_idx`. The checker returns the name of the index from `pg_indexes`.

### check
```sql
SELECT indexname FROM pg_indexes WHERE indexname = 'emails_lower_idx';
```

### solution
```sql
CREATE TEMP TABLE emails AS SELECT * FROM (VALUES ('A@x.com'), ('b@X.com'), ('C@x.com'), ('d@x.com'), ('E@X.com')) v(email);
CREATE INDEX emails_lower_idx ON emails (lower(email));
```

## quiz
### What does EXPLAIN ANALYZE do that EXPLAIN does not?
- [ ] Shows the schema
- [x] Executes the query and reports real timings and row counts
- [ ] Rewrites the query
- [ ] Creates indexes
> Careful: it really runs the statement (including writes).

### Which index helps `WHERE customer_id = 5 AND order_date > ...`?
- [ ] (order_date, customer_id) only
- [x] (customer_id, order_date)
- [ ] No index can
- [ ] (status)
> Equality column first, then range column.

## mistake: Indexing every column
Each index slows writes and uses space. Index based on real query patterns.

## mistake: Tuning without looking at the plan
Guessing wastes time. Measure with EXPLAIN (ANALYZE, BUFFERS) before and after.

## study
- Run EXPLAIN ANALYZE on three queries on the sample data and name each node's role.
- Create and drop an index and watch the plan change.

## resources
- [PostgreSQL: using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html) — official
- [explain.depesz.com](https://explain.depesz.com/) — plan visualiser
