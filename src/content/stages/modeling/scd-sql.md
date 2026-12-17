id: scd-sql
title: SCD types 1, 2 and 3 in SQL: full implementations
level: advanced
summary: Implement slowly changing dimensions end to end: overwrite (type 1), history rows (type 2, idempotent), previous-value column (type 3), point-in-time joins and integrity checks.
keywords: scd type 1 type 2 type 3 slowly changing dimension implementation merge upsert valid_from valid_to is_current hash diff point in time as-of join late arriving backdated snapshot dbt

## explain
The earlier lesson explained *what* the SCD types are. This one is about **building them correctly**: loads that are safe to re-run, handle new rows, and can be tested.

### Choosing a type
| Type | What happens on change | History | Use when |
|---|---|---|---|
| 1 | overwrite the value | none | corrections (typos), attributes nobody reports historically |
| 2 | close the old row, insert a new row | complete | reports must show the value **as it was** (region, tier, owner) |
| 3 | move the old value to a `previous_` column | one step | you only ever compare "current vs previous" |
Decide **per column**, not per table. Many dimensions are a hybrid: name is type 1, region is type 2.

### Type 1: upsert
`INSERT ... ON CONFLICT (natural_key) DO UPDATE` (or MERGE). Remember that **old facts now show the new value** and any already-published numbers will change if re-queried.

### Type 3: shift the value
```sql
UPDATE dim SET previous_city = city, city = :new_city WHERE customer_id = :id AND city IS DISTINCT FROM :new_city;
```
The `IS DISTINCT FROM` guard matters: without it a re-run would overwrite `previous_city` with the new value and lose the history.

### Type 2: close and insert, in one transaction
A type 2 dimension has the **natural key** (`customer_id`), a **surrogate key** (`customer_key`, unique per row version), validity columns `valid_from` and `valid_to` (use a far-future date such as `9999-12-31` rather than NULL, which makes range joins simpler), and optionally `is_current`.

The load, from a staging table of the latest source state plus an `effective` date:
1. **Close** the current row of every customer whose tracked attributes differ: `valid_to = effective`, `is_current = false`.
2. **Insert** a new current row for every staging customer who has **no current row**: that covers both changed customers (just closed) and brand-new ones.

Running the load twice changes nothing the second time: after step 2 the current row equals staging, so step 1 matches no rows and step 2 finds a current row for everyone. That is **idempotency**.

### Detecting change across many columns
Compare tuples: `(d.city, d.tier) IS DISTINCT FROM (s.city, s.tier)`. For wide tables store a `row_hash` (`md5(concat_ws('|', city, tier, ...))`) computed the same way on both sides. `IS DISTINCT FROM` treats NULL = NULL as "no change", which `<>` does not.

### Joining facts to the right version
Facts join on the **natural key plus the date**: `ON d.customer_id = f.customer_id AND f.order_date >= d.valid_from AND f.order_date < d.valid_to`. Keep `valid_to` *exclusive* so no date matches two versions. Many warehouses instead store the **surrogate key in the fact table at load time**, which makes the later join a cheap equality.

### Integrity checks (run after every load)
- Exactly **one current row** per natural key.
- **No overlapping** ranges for the same key, and no gaps between consecutive versions.
- `valid_from < valid_to` on every row.
dbt's snapshots implement the same logic and add `dbt_valid_from` / `dbt_valid_to` for you.

### Late and backdated changes
A change that arrives late (effective last month) cannot be applied by simply closing the current row. You must split the version that was valid at that date. It is easy to get wrong, so many teams accept "effective = load date" for most attributes and handle genuine backdating with a documented, tested procedure.

## analogy
Type 1 is correcting a name with an eraser, type 3 is a sticky note saying "formerly: Madrid", and type 2 is a ledger where each change is a new dated line and the old line is struck through at the same date, never erased.

## realWorld
A retailer reports sales by sales region. When a store moves region in July, last year's sales must stay in the old region (type 2), or the quarterly numbers shift under finance's feet. dbt snapshots, Delta/Iceberg MERGE jobs and warehouse stored procedures all run the close-then-insert pattern nightly, and an integrity query is the data-quality test that guards it.

## takeaways
- Pick the type per column: type 1 overwrite, type 2 versioned rows, type 3 previous-value column.
- Type 2 load = close changed current rows, then insert a new current row for everyone without one; it is idempotent.
- Compare with `IS DISTINCT FROM` (or a row hash), never with `<>` on nullable columns.
- Join facts on key plus date with an exclusive `valid_to`, or store the surrogate key in the fact table.
- Test: one current row per key, no overlaps, no gaps.

