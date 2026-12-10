id: aggregates
order: 11
title: Aggregate Functions
level: intermediate
icon: ∑
prereqs: null, distinct
keywords: count sum avg min max string_agg array_agg filter summary statistics
summary: Summarise many rows into one value with COUNT, SUM, AVG, MIN, MAX, STRING_AGG and FILTER.

## explain
An **aggregate function** takes a set of rows and returns **one value**. Without GROUP BY, the whole result (after WHERE) is one group, so you get exactly one row back.

### The core five
| Function | Returns | NULL handling |
|---|---|---|
| `COUNT(*)` | number of rows | counts every row |
| `COUNT(expr)` | number of non-NULL values | skips NULLs |
| `SUM(expr)` | total | skips NULLs; NULL if there are no rows |
| `AVG(expr)` | arithmetic mean | skips NULLs |
| `MIN(expr)` / `MAX(expr)` | smallest / largest | skips NULLs; works on numbers, text, dates |

### DISTINCT inside aggregates
`COUNT(DISTINCT customer_id)`, `SUM(DISTINCT x)`: the aggregate only uses each different value once.

### Useful PostgreSQL aggregates
- `STRING_AGG(name, ', ' ORDER BY name)`: joins text values into one string.
- `ARRAY_AGG(x ORDER BY x)`: collects values into an array.
- `BOOL_AND(cond)` / `BOOL_OR(cond)`: whether all / any values are true.
- Statistics: `STDDEV(x)`, `VARIANCE(x)`, `PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY x)` (the median).

### The FILTER clause
Aggregate only some of the rows. This is very handy for building several metrics in one query:
```sql
SELECT COUNT(*) AS all_orders,
       COUNT(*) FILTER (WHERE status = 'delivered') AS delivered
FROM orders;
```

### Rules to remember
- You can't mix an aggregate with a plain column unless that column is in GROUP BY: `SELECT name, MAX(price) FROM products` is an error (*column "products.name" must appear in the GROUP BY clause…*).
- You can't use aggregates in `WHERE` (it runs before aggregation). Use `HAVING` (next topic) or a subquery.
- `SUM` of an empty set is **NULL**, not 0. Use `COALESCE(SUM(x), 0)`.
- `AVG` of integers returns `numeric`, so wrap it in `ROUND(AVG(x), 2)` for display.

## analogy
Aggregates are like the **summary row at the bottom of a spreadsheet**: total, average, count, smallest, largest. They squash a whole column into one number.

## syntax
```sql
SELECT COUNT(*), SUM(col), AVG(col), MIN(col), MAX(col),
       STRING_AGG(col::text, ', ' ORDER BY col),
       COUNT(*) FILTER (WHERE condition)
FROM table
[WHERE row_filter];
```

## realWorld
Every KPI on a dashboard (total revenue, number of active users, average order value, latest sign-up date) is an aggregate. Analysts write these all day; FILTER makes "funnel" metrics (signed up → ordered → paid) easy in one query.

## takeaways
- Aggregates collapse many rows into one value.
- `COUNT(*)` counts rows; `COUNT(col)` counts non-NULL values.
- All aggregates except `COUNT(*)` ignore NULLs.
- `FILTER (WHERE …)` aggregates only some rows.
- Plain columns next to aggregates need GROUP BY.

## example: The big five on products
```sql
SELECT COUNT(*)            AS products,
       SUM(stock)          AS total_units,
       ROUND(AVG(price),2) AS avg_price,
       MIN(price)          AS cheapest,
       MAX(price)          AS priciest
FROM products;
```

## example: Total revenue from delivered orders
```sql
SELECT SUM(oi.quantity * oi.unit_price) AS delivered_revenue
FROM order_items oi
WHERE oi.order_id IN (SELECT order_id FROM orders WHERE status = 'delivered');
```
The aggregate works on any expression, here `quantity * unit_price`. (The `IN (SELECT …)` part is a subquery, coming later.)

## example: MIN and MAX on dates and text
```sql
SELECT MIN(signup_date) AS first_signup,
       MAX(signup_date) AS latest_signup,
       MIN(last_name)   AS first_alphabetically
FROM customers;
```

## example: STRING_AGG and ARRAY_AGG
```sql
SELECT STRING_AGG(name, ', ' ORDER BY name) AS electronics_list,
       ARRAY_AGG(price ORDER BY price)      AS prices
FROM products
WHERE category = 'Electronics';
```

