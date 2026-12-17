id: lateral
order: 29
title: LATERAL Joins & Top-N per Group
level: expert
icon: ↪️
prereqs: recursive-cte
keywords: lateral join cross join lateral left join lateral top n per group unnest generate_series correlated subquery set returning function
summary: Let a subquery in the FROM clause use columns from the tables before it. The clean way to do top-N per group and per-row expansion.

## explain
A subquery in `FROM` normally cannot see the other tables in the same `FROM`. Put the keyword **`LATERAL`** in front of it and it can: it is re-evaluated **for every row** of the table on its left, like a loop.

```sql
SELECT c.first_name, o.order_id
FROM customers c
CROSS JOIN LATERAL (
  SELECT order_id FROM orders
  WHERE customer_id = c.customer_id      -- uses c from the left!
  ORDER BY order_date DESC LIMIT 2
) o;
```
That returns up to **two latest orders per customer**: a `LIMIT` that applies *per group*, which a plain join cannot do.

### Forms
- `CROSS JOIN LATERAL (...)` or `, LATERAL (...)`: drops left rows that produce no right rows (like an inner join).
- `LEFT JOIN LATERAL (...) ON true`: keeps every left row, filling NULLs when the subquery returns nothing. The `ON true` is required syntax.

### Top-N per group: two ways
1. **Window**: `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...)` in a subquery, then `WHERE rn <= N`. Reads the whole table once.
2. **LATERAL**: a `LIMIT N` subquery per group. With an index on `(group_col, sort_col)` it reads only N rows per group, which is far faster when groups are few and tables are big.

### Other uses
- **Set-returning functions** per row: `LATERAL unnest(tags)`, `LATERAL generate_series(start, end)`. For functions, `LATERAL` is optional (implied), but writing it makes the intent clear.
- **Reusing a computed value**: `CROSS JOIN LATERAL (SELECT price * 1.2 AS gross) g`, so `gross` can be used in later columns and filters.
- **Aggregating a related set** with a different grouping than the main query.

## analogy
A normal join is a merge of two finished lists. A lateral join is a **waiter who goes to each table and asks that table a different question**: for every row on the left, a custom mini-query is run with that row's values.

## syntax
```sql
FROM left_table l
[CROSS JOIN | LEFT JOIN] LATERAL (
   SELECT ... FROM other WHERE other.key = l.key ORDER BY ... LIMIT n
) alias [ON true]
```

## realWorld
"Latest 3 events per user", "the most recent price before each order date", "expand each order's date range into one row per day" and "top 5 products per category" are classic LATERAL jobs. Feed and activity APIs use it constantly, and it is a favourite senior-level SQL interview question.

## takeaways
- `LATERAL` lets a FROM-subquery use columns from tables to its left, evaluated once per left row.
- `CROSS JOIN LATERAL` behaves like an inner join; `LEFT JOIN LATERAL ... ON true` keeps all left rows.
- Perfect for `LIMIT N` per group and for expanding set-returning functions.
- Window functions and LATERAL solve top-N per group; LATERAL with a matching index can read much less data.

## example: The two latest orders per customer
```sql
SELECT c.first_name, o.order_id, o.order_date
FROM customers c
CROSS JOIN LATERAL (
  SELECT order_id, order_date FROM orders
  WHERE customer_id = c.customer_id
  ORDER BY order_date DESC
  LIMIT 2
) o
ORDER BY c.customer_id, o.order_date DESC;
```
Customers with no orders disappear, because it is a CROSS JOIN LATERAL.

## example: Keep customers without orders
```sql
SELECT c.customer_id, c.first_name, o.order_id AS latest_order
FROM customers c
LEFT JOIN LATERAL (
  SELECT order_id FROM orders
  WHERE customer_id = c.customer_id
  ORDER BY order_date DESC LIMIT 1
) o ON true
ORDER BY c.customer_id;
```
Customers 13 and 15 who never ordered now appear with `NULL`.

## example: The same top-N with a window function
```sql
SELECT customer_id, order_id, order_date
FROM (
  SELECT customer_id, order_id, order_date,
         ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date DESC) AS rn
  FROM orders
) t
WHERE rn <= 2
ORDER BY customer_id, order_date DESC;
```
Same answer. Windows are usually easier to read; LATERAL can be faster when an index supports the inner query.

## example: Expanding a range into one row per day
```sql
SELECT o.order_id, d::date AS day
FROM (VALUES (1, DATE '2024-03-01', DATE '2024-03-03'),
             (2, DATE '2024-03-10', DATE '2024-03-11')) AS o(order_id, start_day, end_day)
CROSS JOIN LATERAL generate_series(o.start_day, o.end_day, interval '1 day') AS d
ORDER BY 1, 2;
```
Each row's own start and end are fed to `generate_series`. This is how you turn date ranges (subscriptions, hotel stays, SCD validity periods) into daily rows.

## example: Reusing a computed value
```sql
SELECT p.name, g.gross, g.gross > 100 AS expensive
FROM products p
CROSS JOIN LATERAL (SELECT ROUND(p.price * 1.20, 2) AS gross) g
ORDER BY g.gross DESC
LIMIT 5;
```
`g.gross` is computed once and used twice.

