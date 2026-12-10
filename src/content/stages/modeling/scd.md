id: scd
title: Slowly changing dimensions (SCD)
level: advanced
summary: Keep history when dimension attributes change: SCD type 1 vs type 2, with MERGE-style updates in SQL.
keywords: scd slowly changing dimension type 1 type 2 history valid_from valid_to is_current merge surrogate key

## explain
Dimension attributes change over time (a customer moves city, a product changes category). What should reports show for past sales: the **old** value or the **new**? The answer is the SCD type:

- **Type 0**: never change.
- **Type 1**: overwrite. Simple, no history; past facts silently show the new value.
- **Type 2**: add a **new row** for each change, with `valid_from`, `valid_to` and `is_current`. Facts link to the version that was current when they happened. The most common way to keep history.
- **Type 3**: keep the previous value in an extra column (limited history).

### SCD2 mechanics
When a tracked attribute changes: (1) **close** the current row (`valid_to = change date`, `is_current = false`), (2) **insert** a new row with a new surrogate key, `valid_from = change date`, `valid_to = NULL` (or 9999-12-31), `is_current = true`.

To find the version for a given date: `valid_from <= d AND (valid_to IS NULL OR d < valid_to)`.

## analogy
Type 1 is correcting a name with an eraser; type 2 is striking through the old line and writing the new one underneath, with dates.

## realWorld
Customer tier, address, sales territory and product category are classic SCD2 attributes, and dbt snapshots implement exactly this.

## takeaways
- Type 1 overwrites, type 2 keeps history with validity ranges.
- Close the old row and insert a new one, in one transaction.
- Join facts to the version valid at the event date.
- Track only the attributes whose history matters.

## example: Applying an SCD2 change
```sql
CREATE TEMP TABLE dim_customer (
  customer_key serial PRIMARY KEY, customer_id int, city text,
  valid_from date, valid_to date, is_current boolean);
INSERT INTO dim_customer (customer_id, city, valid_from, valid_to, is_current)
VALUES (1, 'Paris', '2023-01-01', NULL, true);

-- Customer 1 moves to Lyon on 2024-03-01
UPDATE dim_customer SET valid_to = '2024-03-01', is_current = false
WHERE customer_id = 1 AND is_current;
INSERT INTO dim_customer (customer_id, city, valid_from, valid_to, is_current)
VALUES (1, 'Lyon', '2024-03-01', NULL, true);

SELECT customer_key, city, valid_from, valid_to, is_current FROM dim_customer ORDER BY customer_key;
```
Two rows now exist for customer 1, one per period.

## example: As-of join
```sql
CREATE TEMP TABLE dim_customer (customer_key int, customer_id int, city text, valid_from date, valid_to date);
INSERT INTO dim_customer VALUES (1, 1, 'Paris', '2023-01-01', '2024-03-01'), (2, 1, 'Lyon', '2024-03-01', NULL);
CREATE TEMP TABLE sales (customer_id int, sale_date date, amount int);
INSERT INTO sales VALUES (1, '2024-02-10', 100), (1, '2024-04-05', 50);

SELECT s.sale_date, d.city, s.amount
FROM sales s JOIN dim_customer d
  ON d.customer_id = s.customer_id
 AND s.sale_date >= d.valid_from AND (d.valid_to IS NULL OR s.sale_date < d.valid_to)
ORDER BY s.sale_date;
```
February's sale is attributed to Paris, April's to Lyon: history is preserved.

## example: Detecting changes with IS DISTINCT FROM
```sql
CREATE TEMP TABLE current_dim (customer_id int, city text);
INSERT INTO current_dim VALUES (1, 'Paris'), (2, NULL), (3, 'Rome');
CREATE TEMP TABLE incoming (customer_id int, city text);
INSERT INTO incoming VALUES (1, 'Lyon'), (2, NULL), (3, 'Rome'), (4, 'Oslo');

SELECT i.customer_id,
       CASE WHEN c.customer_id IS NULL THEN 'new' ELSE 'changed' END AS action
FROM incoming i LEFT JOIN current_dim c USING (customer_id)
WHERE c.customer_id IS NULL OR c.city IS DISTINCT FROM i.city
ORDER BY 1;
```
`IS DISTINCT FROM` treats NULL as a value, so `NULL → NULL` is correctly "unchanged" while `<>` would not be.

## challenge: easy ordered
Create the temp table `cust_hist` below and return the **current** row of customer 7 (columns `city`, `valid_from`).

### starter
```sql
CREATE TEMP TABLE cust_hist (customer_id int, city text, valid_from date, valid_to date, is_current boolean);
INSERT INTO cust_hist VALUES (7, 'Rome', '2022-01-01', '2023-06-01', false), (7, 'Milan', '2023-06-01', NULL, true);
```

### solution
```sql
CREATE TEMP TABLE cust_hist (customer_id int, city text, valid_from date, valid_to date, is_current boolean);
INSERT INTO cust_hist VALUES (7, 'Rome', '2022-01-01', '2023-06-01', false), (7, 'Milan', '2023-06-01', NULL, true);
SELECT city, valid_from FROM cust_hist WHERE customer_id = 7 AND is_current;
```

## challenge: medium ordered
Using the same table, return which `city` customer 7 lived in on `2023-01-15` (as a single-row result with column `city`).

### starter
```sql
CREATE TEMP TABLE cust_hist (customer_id int, city text, valid_from date, valid_to date, is_current boolean);
INSERT INTO cust_hist VALUES (7, 'Rome', '2022-01-01', '2023-06-01', false), (7, 'Milan', '2023-06-01', NULL, true);
```

### solution
```sql
CREATE TEMP TABLE cust_hist (customer_id int, city text, valid_from date, valid_to date, is_current boolean);
INSERT INTO cust_hist VALUES (7, 'Rome', '2022-01-01', '2023-06-01', false), (7, 'Milan', '2023-06-01', NULL, true);
SELECT city FROM cust_hist
WHERE customer_id = 7 AND DATE '2023-01-15' >= valid_from AND (valid_to IS NULL OR DATE '2023-01-15' < valid_to);
```

## quiz
### What does SCD type 2 do on a change?
- [ ] Overwrites the old value
- [x] Closes the old row and inserts a new versioned row
- [ ] Deletes history
- [ ] Adds a column
> Both versions remain, with validity dates.

### Why `valid_to` exclusive (`d < valid_to`)?
- [ ] It is faster
- [x] So each date belongs to exactly one version at the boundary
- [ ] Postgres requires it
- [ ] To allow NULLs
> Using inclusive ends on both sides would overlap on the change date.

## mistake: Tracking every column in SCD2
A noisy column (like `last_login`) creates a new row every day. Track only attributes whose history matters.

## mistake: Overlapping validity ranges
Two versions valid on the same date duplicates fact rows on join. Close the old row in the same transaction as the insert.

## study
- Implement SCD2 for `customers.city` using the sample data and a change feed.
- Read how dbt snapshots (`check` and `timestamp` strategies) do the same.

## resources
- [Kimball: slowly changing dimensions](https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/type-2/) — type 2
- [dbt snapshots](https://docs.getdbt.com/docs/build/snapshots) — official
