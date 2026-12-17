id: query-tuning
order: 33
title: Query Tuning Workshop: EXPLAIN ANALYZE in Practice
level: expert
icon: 🏎️
prereqs: islands-sessions
keywords: query tuning explain analyze buffers composite index partial index covering index include index only scan sargable keyset pagination exists statistics rows estimate vacuum
summary: A repeatable workflow for slow queries: measure with EXPLAIN (ANALYZE, BUFFERS), find the cause, fix it with the right index or rewrite, and measure again.

## explain
The EXPLAIN lesson taught you to *read* a plan. This workshop is about **changing the outcome**: a method plus the handful of fixes that solve most slow queries.

### The tuning loop
1. **Reproduce** with realistic data volume (tuning on 15 rows proves nothing). `generate_series` builds big tables in one statement.
2. **Measure**: `EXPLAIN (ANALYZE, BUFFERS) query`. Note total time, the slowest node (its *actual time* × loops), and `Buffers` (shared hit = from cache, read = from disk).
3. **Diagnose** with the questions below.
4. **Change one thing** (an index, a rewrite, fresh statistics).
5. **Measure again**. Keep the change only if the plan and the time both improved.

### Diagnosis questions
| Symptom in the plan | Likely cause | Typical fix |
|---|---|---|
| Seq Scan on a big table, with `Rows Removed by Filter` in the millions | No usable index for the filter | Add an index that matches the WHERE |
| Index exists but is ignored | Function on the column (`lower(col)`, `date_trunc(col)`), type mismatch, or low selectivity | Make the predicate **sargable**; or index the expression |
| Estimated rows ≠ actual rows by 10× or more | Stale statistics, correlated columns | `ANALYZE`; extended statistics |
| Sort node with `Sort Method: external merge Disk` | Sort did not fit in `work_mem` | Index that supplies the order; raise `work_mem` for that session |
| Nested Loop with a huge `loops=` count on the inner side | Missing index on the join column | Index the join key |
| Heap Fetches in an index scan | Index does not contain all needed columns | Covering index (`INCLUDE`) for an Index Only Scan |
| Time spent in `OFFSET 100000` pages | OFFSET reads and discards rows | Keyset pagination |

### Index design rules
- **Composite indexes**: put equality columns first, the range or sort column last. `(user_id, created_at)` serves `WHERE user_id = ? AND created_at > ?` and `WHERE user_id = ? ORDER BY created_at`; it does *not* serve a filter on `created_at` alone.
- **Partial indexes**: `CREATE INDEX ... WHERE status = 'open'` indexes only the rows you query. Smaller, faster to maintain.
- **Covering indexes**: `CREATE INDEX ... (a) INCLUDE (b)` lets the query answer from the index alone (an *Index Only Scan*), as long as the table has been vacuumed recently so most pages are "all visible".
- **Expression indexes**: `CREATE INDEX ... (lower(email))` when the query uses `lower(email)`.
- Every index slows INSERT/UPDATE and uses storage; drop indexes nobody uses (`pg_stat_user_indexes.idx_scan = 0`).

### Rewrites that help
- **Sargable predicates**: `created_at >= '2024-01-05' AND created_at < '2024-01-06'` instead of `date_trunc('day', created_at) = '2024-01-05'`.
- **Aggregate before you join** when one side fans out.
- **EXISTS instead of IN/JOIN + DISTINCT** for "has at least one".
- **Keyset pagination**: `WHERE (created_at, id) < (:last_created, :last_id) ORDER BY created_at DESC, id DESC LIMIT 50`.
- **Select only needed columns**; `SELECT *` prevents Index Only Scans and moves more data.

### Reading the numbers that matter
- `actual time=start..end` is per loop; multiply by `loops`.
- `Buffers: shared hit=… read=…` shows I/O. Cold-cache runs read from disk, so run twice.
- `Execution Time` at the bottom is the figure to compare. `Planning Time` matters only for tiny, frequent queries.

## analogy
Tuning is **debugging a delivery route**: time each leg of the journey (EXPLAIN ANALYZE), find the leg that eats the hours (the expensive node), then fix that leg (a shortcut road = an index, or a better route = a rewrite) and re-time the whole trip. You never repave every road on a hunch.

## syntax
```sql
EXPLAIN (ANALYZE, BUFFERS) SELECT ...;
CREATE INDEX idx_name ON t (eq_col, range_col);
CREATE INDEX idx_name ON t (col) INCLUDE (extra_col);
CREATE INDEX idx_name ON t (col) WHERE status = 'open';
ANALYZE t;   VACUUM t;
```

