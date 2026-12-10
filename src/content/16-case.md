id: case
order: 16
title: CASE Expressions
level: intermediate
icon: 🔀
prereqs: functions, group-by
keywords: case when then else end conditional if bucket pivot categorise
summary: Add if/then/else logic to queries: label rows, build buckets, pivot data and sort conditionally.

## explain
`CASE` is SQL's **if / else if / else**. It's an *expression*, so it produces a value and can be used anywhere a value is allowed: SELECT, WHERE, ORDER BY, GROUP BY, inside aggregates, in UPDATE SET…

### Searched CASE (the most common)
```sql
CASE
  WHEN price >= 200 THEN 'premium'
  WHEN price >= 50  THEN 'mid-range'
  ELSE 'budget'
END
```
- Conditions are checked **top to bottom**; the **first** true one wins, and the rest are skipped.
- If no condition matches and there's no `ELSE`, the result is **NULL**.
- All branches should return compatible types (don't mix text and numbers).

### Simple CASE
It compares one expression against values:
```sql
CASE status
  WHEN 'pending'   THEN 1
  WHEN 'shipped'   THEN 2
  WHEN 'delivered' THEN 3
  ELSE 0
END
```
Note: simple CASE uses `=`, so `WHEN NULL` never matches. Use a searched `WHEN x IS NULL` instead.

### Common patterns
1. **Labelling / bucketing**: price bands, age groups, "high/medium/low".
2. **Conditional aggregation (pivoting)**: turn rows into columns:
   ```sql
   SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered
   ```
   (In PostgreSQL, `COUNT(*) FILTER (WHERE …)` is a neater alternative.)
3. **Custom sort order**: `ORDER BY CASE status WHEN 'pending' THEN 1 WHEN 'shipped' THEN 2 ELSE 3 END`.
4. **Conditional updates**: `UPDATE products SET price = CASE WHEN … THEN … ELSE price END`.
5. **Avoiding errors**: `CASE WHEN qty = 0 THEN NULL ELSE total / qty END`.

## analogy
CASE is a **sorting machine at a post office**: each letter goes through a series of checks ("is it international? → bin A; is it express? → bin B; otherwise → bin C"). The first check that fits decides the bin.

## syntax
```sql
CASE
  WHEN condition1 THEN result1
  [WHEN condition2 THEN result2 ...]
  [ELSE default_result]
END

CASE expression
  WHEN value1 THEN result1
  [...]
  [ELSE default_result]
END
```

## realWorld
Customer segmentation (VIP / regular / new), turning status codes into readable labels, pivot-style reports (one column per month or status), and business rules in UPDATEs (e.g. discount by tier) are all CASE expressions in production SQL.

## takeaways
- CASE returns a value and can go anywhere an expression can.
- The first matching WHEN wins, so order your conditions from most to least specific.
- No match and no ELSE gives NULL.
- `SUM(CASE WHEN … THEN 1 ELSE 0 END)` pivots rows into columns.
- Simple CASE can't match NULL. Use `WHEN x IS NULL`.

## example: Price bands
```sql
SELECT name, price,
       CASE
         WHEN price >= 200 THEN 'premium'
         WHEN price >= 50  THEN 'mid-range'
         ELSE 'budget'
       END AS price_band
FROM products
ORDER BY price DESC;
```

## example: Readable status labels (simple CASE)
```sql
SELECT order_id, status,
       CASE status
         WHEN 'pending'   THEN '⏳ Waiting'
         WHEN 'shipped'   THEN '🚚 On the way'
         WHEN 'delivered' THEN '✅ Delivered'
         ELSE '❌ Cancelled'
       END AS label
FROM orders
ORDER BY order_id;
```

## example: Group by a CASE bucket
```sql
SELECT CASE
         WHEN salary >= 150000 THEN 'high'
         WHEN salary >= 90000  THEN 'medium'
         ELSE 'entry'
       END AS band,
       COUNT(*) AS people,
       ROUND(AVG(salary)) AS avg_salary
FROM employees
GROUP BY band
ORDER BY avg_salary DESC;
```

## example: Pivot: order statuses per customer
```sql
SELECT customer_id,
       SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered,
       SUM(CASE WHEN status = 'shipped'   THEN 1 ELSE 0 END) AS shipped,
       SUM(CASE WHEN status = 'pending'   THEN 1 ELSE 0 END) AS pending,
       SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
FROM orders
GROUP BY customer_id
ORDER BY customer_id;
```

## example: Custom sort order
```sql
SELECT order_id, status, order_date
FROM orders
ORDER BY CASE status
           WHEN 'pending' THEN 1
           WHEN 'shipped' THEN 2
           WHEN 'delivered' THEN 3
           ELSE 4
         END,
         order_date;
```

## example: Conditional UPDATE
```sql
BEGIN;
UPDATE products
SET price = CASE
              WHEN category = 'Electronics' THEN ROUND(price * 0.90, 2)
              WHEN category = 'Furniture'   THEN ROUND(price * 0.95, 2)
              ELSE price
            END
RETURNING name, category, price;
ROLLBACK;
```
`ELSE price` keeps every other product unchanged. Without it, non-matching rows would get NULL, and here the UPDATE would **fail** because price is NOT NULL.

## challenge: easy
Show each product's `name`, `stock`, and a column `availability` that is `'out of stock'` when stock is 0, `'low'` when stock is under 20, otherwise `'ok'`.

### solution
```sql
SELECT name, stock,
       CASE WHEN stock = 0 THEN 'out of stock'
            WHEN stock < 20 THEN 'low'
            ELSE 'ok' END AS availability
FROM products;
```

## challenge: medium
Show each customer's `first_name` and a column `region`: `'Americas'` for USA and Canada, `'Europe'` for UK, Spain, Ireland, France, Germany and Italy, otherwise `'Asia & Middle East'`.

### solution
```sql
SELECT first_name,
       CASE WHEN country IN ('USA','Canada') THEN 'Americas'
            WHEN country IN ('UK','Spain','Ireland','France','Germany','Italy') THEN 'Europe'
            ELSE 'Asia & Middle East' END AS region
FROM customers;
```

## challenge: hard
In **one row**, count products in each price band: `budget` (< 50), `mid` (50 to < 200) and `premium` (≥ 200). Three columns.

### hint
`SUM(CASE WHEN price < 50 THEN 1 ELSE 0 END)` and so on (or `COUNT(*) FILTER (WHERE …)`).

### solution
```sql
SELECT SUM(CASE WHEN price < 50 THEN 1 ELSE 0 END) AS budget,
       SUM(CASE WHEN price >= 50 AND price < 200 THEN 1 ELSE 0 END) AS mid,
       SUM(CASE WHEN price >= 200 THEN 1 ELSE 0 END) AS premium
FROM products;
```

## quiz
### What does a CASE return when no WHEN matches and there's no ELSE?
- [ ] 0
- [ ] An empty string
- [x] NULL
- [ ] An error
> The implicit ELSE is NULL.

### With `CASE WHEN x > 10 THEN 'a' WHEN x > 5 THEN 'b' END`, what is returned when x = 20?
- [x] 'a'
- [ ] 'b'
- [ ] Both
- [ ] NULL
> The first true condition wins; later ones are never checked.

### Does `CASE col WHEN NULL THEN 'missing' END` detect NULLs?
- [ ] Yes
- [x] No: simple CASE compares with `=`, and `NULL = NULL` isn't true
- [ ] Only for text columns
- [ ] Only with ELSE
> Use the searched form: `CASE WHEN col IS NULL THEN 'missing' END`.

### Where can a CASE expression be used?
- [ ] Only in SELECT
- [ ] Only in WHERE
- [x] Anywhere an expression is allowed (SELECT, WHERE, ORDER BY, GROUP BY, aggregates, SET…)
- [ ] Only inside functions
> CASE is just an expression that produces a value.

## mistake: Wrong order of conditions
`WHEN price >= 50 THEN 'mid' WHEN price >= 200 THEN 'premium'` never returns 'premium', because ≥ 200 is also ≥ 50. Put the most specific condition first.

## mistake: Forgetting ELSE in an UPDATE
`SET price = CASE WHEN … THEN … END` sets non-matching rows to NULL. Always add `ELSE price`.

## mistake: Mixing types in branches
`CASE WHEN x THEN 'yes' ELSE 0 END` fails: *invalid input syntax for type integer: "yes"*. Keep every branch the same type.

## study
- Rewrite the pivot example using `COUNT(*) FILTER (WHERE …)` and compare.
- Invent a segmentation for customers (e.g. by number of orders) using CASE + a join.
- Try deliberately wrong condition orders and see the results change.
- Do the Practice tasks.
- Read the docs on conditional expressions.

## resources
- [Conditional Expressions: CASE](https://www.postgresql.org/docs/current/functions-conditional.html#FUNCTIONS-CASE) — official docs
- [Aggregate FILTER clause](https://www.postgresql.org/docs/current/sql-expressions.html#SYNTAX-AGGREGATES) — the modern alternative for pivots
