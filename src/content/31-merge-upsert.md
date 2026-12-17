id: merge-upsert
order: 31
title: Upserts & MERGE: Idempotent Loads
level: expert
icon: 🔀
prereqs: grouping-sets
keywords: upsert merge insert on conflict do update excluded returning idempotent load cdc staging delete when matched not matched merge_action
summary: Load changed data safely with INSERT ... ON CONFLICT and MERGE: insert new rows, update changed ones, delete removed ones, and make re-runs harmless.

## explain
Pipelines rarely load into an empty table. Each run brings a batch of rows where some are **new**, some are **changes** to rows you already have, and some may be **deletions**. The operation that handles all of that is the **upsert** (update + insert).

### INSERT ... ON CONFLICT (PostgreSQL's upsert)
```sql
INSERT INTO target (id, val)
VALUES (1, 'a'), (2, 'b')
ON CONFLICT (id) DO UPDATE SET val = EXCLUDED.val;
```
- `ON CONFLICT (id)` names the unique column(s) that define "same row" (a primary key or unique index is required).
- `EXCLUDED` is the row you *tried* to insert.
- `DO NOTHING` skips conflicting rows (handy for "insert if missing").
- Add `WHERE target.val IS DISTINCT FROM EXCLUDED.val` to skip updates that would change nothing.

### MERGE (standard SQL, PostgreSQL 15+)
`MERGE` joins a **source** (usually a staging table) to the **target** and runs different actions depending on the match:
```sql
MERGE INTO target t
USING staging s ON t.id = s.id
WHEN MATCHED AND s.op = 'D' THEN DELETE
WHEN MATCHED THEN UPDATE SET val = s.val
WHEN NOT MATCHED AND s.op <> 'D' THEN INSERT (id, val) VALUES (s.id, s.val);
```
Order matters: the first `WHEN` whose condition is true wins. Newer PostgreSQL versions add `WHEN NOT MATCHED BY SOURCE` (target rows missing from the source) and `RETURNING` with `merge_action()` to see what each row did. The same statement shape exists in Snowflake, BigQuery, Databricks/Delta, SQL Server and Oracle, so it is a portable skill.

### ON CONFLICT or MERGE?
| | ON CONFLICT | MERGE |
|---|---|---|
| Insert + update | yes | yes |
| Delete rows | no | yes |
| Several conditions | limited | any number of WHEN clauses |
| Needs unique index | yes | no (but the source must match each target row at most once) |
| Concurrent safety | designed for it | can still raise unique violations under heavy concurrency |

### The rules that make loads safe
1. **De-duplicate the source first.** If two source rows match the same target row, MERGE raises an error ("cannot affect row a second time"). Keep the latest per key (`DISTINCT ON` or `ROW_NUMBER()`).
2. **Make the load idempotent.** Running the same batch twice must leave the same table. Upserts do this naturally; blind `INSERT`s do not.
3. **Skip no-op updates** with `IS DISTINCT FROM`, so you do not rewrite rows, bloat the table or bump `updated_at` for nothing.
4. **Do it in one transaction** so readers never see half a load.
5. **Know your deletes**: a source that sends only changes needs explicit delete markers (`op = 'D'`); a full snapshot lets you delete what is missing.

## analogy
Updating a contact list from a friend's list. For each name: if you already have them, fix their details; if not, add a new card; if your friend marked them "removed", tear the card up. Doing it twice must not create duplicate cards.

## syntax
```sql
INSERT INTO t (k, v) VALUES (...) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v;
INSERT INTO t (k, v) VALUES (...) ON CONFLICT (k) DO NOTHING;

MERGE INTO t USING s ON t.k = s.k
WHEN MATCHED THEN UPDATE SET v = s.v
WHEN NOT MATCHED THEN INSERT (k, v) VALUES (s.k, s.v);
```

## realWorld
Every CDC pipeline, dbt incremental model with a `unique_key`, and Delta Lake `MERGE INTO` job is this pattern: land the batch in staging, de-duplicate it, merge it into the target. When an Airflow task is retried after a crash, an idempotent merge is what prevents duplicate rows.

## takeaways
- Upsert = insert new + update existing. PostgreSQL has `ON CONFLICT`; the standard is `MERGE`.
- `EXCLUDED` is the incoming row in ON CONFLICT.
- MERGE can also DELETE and has several WHEN branches; the first matching branch wins.
- De-duplicate the source by key first, or MERGE errors.
- Guard updates with `IS DISTINCT FROM` and run the load in one transaction so re-runs are harmless.