## realWorld
"The dashboard is slow" is usually one query that scans a big table because an index is missing or a filter is wrapped in a function. A data engineer reproduces it on a copy with production-sized data, finds the Seq Scan, adds a composite or partial index, confirms the plan changed and the time dropped from seconds to milliseconds, and writes the before/after numbers in the ticket. The same loop applies in warehouses, where "indexes" become partitioning, clustering and pruning.

## takeaways
- Measure, change one thing, measure again, and keep the evidence.
- Equality columns first, range/sort column last in composite indexes.
- Wrapping an indexed column in a function usually disables the index; rewrite the predicate or index the expression.
- Partial and covering indexes keep indexes small and enable Index Only Scans.
- Large gaps between estimated and actual rows point to stale statistics: run ANALYZE.

## example: Build a realistic table and measure the slow query
```sql
DROP TABLE IF EXISTS events;
CREATE TABLE events AS
SELECT g AS id,
       (g * 7919) % 5000 AS user_id,
       (ARRAY['view','click','buy'])[1 + g % 3] AS kind,
       timestamp '2024-01-01' + (g || ' seconds')::interval AS created_at
FROM generate_series(1, 200000) AS g;
ANALYZE events;

EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM events WHERE user_id = 42 AND kind = 'click';
```
Without an index you see a Seq Scan over 200,000 rows with a large `Rows Removed by Filter`.

## example: Fix it with a composite index
```sql
DROP TABLE IF EXISTS events;
CREATE TABLE events AS
SELECT g AS id, (g * 7919) % 5000 AS user_id,
       (ARRAY['view','click','buy'])[1 + g % 3] AS kind,
       timestamp '2024-01-01' + (g || ' seconds')::interval AS created_at
FROM generate_series(1, 200000) AS g;
CREATE INDEX idx_events_user_kind ON events (user_id, kind);
ANALYZE events;

EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM events WHERE user_id = 42 AND kind = 'click';
```
The plan now starts with an index (or bitmap) scan touching only the matching rows. Compare `Execution Time` with the previous example.

## example: A function on the column hides the index
```sql
DROP TABLE IF EXISTS events;
CREATE TABLE events AS
SELECT g AS id, timestamp '2024-01-01' + (g || ' seconds')::interval AS created_at
FROM generate_series(1, 200000) AS g;
CREATE INDEX idx_events_created ON events (created_at);
ANALYZE events;

EXPLAIN SELECT count(*) FROM events WHERE date_trunc('day', created_at) = DATE '2024-01-02';
EXPLAIN SELECT count(*) FROM events
WHERE created_at >= DATE '2024-01-02' AND created_at < DATE '2024-01-03';
```
The first query must compute `date_trunc` for every row, so it scans the table. The second states the same thing as a range, so the index can be used. The two return the same count.

## example: A partial index for a hot subset
```sql
DROP TABLE IF EXISTS tickets;
CREATE TABLE tickets AS
SELECT g AS id,
       CASE WHEN g % 100 = 0 THEN 'open' ELSE 'closed' END AS status,
       timestamp '2024-01-01' + (g || ' minutes')::interval AS created_at
FROM generate_series(1, 200000) AS g;
CREATE INDEX idx_open_tickets ON tickets (created_at) WHERE status = 'open';
CREATE INDEX idx_all_tickets ON tickets (created_at);
ANALYZE tickets;

SELECT indexname, pg_size_pretty(pg_relation_size(indexname::regclass)) AS size
FROM pg_indexes WHERE tablename = 'tickets' AND indexname LIKE 'idx_%' ORDER BY indexname;
EXPLAIN SELECT * FROM tickets WHERE status = 'open' AND created_at > '2024-06-01';
```
Only 1% of tickets are open, so the partial index is about 1% of the size of the full one and answers the "open tickets" query.

## example: A covering index and an Index Only Scan
```sql
DROP TABLE IF EXISTS events;
CREATE TABLE events AS
SELECT g AS id, (g * 7919) % 5000 AS user_id,
       (ARRAY['view','click','buy'])[1 + g % 3] AS kind
FROM generate_series(1, 200000) AS g;
CREATE INDEX idx_events_cover ON events (user_id) INCLUDE (kind);
ANALYZE events;

EXPLAIN SELECT kind FROM events WHERE user_id = 42;
```
All columns the query needs live in the index, but right after loading, the planner still has to visit the table to check row visibility, so you will probably see a Bitmap Heap Scan. Now run **`VACUUM events;` on its own** (VACUUM cannot run inside a multi-statement batch) and run just the `EXPLAIN` line again: the plan becomes an **Index Only Scan**, because VACUUM sets the visibility map that proves the index entries are current. In production, autovacuum does this for you.