## challenge: easy ordered
For customers 1, 2 and 3, return `customer_id` and the `order_id` of their **most recent order** using `CROSS JOIN LATERAL`. Order by `customer_id`.

### hint
Subquery: `SELECT order_id FROM orders WHERE customer_id = c.customer_id ORDER BY order_date DESC LIMIT 1`.

### solution
```sql
SELECT c.customer_id, o.order_id
FROM customers c
CROSS JOIN LATERAL (
  SELECT order_id FROM orders
  WHERE customer_id = c.customer_id
  ORDER BY order_date DESC LIMIT 1
) o
WHERE c.customer_id <= 3
ORDER BY c.customer_id;
```

### explain
The subquery runs once per qualifying customer and sees `c.customer_id` from the left.

## challenge: medium ordered
For each product `category`, return the **two most expensive products**: `category`, `name`, `price`. Order by category, then price descending.

### hint
`FROM (SELECT DISTINCT category FROM products) c CROSS JOIN LATERAL (SELECT name, price FROM products WHERE category = c.category ORDER BY price DESC LIMIT 2) p`.

### solution
```sql
SELECT c.category, p.name, p.price
FROM (SELECT DISTINCT category FROM products) c
CROSS JOIN LATERAL (
  SELECT name, price FROM products
  WHERE category = c.category
  ORDER BY price DESC LIMIT 2
) p
ORDER BY c.category, p.price DESC;
```

### explain
A plain `LIMIT 2` would return two rows in total. LATERAL makes the limit apply per category.

## challenge: hard ordered
For **every customer** (including those without orders), return `customer_id` and `recent_value`: the combined value (quantity × unit_price from `order_items`) of their **two most recent non-cancelled orders**, or 0 if they have none. Order by `customer_id`.

### hint
`LEFT JOIN LATERAL` a subquery that sums over an inner subquery (`ORDER BY order_date DESC LIMIT 2`, filtered with `status <> 'cancelled'`), then `COALESCE(x.v, 0)`.

### solution
```sql
SELECT c.customer_id, COALESCE(x.v, 0) AS recent_value
FROM customers c
LEFT JOIN LATERAL (
  SELECT SUM(t.amt) AS v
  FROM (
    SELECT (SELECT SUM(i.quantity * i.unit_price) FROM order_items i WHERE i.order_id = o.order_id) AS amt
    FROM orders o
    WHERE o.customer_id = c.customer_id AND o.status <> 'cancelled'
    ORDER BY o.order_date DESC
    LIMIT 2
  ) t
) x ON true
ORDER BY c.customer_id;
```

### explain
Customers without orders still get a row because of `LEFT JOIN LATERAL ... ON true`; the aggregate returns NULL for them, which `COALESCE` turns into 0.

## quiz
### What does LATERAL allow?
- [ ] Joining on non-equal conditions
- [x] A FROM-subquery or function to reference columns of tables to its left
- [ ] Running joins in parallel
- [ ] Skipping the ON clause in any join
> The lateral subquery is evaluated for each left row with that row's values available.

### Which keeps left rows that produce no right rows?
- [ ] CROSS JOIN LATERAL
- [x] LEFT JOIN LATERAL (...) ON true
- [ ] INNER JOIN LATERAL ... ON false
- [ ] CROSS JOIN LATERAL ... WHERE true
> CROSS JOIN LATERAL drops them, like an inner join.

### Why does `LIMIT 2` inside a plain (non-lateral) join not give "2 per group"?
- [ ] LIMIT is not allowed in subqueries
- [x] The subquery cannot see the group's key, so it limits the whole result
- [ ] LIMIT only works with ORDER BY RANDOM()
- [ ] It does, nothing is wrong
> Only a correlated (lateral) subquery can run once per group.

### When is LATERAL top-N likely faster than ROW_NUMBER()?
- [ ] Never
- [x] When there are few groups, large groups and an index on (group_col, sort_col)
- [ ] When there is no index
- [ ] Only for tiny tables
> The lateral query can stop after N index entries per group instead of numbering every row.

## mistake: Using CROSS JOIN LATERAL and losing rows
Entities with no related rows vanish silently. If you need them, use `LEFT JOIN LATERAL ... ON true` and handle the NULLs.

## mistake: Forgetting ORDER BY with LIMIT
`LIMIT 2` without `ORDER BY` returns arbitrary rows, so your "latest 2" are random. Always sort inside the lateral subquery.

## mistake: Reaching for LATERAL when a simple join works
LATERAL runs a subquery per row. If an ordinary join or one window function does the job, that is easier to read and plan.

## study
- Rewrite each top-N window query you know (from the Window functions lesson) with LATERAL, and compare the plans with EXPLAIN on a generated 100k-row table.
- Expand date ranges into daily rows with `generate_series`, then count rows per day.
- Do the Practice tasks.

## resources
- [LATERAL Subqueries (PostgreSQL docs)](https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-LATERAL) — official
- [Modern SQL: LATERAL](https://modern-sql.com/feature/lateral) — portable behaviour and examples
- [Use The Index, Luke: Top-N queries](https://use-the-index-luke.com/sql/partial-results/top-n-queries) — why the index matters