## example: Upsert with ON CONFLICT
```sql
CREATE TEMP TABLE stock (product_id int PRIMARY KEY, qty int NOT NULL);
INSERT INTO stock VALUES (1, 10), (2, 5);

INSERT INTO stock (product_id, qty) VALUES (2, 50), (3, 7)
ON CONFLICT (product_id) DO UPDATE SET qty = EXCLUDED.qty
RETURNING product_id, qty, (xmax = 0) AS inserted;
```
Product 2 existed, so it was updated; product 3 is new. `xmax = 0` is a common trick to tell inserted rows from updated rows.

## example: DO NOTHING and skipping no-op updates
```sql
CREATE TEMP TABLE tags (tag text PRIMARY KEY, uses int NOT NULL DEFAULT 0, touched int NOT NULL DEFAULT 0);
INSERT INTO tags (tag, uses) VALUES ('sql', 3), ('python', 5);

INSERT INTO tags (tag, uses) VALUES ('sql', 3), ('spark', 1)
ON CONFLICT (tag) DO UPDATE SET uses = EXCLUDED.uses, touched = tags.touched + 1
WHERE tags.uses IS DISTINCT FROM EXCLUDED.uses;

INSERT INTO tags (tag) VALUES ('python') ON CONFLICT DO NOTHING;
SELECT * FROM tags ORDER BY tag;
```
`sql` arrived with the same `uses`, so the guard skipped it and `touched` stays 0.

## example: MERGE with a staging table
```sql
CREATE TEMP TABLE dim_product (product_id int PRIMARY KEY, name text, price numeric);
INSERT INTO dim_product VALUES (1, 'Mouse', 24.99), (2, 'Keyboard', 89.50);
CREATE TEMP TABLE stg_product (product_id int, name text, price numeric);
INSERT INTO stg_product VALUES (2, 'Keyboard', 79.00), (3, 'Hub', 39.00);

MERGE INTO dim_product d
USING stg_product s ON d.product_id = s.product_id
WHEN MATCHED AND d.price IS DISTINCT FROM s.price THEN
  UPDATE SET price = s.price
WHEN NOT MATCHED THEN
  INSERT (product_id, name, price) VALUES (s.product_id, s.name, s.price);

SELECT * FROM dim_product ORDER BY product_id;
```
Keyboard's price changed, the Hub is new, and the Mouse (not in staging) is untouched.

## example: MERGE with deletes from a CDC feed
```sql
CREATE TEMP TABLE tgt (id int PRIMARY KEY, email text);
INSERT INTO tgt VALUES (1, 'a@x.com'), (2, 'b@x.com'), (3, 'c@x.com');
CREATE TEMP TABLE feed (id int, email text, op text);
INSERT INTO feed VALUES (2, NULL, 'D'), (3, 'c2@x.com', 'U'), (4, 'd@x.com', 'I');

MERGE INTO tgt t
USING feed f ON t.id = f.id
WHEN MATCHED AND f.op = 'D' THEN DELETE
WHEN MATCHED THEN UPDATE SET email = f.email
WHEN NOT MATCHED AND f.op <> 'D' THEN INSERT (id, email) VALUES (f.id, f.email);

SELECT * FROM tgt ORDER BY id;
```
Delete, update and insert in a single statement. The order of the WHEN clauses matters: the delete branch is tested first.

## example: Re-running the load is harmless (idempotency)
```sql
CREATE TEMP TABLE daily_sales (day date PRIMARY KEY, revenue numeric);
INSERT INTO daily_sales (day, revenue)
SELECT o.order_date, SUM(i.quantity * i.unit_price)
FROM orders o JOIN order_items i ON i.order_id = o.order_id
WHERE o.order_date < DATE '2024-02-01'
GROUP BY o.order_date
ON CONFLICT (day) DO UPDATE SET revenue = EXCLUDED.revenue;

INSERT INTO daily_sales (day, revenue)
SELECT o.order_date, SUM(i.quantity * i.unit_price)
FROM orders o JOIN order_items i ON i.order_id = o.order_id
WHERE o.order_date < DATE '2024-02-01'
GROUP BY o.order_date
ON CONFLICT (day) DO UPDATE SET revenue = EXCLUDED.revenue;

SELECT COUNT(*) AS rows_after_two_runs, SUM(revenue) AS total FROM daily_sales;
```
The identical statement ran twice and the table holds the same rows as after one run. A plain INSERT would have raised a duplicate-key error or doubled the rows.