## example: Keyset pagination instead of OFFSET
```sql
DROP TABLE IF EXISTS events;
CREATE TABLE events AS
SELECT g AS id, timestamp '2024-01-01' + (g || ' seconds')::interval AS created_at
FROM generate_series(1, 200000) AS g;
CREATE INDEX idx_events_page ON events (created_at DESC, id DESC);
ANALYZE events;

EXPLAIN SELECT * FROM events ORDER BY created_at DESC, id DESC OFFSET 150000 LIMIT 50;
EXPLAIN SELECT * FROM events
WHERE (created_at, id) < (timestamp '2024-01-02 17:00:00', 150000)
ORDER BY created_at DESC, id DESC LIMIT 50;
```
OFFSET still has to walk past 150,000 rows. The keyset form jumps straight to the right place in the index and reads 50 rows, whichever page you are on. You pass the last row of the previous page as the cursor.

## challenge: easy
The setup creates a 200,000-row `events` table without an index. Create an index so that `SELECT * FROM events WHERE user_id = 42 AND kind = 'click'` uses an index scan, then `ANALYZE events`.

### starter
```sql
DROP TABLE IF EXISTS events;
CREATE TABLE events AS
SELECT g AS id, (g * 7919) % 5000 AS user_id,
       (ARRAY['view','click','buy'])[1 + g % 3] AS kind,
       timestamp '2024-01-01' + (g || ' seconds')::interval AS created_at
FROM generate_series(1, 200000) AS g;

-- create the index, then ANALYZE events;
```

### hint
Equality on both columns: `CREATE INDEX ON events (user_id, kind);` then `ANALYZE events;`.

### solution
```sql
DROP TABLE IF EXISTS events;
CREATE TABLE events AS
SELECT g AS id, (g * 7919) % 5000 AS user_id,
       (ARRAY['view','click','buy'])[1 + g % 3] AS kind,
       timestamp '2024-01-01' + (g || ' seconds')::interval AS created_at
FROM generate_series(1, 200000) AS g;

CREATE INDEX idx_events_user_kind ON events (user_id, kind);
ANALYZE events;
```

### check
```sql
CREATE OR REPLACE FUNCTION plan_text(q text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE r record; out text := '';
BEGIN
  FOR r IN EXECUTE 'EXPLAIN ' || q LOOP out := out || r."QUERY PLAN" || E'\n'; END LOOP;
  RETURN out;
END $$;
SELECT plan_text('SELECT * FROM events WHERE user_id = 42 AND kind = ''click''') ILIKE '%Index%' AS uses_index;
```

### explain
Both columns are compared with `=`, so a composite index on `(user_id, kind)` narrows the search to the matching rows directly. Without it the plan is a Seq Scan over all 200,000 rows.

## challenge: medium
The setup creates `tickets` where only 1% of rows are `open`. Create a **partial index** on `created_at` that only contains open tickets (name it `idx_open_tickets`), then `ANALYZE tickets`, so that `SELECT * FROM tickets WHERE status = 'open' AND created_at > '2024-06-01'` uses it.

### starter
```sql
DROP TABLE IF EXISTS tickets;
CREATE TABLE tickets AS
SELECT g AS id,
       CASE WHEN g % 100 = 0 THEN 'open' ELSE 'closed' END AS status,
       timestamp '2024-01-01' + (g || ' minutes')::interval AS created_at
FROM generate_series(1, 200000) AS g;

-- your index here
```

### hint
`CREATE INDEX idx_open_tickets ON tickets (created_at) WHERE status = 'open';`

### solution
```sql
DROP TABLE IF EXISTS tickets;
CREATE TABLE tickets AS
SELECT g AS id,
       CASE WHEN g % 100 = 0 THEN 'open' ELSE 'closed' END AS status,
       timestamp '2024-01-01' + (g || ' minutes')::interval AS created_at
FROM generate_series(1, 200000) AS g;

CREATE INDEX idx_open_tickets ON tickets (created_at) WHERE status = 'open';
ANALYZE tickets;
```

### check
```sql
CREATE OR REPLACE FUNCTION plan_text(q text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE r record; out text := '';
BEGIN
  FOR r IN EXECUTE 'EXPLAIN ' || q LOOP out := out || r."QUERY PLAN" || E'\n'; END LOOP;
  RETURN out;
END $$;
SELECT indexdef ILIKE '%WHERE%' AS is_partial,
       plan_text('SELECT * FROM tickets WHERE status = ''open'' AND created_at > ''2024-06-01''') ILIKE '%idx_open_tickets%' AS plan_uses_it
FROM pg_indexes WHERE indexname = 'idx_open_tickets';
```

