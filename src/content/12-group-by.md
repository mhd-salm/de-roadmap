id: group-by
order: 12
title: GROUP BY & HAVING
level: intermediate
icon: 🗂️
prereqs: aggregates
keywords: group by having grouping sets rollup per category buckets
summary: Compute aggregates per group (per category, per customer, per month) and filter groups with HAVING.

## explain
`GROUP BY` splits rows into **groups** that share the same values in the grouping columns, then computes aggregates **per group**. You get one output row per group.

```sql
SELECT category, COUNT(*) AS products, ROUND(AVG(price), 2) AS avg_price
FROM products
GROUP BY category;
```

### The golden rule
Every column in SELECT must either be **in the GROUP BY** or be **inside an aggregate**. (One PostgreSQL exception: if you group by a table's primary key, you can select that table's other columns, because they're determined by the key.)

### Grouping by several columns or expressions
```sql
GROUP BY country, city                 -- one group per (country, city) pair
GROUP BY date_trunc('month', order_date)
GROUP BY EXTRACT(YEAR FROM hire_date)
```
In PostgreSQL you can also `GROUP BY` an output alias or a position (`GROUP BY 1`).

### HAVING: filter groups
`WHERE` filters **rows before** grouping; `HAVING` filters **groups after** aggregation:
```sql
SELECT customer_id, COUNT(*) AS orders
FROM orders
WHERE status <> 'cancelled'        -- row filter
GROUP BY customer_id
HAVING COUNT(*) >= 2;              -- group filter
```
Put conditions in WHERE whenever possible: it's clearer, and fewer rows get grouped.

### The full logical order
1. `FROM` / `JOIN`: build the rows
2. `WHERE`: filter rows
3. `GROUP BY`: form groups
4. `HAVING`: filter groups
5. `SELECT`: compute output columns
6. `DISTINCT`
7. `ORDER BY`
8. `LIMIT` / `OFFSET`

### Subtotals: ROLLUP, CUBE, GROUPING SETS
```sql
GROUP BY ROLLUP (category)    -- one row per category + a grand-total row (category NULL)
```
`GROUPING SETS ((a), (b), ())` lets you list exactly which groupings you want; `CUBE (a, b)` gives every combination.

## analogy
GROUP BY is **sorting a pile of receipts into envelopes**, one envelope per shop, then writing the total on each envelope. HAVING is **throwing away the envelopes** whose total is under a threshold. WHERE is throwing away individual receipts *before* they go into envelopes.

## syntax
```sql
SELECT group_cols, AGG(expr)
FROM table
[WHERE row_condition]
GROUP BY group_cols
[HAVING group_condition]
[ORDER BY ...];
```

## realWorld
"Revenue per month", "orders per customer", "average salary per department", "top categories by sales": nearly every analytics report is a GROUP BY. HAVING finds things like customers with more than N orders, or products with low average ratings.

## takeaways
- One output row per group.
- Selected columns must be grouped or aggregated.
- WHERE filters rows before grouping; HAVING filters groups after.
- You can group by expressions such as `date_trunc('month', …)`.
- ROLLUP adds subtotal and grand-total rows.

## example: Products per category
```sql
SELECT category,
       COUNT(*)              AS products,
       ROUND(AVG(price), 2)  AS avg_price,
       SUM(stock)            AS units_in_stock
FROM products
GROUP BY category
ORDER BY products DESC;
```

## example: Orders per status
```sql
SELECT status, COUNT(*) AS orders
FROM orders
GROUP BY status
ORDER BY orders DESC;
```

## example: Revenue per order
```sql
SELECT order_id,
       SUM(quantity * unit_price) AS order_total,
       SUM(quantity)              AS items
FROM order_items
GROUP BY order_id
ORDER BY order_total DESC;
```

## example: HAVING: repeat customers
```sql
SELECT customer_id, COUNT(*) AS orders
FROM orders
GROUP BY customer_id
HAVING COUNT(*) >= 2
ORDER BY orders DESC, customer_id;
```

## example: WHERE and HAVING together
```sql
SELECT department, COUNT(*) AS people, ROUND(AVG(salary)) AS avg_salary
FROM employees
WHERE hire_date >= '2018-01-01'     -- only people hired since 2018
GROUP BY department
HAVING COUNT(*) >= 2                -- only departments with 2+ such people
ORDER BY avg_salary DESC;
```

## example: Group by month
```sql
SELECT date_trunc('month', order_date)::date AS month,
       COUNT(*) AS orders
FROM orders
GROUP BY month
ORDER BY month;
```
`date_trunc('month', …)` rounds each date down to the first day of its month.

## example: ROLLUP for a grand total
```sql
SELECT COALESCE(category, 'ALL CATEGORIES') AS category,
       SUM(stock) AS units
FROM products
GROUP BY ROLLUP (category)
ORDER BY GROUPING(category), category;
```
The extra row with NULL category is the grand total; COALESCE gives it a label. `GROUPING(category)` is 1 on that total row, which sorts it last.

## challenge: easy
Show each `country` and how many customers come from it (`customers`).

### solution
```sql
SELECT country, COUNT(*) AS customers FROM customers GROUP BY country;
```

## challenge: medium
Show each `department` with its number of employees and its **total salary**, only for departments whose total salary is **more than 200,000**.

### hint
GROUP BY department, then `HAVING SUM(salary) > 200000`.

### solution
```sql
SELECT department, COUNT(*), SUM(salary)
FROM employees
GROUP BY department
HAVING SUM(salary) > 200000;
```

## challenge: medium
For each `product_id` in `order_items`, show the **total quantity sold**, but only for products that sold **3 or more units** in total.

### solution
```sql
SELECT product_id, SUM(quantity) AS units
FROM order_items
GROUP BY product_id
HAVING SUM(quantity) >= 3;
```

## challenge: hard ordered
Count orders **per year and month** of `order_date`, ignoring cancelled orders. Show `year`, `month` (as integers) and `orders`, ordered chronologically.

### hint
`EXTRACT(YEAR FROM order_date)::int`, `EXTRACT(MONTH FROM order_date)::int`, a WHERE for status, and GROUP BY both.

### solution
```sql
SELECT EXTRACT(YEAR FROM order_date)::int AS year,
       EXTRACT(MONTH FROM order_date)::int AS month,
       COUNT(*) AS orders
FROM orders
WHERE status <> 'cancelled'
GROUP BY year, month
ORDER BY year, month;
```

## quiz
### Which clause filters groups after aggregation?
- [ ] WHERE
- [x] HAVING
- [ ] FILTER
- [ ] LIMIT
> HAVING runs after GROUP BY, so it can use aggregates.

### Is this valid? `SELECT category, name, COUNT(*) FROM products GROUP BY category;`
- [ ] Yes
- [x] No: `name` is neither grouped nor aggregated
- [ ] Only with ORDER BY
- [ ] Only if names are unique
> Each category has several names, so which one should be shown? Add `name` to GROUP BY or aggregate it (e.g. `STRING_AGG(name, ', ')`).

### Where should `status <> 'cancelled'` go for best clarity and performance?
- [x] WHERE
- [ ] HAVING
- [ ] GROUP BY
- [ ] ORDER BY
> It's a condition on individual rows, so filter them in WHERE before grouping.

### What extra row does `GROUP BY ROLLUP (category)` add?
- [ ] A row per product
- [x] A grand-total row where category is NULL
- [ ] An average row
- [ ] Nothing
> ROLLUP adds super-aggregate rows; with one column, that's the grand total.

## mistake: Grouping by too much
`GROUP BY category, name` gives one row per product (each name is unique), so nothing gets summarised. Group only by the level you want to report on.

## mistake: Using HAVING instead of WHERE
`HAVING category = 'Home'` works, but it groups every row first and filters afterwards. Put row conditions in WHERE.

## mistake: COUNT(*) after a LEFT JOIN
After a LEFT JOIN, `COUNT(*)` counts the NULL-filled row as 1. Use `COUNT(o.order_id)` to count real matches (see the Joins topics).

## study
- Draw the "envelopes": pick a GROUP BY example and write out which rows fall into each group by hand.
- Turn each example's HAVING into a WHERE (where possible) and explain the difference.
- Build a mini report: revenue per category per month (you'll need a join, so revisit after the JOIN topic).
- Do the Practice tasks.
- Read "GROUP BY and HAVING Clauses" in the docs, including GROUPING SETS.

## resources
- [GROUP BY and HAVING](https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-GROUP) — official docs
- [GROUPING SETS, CUBE, ROLLUP](https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-GROUPING-SETS) — official docs
- [PostgreSQL Exercises: Aggregation](https://pgexercises.com/questions/aggregates/) — free practice problems