## example: Many metrics at once with FILTER
```sql
SELECT COUNT(*)                                     AS all_orders,
       COUNT(*) FILTER (WHERE status = 'delivered') AS delivered,
       COUNT(*) FILTER (WHERE status = 'pending')   AS pending,
       COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled
FROM orders;
```

## example: Median vs average salary
```sql
SELECT ROUND(AVG(salary), 2) AS average,
       PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY salary) AS median
FROM employees;
```
One very high salary pulls the average up. The median is the middle value.

## example: SUM of nothing is NULL
```sql
SELECT SUM(price) AS raw_sum,
       COALESCE(SUM(price), 0) AS safe_sum
FROM products
WHERE category = 'Toys';
```
There are no Toys, so SUM gives NULL; COALESCE turns it into 0.

## challenge: easy
How many products are in the **Electronics** category? Return one number.

### solution
```sql
SELECT COUNT(*) FROM products WHERE category = 'Electronics';
```

## challenge: easy
Return the **total number of units** sold across all `order_items` (the sum of quantity).

### solution
```sql
SELECT SUM(quantity) FROM order_items;
```

## challenge: medium
In one row, return the lowest, highest and average salary (average rounded to 2 decimals) of **Engineering** employees.

### solution
```sql
SELECT MIN(salary), MAX(salary), ROUND(AVG(salary), 2)
FROM employees
WHERE department = 'Engineering';
```

## challenge: hard
In one row, return: the total number of customers, the number with an email, and the number from the **USA**. Use FILTER for the last one.

### hint
`COUNT(*)`, `COUNT(email)`, `COUNT(*) FILTER (WHERE country = 'USA')`

### solution
```sql
SELECT COUNT(*), COUNT(email), COUNT(*) FILTER (WHERE country = 'USA') FROM customers;
```

## quiz
### Which aggregate counts NULLs?
- [x] COUNT(*)
- [ ] COUNT(col)
- [ ] SUM(col)
- [ ] AVG(col)
> `COUNT(*)` counts rows regardless of their values. Every other aggregate skips NULLs.

### What does `SELECT SUM(x) FROM t WHERE false;` return?
- [ ] 0
- [x] NULL
- [ ] No rows
- [ ] An error
> An aggregate without GROUP BY always returns one row; the SUM of an empty set is NULL.

### Why does `SELECT name, MAX(price) FROM products;` fail?
- [ ] MAX doesn't work on numeric
- [x] `name` isn't aggregated or grouped, so PostgreSQL doesn't know which name to show
- [ ] You need an alias
- [ ] It doesn't fail
> Every non-aggregated column must be in GROUP BY. To get the name of the priciest product, use ORDER BY … LIMIT 1 or a subquery.

### How do you compute an aggregate over only some rows, without a WHERE that affects the other columns?
- [ ] HAVING
- [x] FILTER (WHERE …)
- [ ] CASE only
- [ ] It's impossible
> `agg(...) FILTER (WHERE cond)` applies the condition to that aggregate only. (`SUM(CASE WHEN … THEN 1 ELSE 0 END)` is the older equivalent.)

## mistake: Aggregates in WHERE
`WHERE COUNT(*) > 1` is an error, because aggregates don't exist yet when WHERE runs. Use HAVING.

## mistake: AVG over integers in other databases
In PostgreSQL `AVG(int_col)` returns a precise numeric. In some other databases it can truncate. Know your database.

## mistake: COUNT(col) when you meant COUNT(*)
`COUNT(email)` silently skips customers without email. Use `COUNT(*)` to count rows.

## study
- Predict each aggregate's result by looking at the raw data first (`SELECT * FROM products`).
- Rewrite the FILTER example using `SUM(CASE WHEN … THEN 1 ELSE 0 END)` to understand the older pattern.
- Explore `STRING_AGG` with different separators and ORDER BY.
- Do the Practice tasks.
- Skim the aggregate functions table in the official docs.

## resources
- [Aggregate Functions](https://www.postgresql.org/docs/current/functions-aggregate.html) — full list, incl. statistics
- [Aggregate Expressions (FILTER, ORDER BY)](https://www.postgresql.org/docs/current/sql-expressions.html#SYNTAX-AGGREGATES) — official syntax
- [Tutorial: Aggregate Functions](https://www.postgresql.org/docs/current/tutorial-agg.html) — gentle intro