### explain
The query's `status = 'open'` condition implies the index predicate, so the planner can use the partial index. It stores about 2,000 entries instead of 200,000.

## challenge: hard
Create a **covering index** named `idx_events_cover` for `SELECT kind FROM events WHERE user_id = 42`: `user_id` is the key column and `kind` is an **included** column. Then `ANALYZE events`. (In a real system a `VACUUM` would follow so the plan becomes an Index Only Scan; the Lab cannot run it inside a batch.)

### starter
```sql
DROP TABLE IF EXISTS events;
CREATE TABLE events AS
SELECT g AS id, (g * 7919) % 5000 AS user_id,
       (ARRAY['view','click','buy'])[1 + g % 3] AS kind
FROM generate_series(1, 200000) AS g;

-- covering index + ANALYZE
```

### hint
`CREATE INDEX idx_events_cover ON events (user_id) INCLUDE (kind);`

### solution
```sql
DROP TABLE IF EXISTS events;
CREATE TABLE events AS
SELECT g AS id, (g * 7919) % 5000 AS user_id,
       (ARRAY['view','click','buy'])[1 + g % 3] AS kind
FROM generate_series(1, 200000) AS g;

CREATE INDEX idx_events_cover ON events (user_id) INCLUDE (kind);
ANALYZE events;
```

### check
```sql
SELECT indexdef ILIKE '%(user_id) INCLUDE (kind)%' AS covers_kind
FROM pg_indexes WHERE indexname = 'idx_events_cover';
```

### explain
A covering index holds every column the query reads, so after VACUUM the table itself is never touched (an Index Only Scan). Selecting `*` would have broken that, which is one more reason to list only the columns you need.

## quiz
### Which composite index best serves `WHERE user_id = ? AND created_at > ? ORDER BY created_at`?
- [ ] (created_at, user_id)
- [x] (user_id, created_at)
- [ ] (user_id) INCLUDE (created_at) only
- [ ] Two separate indexes are always better
> Equality column first, range/sort column last: the index is then already ordered by created_at within each user.

### Why can `WHERE date_trunc('day', created_at) = '2024-01-02'` be slow even with an index on created_at?
- [ ] date_trunc is deprecated
- [x] The function is applied to the column, so the plain index on created_at cannot be used
- [ ] Indexes only work on integers
- [ ] The database caches it
> Rewrite as a range (`>= day AND < next day`) or create an expression index.

### What does a large gap between estimated and actual rows suggest?
- [ ] The query is cached
- [x] Out-of-date or insufficient statistics (run ANALYZE) or a misleading query shape
- [ ] Too many columns
- [ ] A missing PRIMARY KEY always
> Bad row estimates lead to bad join and scan choices.

### What does OFFSET 100000 cost?
- [ ] Nothing, it jumps directly
- [x] The database still reads and discards 100,000 rows
- [ ] It only costs memory
- [ ] It uses a covering index automatically
> Keyset pagination avoids this.

## mistake: Tuning on toy data
Plans on 15 rows are meaningless: the planner prefers a Seq Scan and every query is fast. Build production-sized tables with generate_series before drawing conclusions.

## mistake: Adding indexes for every column
Each index slows writes and takes space, and the planner may never use it. Add indexes for the specific queries you measured, and drop unused ones.

## mistake: Believing one timing
The first run is slower (cold cache) and timings vary. Run each variant a few times, compare `Execution Time` and the buffer counts, and trust the plan shape more than a single number.

## study
- Rebuild the events table with 1,000,000 rows and repeat every example. Which plans change at that size?
- Write down the before and after `Execution Time` for each fix, as you would in a ticket.
- Look at `pg_stat_user_indexes` and find which of your indexes have `idx_scan = 0`.
- Do the Practice tasks.

## resources
- [Using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html) — official
- [Index types and multicolumn indexes](https://www.postgresql.org/docs/current/indexes-multicolumn.html) — official
- [Partial indexes](https://www.postgresql.org/docs/current/indexes-partial.html) and [Index-only scans](https://www.postgresql.org/docs/current/indexes-index-only-scans.html) — official
- [Use The Index, Luke!](https://use-the-index-luke.com/) — free book on SQL performance
- [explain.depesz.com](https://explain.depesz.com/) — paste a plan to see which node is slow