## example: Duplicate source keys break MERGE
```sql
CREATE TEMP TABLE t2 (id int PRIMARY KEY, v text);
INSERT INTO t2 VALUES (1, 'old');
CREATE TEMP TABLE s2 (id int, v text);
INSERT INTO s2 VALUES (1, 'first'), (1, 'second');

MERGE INTO t2 USING s2 ON t2.id = s2.id
WHEN MATCHED THEN UPDATE SET v = s2.v;
```
This fails with "MERGE command cannot affect row a second time": two source rows tried to change the same target row. De-duplicate the source first (keep the newest per key).

## challenge: easy ordered
Use `INSERT ... ON CONFLICT` to **upsert two products** into `products`: set product 1 (Wireless Mouse) to price **27.99**, and add a new product with id **13**: `'Webcam'`, category `'Electronics'`, price `59.00`, stock `40`. Existing rows keep their other columns. (Insert both rows in one statement, with columns `product_id, name, category, price, stock`.)

### starter
```sql
INSERT INTO products (product_id, name, category, price, stock)
VALUES (1, 'Wireless Mouse', 'Electronics', 27.99, 150),
       (13, 'Webcam', 'Electronics', 59.00, 40)
-- add the ON CONFLICT clause here
;
```

### hint
`ON CONFLICT (product_id) DO UPDATE SET price = EXCLUDED.price`.

### solution
```sql
INSERT INTO products (product_id, name, category, price, stock)
VALUES (1, 'Wireless Mouse', 'Electronics', 27.99, 150),
       (13, 'Webcam', 'Electronics', 59.00, 40)
ON CONFLICT (product_id) DO UPDATE SET price = EXCLUDED.price;
```

### check
```sql
SELECT product_id, name, price, stock FROM products WHERE product_id IN (1, 13) ORDER BY product_id;
```

### explain
Product 1 conflicted on its primary key, so only `price` was updated (name and stock kept their old values). Product 13 was inserted.

## challenge: medium ordered
A stock feed has arrived. Create a temp table `stock_feed(product_id, new_stock)` with rows `(1, 100)`, `(3, 0)`, `(99, 5)`, then use **MERGE** to set `products.stock = new_stock` for matching products, **only when the value differs**. Product 99 does not exist and must **not** be inserted.

### starter
```sql
CREATE TEMP TABLE stock_feed (product_id int, new_stock int);
INSERT INTO stock_feed VALUES (1, 100), (3, 0), (99, 5);

-- MERGE INTO products ...
```

### hint
`MERGE INTO products p USING stock_feed f ON p.product_id = f.product_id WHEN MATCHED AND p.stock IS DISTINCT FROM f.new_stock THEN UPDATE SET stock = f.new_stock;` With no NOT MATCHED branch, unmatched feed rows are ignored.

### solution
```sql
CREATE TEMP TABLE stock_feed (product_id int, new_stock int);
INSERT INTO stock_feed VALUES (1, 100), (3, 0), (99, 5);

MERGE INTO products p
USING stock_feed f ON p.product_id = f.product_id
WHEN MATCHED AND p.stock IS DISTINCT FROM f.new_stock THEN
  UPDATE SET stock = f.new_stock;
```

### check
```sql
SELECT product_id, stock FROM products WHERE product_id IN (1, 3, 99) ORDER BY product_id;
```

### explain
Product 3 was already at stock 0, so the `IS DISTINCT FROM` guard skipped it. Product 1 changed from 150 to 100. Product 99 has no match and no insert branch, so it is ignored.

## challenge: hard ordered
Simulate a CDC load into a copy of customers. The setup creates `tgt` (a copy of `customer_id, email, city`) and a staging table `stg` with an update history. In **one MERGE**: first keep only the **latest row per customer_id** (by `updated_at`) from `stg`; delete customers whose latest row has `op = 'D'`; update city and email for `op = 'U'`; insert `op = 'I'` rows that do not yet exist. Then the final table should have 15 rows: customer 1 moved to Boston, customer 2 deleted, and customer 20 added.

### starter
```sql
CREATE TEMP TABLE tgt AS SELECT customer_id, email, city FROM customers;
ALTER TABLE tgt ADD PRIMARY KEY (customer_id);

CREATE TEMP TABLE stg (customer_id int, email text, city text, op text, updated_at timestamp);
INSERT INTO stg VALUES
  (1,  'alice@example.com', 'Chicago', 'U', '2024-06-01 08:00'),
  (1,  'alice@example.com', 'Boston',  'U', '2024-06-01 09:00'),
  (2,  NULL, NULL, 'D', '2024-06-01 08:30'),
  (20, 'zed@example.com', 'Oslo', 'I', '2024-06-01 08:45');

-- MERGE INTO tgt ...
```