## example: Type 1: overwrite with an upsert
```sql
CREATE TEMP TABLE dim_c1 (customer_id int PRIMARY KEY, name text, city text);
INSERT INTO dim_c1 VALUES (1, 'Alice', 'New York'), (2, 'Bob', 'London');

INSERT INTO dim_c1 VALUES (1, 'Alice', 'Boston'), (3, 'Carla', 'Madrid')
ON CONFLICT (customer_id) DO UPDATE SET name = EXCLUDED.name, city = EXCLUDED.city
WHERE (dim_c1.name, dim_c1.city) IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.city);

SELECT * FROM dim_c1 ORDER BY customer_id;
```
Alice's old city is gone: no history is kept.

## example: Type 3: keep only the previous value
```sql
CREATE TEMP TABLE dim_c3 (customer_id int PRIMARY KEY, city text, previous_city text);
INSERT INTO dim_c3 VALUES (1, 'New York', NULL), (2, 'London', NULL);

UPDATE dim_c3 SET previous_city = city, city = 'Boston'
WHERE customer_id = 1 AND city IS DISTINCT FROM 'Boston';
-- running the same UPDATE again changes nothing, thanks to the guard
UPDATE dim_c3 SET previous_city = city, city = 'Boston'
WHERE customer_id = 1 AND city IS DISTINCT FROM 'Boston';

SELECT * FROM dim_c3 ORDER BY customer_id;
```
The second UPDATE matched no rows, so `previous_city` still says New York.

## example: Type 2: close, then insert (idempotent)
```sql
CREATE TEMP TABLE dim_customer (
  customer_key serial PRIMARY KEY, customer_id int NOT NULL, city text, tier text,
  valid_from date NOT NULL, valid_to date NOT NULL DEFAULT '9999-12-31', is_current boolean NOT NULL DEFAULT true);
INSERT INTO dim_customer (customer_id, city, tier, valid_from) VALUES
  (1, 'New York', 'silver', '2024-01-01'), (2, 'London', 'gold', '2024-01-01');

CREATE TEMP TABLE stg (customer_id int, city text, tier text, effective date);
INSERT INTO stg VALUES (1, 'Boston', 'silver', '2024-06-01'),  -- city changed
                       (2, 'London', 'gold',   '2024-06-01'),  -- no change
                       (3, 'Madrid', 'bronze', '2024-06-01');  -- new customer

BEGIN;
UPDATE dim_customer d SET valid_to = s.effective, is_current = false
FROM stg s
WHERE d.customer_id = s.customer_id AND d.is_current
  AND (d.city, d.tier) IS DISTINCT FROM (s.city, s.tier);

INSERT INTO dim_customer (customer_id, city, tier, valid_from)
SELECT s.customer_id, s.city, s.tier, s.effective
FROM stg s
WHERE NOT EXISTS (SELECT 1 FROM dim_customer d WHERE d.customer_id = s.customer_id AND d.is_current);
COMMIT;

SELECT customer_key, customer_id, city, valid_from, valid_to, is_current
FROM dim_customer ORDER BY customer_id, valid_from;
```
Customer 1 now has a closed New York row and a current Boston row, customer 2 is untouched, and customer 3 is a new current row. Paste the BEGIN to COMMIT block again and nothing changes.

## example: Detect changes in many columns with a hash
```sql
SELECT customer_id,
       md5(concat_ws('|', COALESCE(city,'~'), COALESCE(tier,'~'))) AS row_hash
FROM (VALUES (1, 'Boston', 'silver'), (2, 'London', NULL)) AS v(customer_id, city, tier);
```
Compute the same hash on the dimension's tracked columns and the staging row; a different hash means a change. `COALESCE` with a marker keeps NULLs from hiding differences (`concat_ws` skips NULLs).

## example: Point-in-time join: revenue by the customer's city at order time
```sql
CREATE TEMP TABLE dim_customer AS
SELECT customer_id, city, signup_date AS valid_from,
       CASE WHEN customer_id = 1 THEN DATE '2024-02-01' ELSE DATE '9999-12-31' END AS valid_to
FROM customers
UNION ALL
SELECT 1, 'Boston', DATE '2024-02-01', DATE '9999-12-31';

SELECT d.city, SUM(i.quantity * i.unit_price) AS revenue
FROM orders o
JOIN order_items i ON i.order_id = o.order_id
JOIN dim_customer d ON d.customer_id = o.customer_id
                   AND o.order_date >= d.valid_from AND o.order_date < d.valid_to
WHERE o.customer_id = 1
GROUP BY d.city ORDER BY d.city;
```
Alice's January order counts toward New York and her later orders toward Boston, even though she lives in Boston today.

## example: Integrity checks: each query should return zero rows
```sql
CREATE TEMP TABLE dim_check (customer_id int, valid_from date, valid_to date, is_current boolean);
INSERT INTO dim_check VALUES
  (1, '2024-01-01', '2024-06-01', false), (1, '2024-06-01', '9999-12-31', true),
  (2, '2024-01-01', '9999-12-31', true);

-- 1) customers without exactly one current row
SELECT customer_id FROM dim_check GROUP BY customer_id HAVING COUNT(*) FILTER (WHERE is_current) <> 1
UNION ALL
-- 2) overlapping versions of the same customer
SELECT a.customer_id FROM dim_check a JOIN dim_check b
  ON a.customer_id = b.customer_id AND a.valid_from < b.valid_from AND b.valid_from < a.valid_to;
```
An empty result means the dimension is healthy. Wire queries like these into the pipeline as tests so a bad load stops before reaching dashboards.

## challenge: easy ordered
**Type 3.** The setup creates `dim3` with a `previous_city` column. Customer 3 (Carla) moved from Madrid to **Barcelona**: apply a type 3 change that keeps Madrid in `previous_city`, guarded so that it is safe to re-run.

### starter
```sql
CREATE TEMP TABLE dim3 AS SELECT customer_id, city, NULL::text AS previous_city FROM customers;

-- your UPDATE here
```

### hint
`UPDATE dim3 SET previous_city = city, city = 'Barcelona' WHERE customer_id = 3 AND city IS DISTINCT FROM 'Barcelona';`

### solution
```sql
CREATE TEMP TABLE dim3 AS SELECT customer_id, city, NULL::text AS previous_city FROM customers;

UPDATE dim3 SET previous_city = city, city = 'Barcelona'
WHERE customer_id = 3 AND city IS DISTINCT FROM 'Barcelona';
```

### check
```sql
SELECT customer_id, city, previous_city FROM dim3 WHERE customer_id IN (2, 3) ORDER BY customer_id;
```

### explain
In `SET`, the right-hand sides use the **old** row values, so `previous_city = city` captures Madrid before `city` is overwritten.

## challenge: medium ordered
**Type 2 load.** The setup builds a current-only `dim_customer` from `customers` (valid from the signup date) and a staging table with the state on **2024-05-01**: customer 3 moved to Barcelona, customer 5 is unchanged (London) and customer 16 is new (Oslo). Apply the close-then-insert load in a transaction.

### starter
```sql
CREATE TEMP TABLE dim_customer AS
SELECT row_number() OVER (ORDER BY customer_id) AS customer_key, customer_id, city,
       signup_date AS valid_from, DATE '9999-12-31' AS valid_to, true AS is_current
FROM customers;

CREATE TEMP TABLE stg (customer_id int, city text, effective date);
INSERT INTO stg VALUES (3, 'Barcelona', '2024-05-01'), (5, 'London', '2024-05-01'), (16, 'Oslo', '2024-05-01');

-- 1) close changed current rows  2) insert rows for customers without a current row
```

### hint
Step 1: `UPDATE dim_customer d SET valid_to = s.effective, is_current = false FROM stg s WHERE d.customer_id = s.customer_id AND d.is_current AND d.city IS DISTINCT FROM s.city;` Step 2: `INSERT ... SELECT ... FROM stg s WHERE NOT EXISTS (current row for that customer)`. New `customer_key` can be `(SELECT MAX(customer_key) FROM dim_customer) + row_number() ...`.

### solution
```sql
CREATE TEMP TABLE dim_customer AS
SELECT row_number() OVER (ORDER BY customer_id) AS customer_key, customer_id, city,
       signup_date AS valid_from, DATE '9999-12-31' AS valid_to, true AS is_current
FROM customers;

CREATE TEMP TABLE stg (customer_id int, city text, effective date);
INSERT INTO stg VALUES (3, 'Barcelona', '2024-05-01'), (5, 'London', '2024-05-01'), (16, 'Oslo', '2024-05-01');

BEGIN;
UPDATE dim_customer d SET valid_to = s.effective, is_current = false
FROM stg s
WHERE d.customer_id = s.customer_id AND d.is_current AND d.city IS DISTINCT FROM s.city;

INSERT INTO dim_customer (customer_key, customer_id, city, valid_from, valid_to, is_current)
SELECT (SELECT MAX(customer_key) FROM dim_customer) + ROW_NUMBER() OVER (ORDER BY s.customer_id),
       s.customer_id, s.city, s.effective, DATE '9999-12-31', true
FROM stg s
WHERE NOT EXISTS (SELECT 1 FROM dim_customer d WHERE d.customer_id = s.customer_id AND d.is_current);
COMMIT;
```