### hint
`USING (SELECT DISTINCT ON (customer_id) * FROM stg ORDER BY customer_id, updated_at DESC) s`, then `WHEN MATCHED AND s.op = 'D' THEN DELETE`, `WHEN MATCHED THEN UPDATE ...`, `WHEN NOT MATCHED AND s.op <> 'D' THEN INSERT ...`.

### solution
```sql
CREATE TEMP TABLE tgt AS SELECT customer_id, email, city FROM customers;
ALTER TABLE tgt ADD PRIMARY KEY (customer_id);

CREATE TEMP TABLE stg (customer_id int, email text, city text, op text, updated_at timestamp);
INSERT INTO stg VALUES
  (1,  'alice@example.com', 'Chicago', 'U', '2024-06-01 08:00'),
  (1,  'alice@example.com', 'Boston',  'U', '2024-06-01 09:00'),
  (2,  NULL, NULL, 'D', '2024-06-01 08:30'),
  (20, 'zed@example.com', 'Oslo', 'I', '2024-06-01 08:45');

MERGE INTO tgt t
USING (SELECT DISTINCT ON (customer_id) *
       FROM stg
       ORDER BY customer_id, updated_at DESC) s
ON t.customer_id = s.customer_id
WHEN MATCHED AND s.op = 'D' THEN DELETE
WHEN MATCHED THEN UPDATE SET email = s.email, city = s.city
WHEN NOT MATCHED AND s.op <> 'D' THEN INSERT (customer_id, email, city) VALUES (s.customer_id, s.email, s.city);
```

### check
```sql
SELECT customer_id, city FROM tgt WHERE customer_id IN (1, 2, 20) OR customer_id > 14 ORDER BY customer_id;
```

### explain
Without the `DISTINCT ON`, customer 1 would appear twice in the source and MERGE would refuse to run. De-duplicating to the newest version makes the load safe, and running it again changes nothing (idempotent).

## quiz
### In `ON CONFLICT ... DO UPDATE`, what is EXCLUDED?
- [ ] The rows that were deleted
- [x] The row that was proposed for insertion and hit the conflict
- [ ] The old value in the table
- [ ] A system catalog
> `EXCLUDED.col` is the incoming value; `table.col` is the existing one.

### Why must the MERGE source have at most one row per target row?
- [ ] For speed only
- [x] Otherwise MERGE raises an error because it would modify the same target row twice
- [ ] Because MERGE ignores duplicates silently
- [ ] Because NULL keys never match
> De-duplicate (for example keep the newest per key) before merging.

### What makes a load idempotent?
- [ ] Running it only once
- [x] Re-running the same input leaves the same final table
- [ ] Using a bigger warehouse
- [ ] Wrapping it in a view
> Upserts keyed on a stable business key (and deterministic de-duplication) give this property, which makes retries and backfills safe.

### Which action does ON CONFLICT NOT offer but MERGE does?
- [ ] Update
- [ ] Insert
- [x] Delete rows that match a condition
- [ ] Do nothing
> MERGE can run `WHEN MATCHED THEN DELETE`.

## mistake: Blind INSERT in a retried job
If an orchestrator retries a task that already inserted half its rows, a plain INSERT creates duplicates (or a unique violation). Use a keyed upsert, or delete-and-reload a whole partition in one transaction.

## mistake: Updating rows that did not change
Without `IS DISTINCT FROM`, every row is rewritten each run. That wastes I/O, bloats the table, fires triggers and makes `updated_at` meaningless. Compare with `IS DISTINCT FROM` (not `<>`) so NULLs are handled.

## mistake: Putting the delete branch after the update branch
The first matching WHEN clause wins. If `WHEN MATCHED THEN UPDATE` comes before `WHEN MATCHED AND op = 'D' THEN DELETE`, the update always wins and nothing is ever deleted.

## study
- Rebuild the three-way CDC example with your own table and a batch of 10 changes.
- Run any load twice and compare row counts and a checksum (`md5(string_agg(...))`), which is exactly how you test idempotency.
- Read how your warehouse of choice (Snowflake, BigQuery, Delta Lake) spells MERGE, and notice how similar it is.
- Do the Practice tasks.

## resources
- [INSERT ... ON CONFLICT (PostgreSQL docs)](https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT) — official
- [MERGE (PostgreSQL docs)](https://www.postgresql.org/docs/current/sql-merge.html) — official
- [Modern SQL: MERGE](https://modern-sql.com/caniuse/merge) — support across databases
- [Delta Lake MERGE](https://docs.delta.io/latest/delta-update.html#upsert-into-a-table-using-merge) — the same idea on a lakehouse