### check
```sql
SELECT customer_id, city, valid_from, valid_to, is_current
FROM dim_customer WHERE customer_id IN (3, 5, 16) ORDER BY customer_id, valid_from;
```

### explain
Customer 3 ends with two rows (Madrid closed on 2024-05-01, Barcelona current), customer 5 keeps one row because nothing changed, and customer 16 gets one new current row.

## challenge: hard ordered
**Point-in-time reporting.** The setup creates a type 2 dimension where customer 1 lived in New York until **2024-02-01** and in Boston after that. Return revenue (`quantity * unit_price` of `order_items`) from **non-cancelled orders** per `city` **as it was on the order date**. Columns `city`, `revenue`; ordered by city with NULL cities last.

### starter
```sql
CREATE TEMP TABLE dim_customer AS
SELECT customer_id, city, signup_date AS valid_from,
       CASE WHEN customer_id = 1 THEN DATE '2024-02-01' ELSE DATE '9999-12-31' END AS valid_to
FROM customers
UNION ALL
SELECT 1, 'Boston', DATE '2024-02-01', DATE '9999-12-31';

-- your query here
```

### hint
Join orders to the dimension on `customer_id` and `o.order_date >= d.valid_from AND o.order_date < d.valid_to`, filter `o.status <> 'cancelled'`, group by `d.city`.

### solution
```sql
CREATE TEMP TABLE dim_customer AS
SELECT customer_id, city, signup_date AS valid_from,
       CASE WHEN customer_id = 1 THEN DATE '2024-02-01' ELSE DATE '9999-12-31' END AS valid_to
FROM customers
UNION ALL
SELECT 1, 'Boston', DATE '2024-02-01', DATE '9999-12-31';

SELECT d.city, SUM(i.quantity * i.unit_price) AS revenue
FROM orders o
JOIN order_items i ON i.order_id = o.order_id
JOIN dim_customer d ON d.customer_id = o.customer_id
                   AND o.order_date >= d.valid_from AND o.order_date < d.valid_to
WHERE o.status <> 'cancelled'
GROUP BY d.city
ORDER BY d.city NULLS LAST;
```

### explain
Alice's January order lands in New York and her February and July orders in Boston. Joining only on `customer_id` would double count every order of customer 1 (two dimension rows), which is the classic SCD join bug.

## quiz
### Which statement describes type 2?
- [ ] It overwrites the old value
- [x] It keeps every version as its own row with validity dates
- [ ] It keeps only the previous value in an extra column
- [ ] It deletes the old row
> Type 2 preserves complete history, at the cost of more rows and a more careful join.

### Why compare tracked columns with IS DISTINCT FROM?
- [ ] It is faster than <>
- [x] It treats NULL = NULL as "no change", whereas <> yields unknown
- [ ] It ignores case
- [ ] It is required by PostgreSQL
> With `<>`, a NULL on either side makes the comparison NULL, so real changes involving NULLs are missed or phantom changes appear.

### What makes the close-then-insert load safe to re-run?
- [ ] Deleting the dimension first
- [x] After the first run the current row equals staging, so the close step matches nothing and everyone already has a current row
- [ ] Using a bigger warehouse
- [ ] Running it twice in parallel
> That is idempotency: the same input applied again leaves the same table.

### What goes wrong if you join facts to a type 2 dimension on customer_id alone?
- [ ] Nothing, it is correct
- [x] Each fact matches every version of its customer, multiplying rows and revenue
- [ ] Facts with NULL city are dropped
- [ ] The surrogate key changes
> Add the date range to the join, or store the surrogate key in the fact table.

## mistake: Using <> on nullable columns
`city <> 'Boston'` is NULL when city is NULL, so the row is silently skipped. Use `IS DISTINCT FROM`.

## mistake: Tracking every column in SCD2
A frequently changing attribute (last login time) creates a new row for every change and bloats the dimension. Track only attributes whose history matters; keep the rest type 1 or in a fact table.

## mistake: Skipping the integrity tests
A double-run, partial failure or backdated change can leave two current rows or overlapping ranges, and every report then double counts. Run the "zero rows" queries after every load.

## study
- Rebuild the type 2 load with your own staging table, run it twice, and confirm nothing changes the second time.
- Write the three integrity queries and break the table on purpose to see each one fire.
- Read how dbt snapshots (`strategy: check` and `strategy: timestamp`) express the same logic.
- Do the Practice tasks.

## resources
- [Kimball: Slowly changing dimension techniques](https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/) — types 0 to 7
- [dbt snapshots](https://docs.getdbt.com/docs/build/snapshots) — type 2 as a managed feature
- [PostgreSQL MERGE](https://www.postgresql.org/docs/current/sql-merge.html) — official
