id: distinct
order: 6
title: DISTINCT & Unique Values
level: beginner
icon: 🧬
prereqs: order-limit
keywords: distinct on duplicates unique values count distinct
summary: Remove duplicate rows with DISTINCT, count unique values, and use PostgreSQL's DISTINCT ON.

## explain
A query can return **duplicate rows**. For example, many customers live in the same country. `DISTINCT` removes duplicates from the result.

### SELECT DISTINCT
```sql
SELECT DISTINCT country FROM customers;
```
DISTINCT applies to the **whole row** of selected columns, not just the first column:
```sql
SELECT DISTINCT country, city FROM customers;   -- unique (country, city) pairs
```
Two rows count as duplicates only if **all** the selected columns are equal. For DISTINCT, NULLs are treated as equal to each other, so there's at most one NULL row.

### COUNT(DISTINCT ...)
```sql
SELECT COUNT(DISTINCT country) FROM customers;
```
This counts the number of *different* non-NULL values.

### DISTINCT ON (a PostgreSQL extension)
`DISTINCT ON (expr)` keeps **only the first row of each group** of rows that share `expr`, where "first" is decided by `ORDER BY`:
```sql
SELECT DISTINCT ON (category) category, name, price
FROM products
ORDER BY category, price DESC;   -- most expensive product in each category
```
Rules:
- The `ORDER BY` must **start with** the same expressions as `DISTINCT ON`.
- The remaining ORDER BY columns decide which row in each group is kept.

DISTINCT ON is a neat answer to "the latest order per customer" or "the top product per category". Window functions (later on the roadmap) are the standard SQL way to do the same.

### DISTINCT vs GROUP BY
`SELECT DISTINCT country FROM customers` and `SELECT country FROM customers GROUP BY country` return the same rows. Use DISTINCT to remove duplicates; use GROUP BY when you also want to **aggregate** (count, sum…) per group.

## analogy
DISTINCT is like making a **guest list from a pile of RSVP cards**: if Alice sent three cards, she still appears once on the list. DISTINCT ON is "keep only the **best-ranked** card from each family".

## syntax
```sql
SELECT DISTINCT col1, col2 FROM table;
SELECT COUNT(DISTINCT col) FROM table;
SELECT DISTINCT ON (group_expr) cols FROM table ORDER BY group_expr, tiebreak;
```

## realWorld
Building dropdown filters ("all categories", "all countries"), counting unique visitors (`COUNT(DISTINCT user_id)`), and fetching "the most recent status per device" with DISTINCT ON are everyday tasks in analytics and backend work.

## takeaways
- DISTINCT removes rows that are identical across **all** selected columns.
- `COUNT(DISTINCT col)` counts unique non-NULL values.
- `DISTINCT ON (x)` keeps the first row per `x`, as chosen by `ORDER BY x, …`.
- If you need aggregates per group, use GROUP BY instead.

## example: Unique countries
```sql
SELECT DISTINCT country
FROM customers
ORDER BY country;
```

## example: DISTINCT on two columns
```sql
SELECT DISTINCT country, city
FROM customers
ORDER BY country, city;
```
UAE appears twice: once with Dubai and once with a NULL city. They are different pairs.

## example: Counting unique values
```sql
SELECT COUNT(*) AS customers,
       COUNT(DISTINCT country) AS countries,
       COUNT(DISTINCT city) AS cities
FROM customers;
```
`COUNT(DISTINCT city)` ignores NULL cities.

## example: Which products were ever ordered?
```sql
SELECT DISTINCT product_id
FROM order_items
ORDER BY product_id;
```
Product 12 (Plant Pot) is missing because it was never ordered.

## example: DISTINCT ON: priciest product per category
```sql
SELECT DISTINCT ON (category) category, name, price
FROM products
ORDER BY category, price DESC;
```

## example: DISTINCT ON: each customer's latest order
```sql
SELECT DISTINCT ON (customer_id) customer_id, order_id, order_date, status
FROM orders
ORDER BY customer_id, order_date DESC;
```

## challenge: easy
List each **product category** once.

### solution
```sql
SELECT DISTINCT category FROM products;
```

## challenge: easy
How many **different customers** have placed at least one order? Return a single number.

### hint
Count distinct `customer_id` in `orders`.

### solution
```sql
SELECT COUNT(DISTINCT customer_id) FROM orders;
```

## challenge: medium
List every distinct combination of `department` and whether the employee has a manager. Show `department` and a boolean column `has_manager` (`manager_id IS NOT NULL`).

### solution
```sql
SELECT DISTINCT department, manager_id IS NOT NULL AS has_manager FROM employees;
```

## challenge: hard
Using `DISTINCT ON`, show the **cheapest** product in each category: `category`, `name`, `price`.

### hint
`DISTINCT ON (category)` with `ORDER BY category, price ASC`.

### solution
```sql
SELECT DISTINCT ON (category) category, name, price
FROM products
ORDER BY category, price ASC;
```

## quiz
### `SELECT DISTINCT country, city` removes rows where…
- [ ] country is repeated
- [ ] city is repeated
- [x] both country and city are the same as in another row
- [ ] either column is NULL
> DISTINCT compares the **entire selected row**.

### Which counts unique non-NULL emails?
- [ ] COUNT(email)
- [x] COUNT(DISTINCT email)
- [ ] DISTINCT COUNT(email)
- [ ] COUNT(*)
> `COUNT(DISTINCT expr)` counts the different non-NULL values.

### What decides which row DISTINCT ON keeps for each group?
- [ ] The primary key
- [ ] The first row inserted
- [x] The ORDER BY clause
- [ ] It keeps a random row and you can't control it
> DISTINCT ON keeps the **first** row of each group according to ORDER BY, which must start with the DISTINCT ON expressions. Without further ordering, the choice is unpredictable.

## mistake: DISTINCT applied to "just one column"
`SELECT DISTINCT country, first_name` does not give unique countries. It gives unique (country, first_name) pairs, which here are all different.

## mistake: Hiding a join problem with DISTINCT
If a join produces duplicates you didn't expect, adding DISTINCT may hide a wrong join condition. Fix the join first. DISTINCT also costs sorting or hashing time.

## mistake: DISTINCT ON with a mismatched ORDER BY
`SELECT DISTINCT ON (category) ... ORDER BY price` is an error: *SELECT DISTINCT ON expressions must match initial ORDER BY expressions*.

## study
- Compare `SELECT country FROM customers` with the DISTINCT version: count the rows in each.
- Rewrite "unique countries" with GROUP BY and confirm you get the same result.
- Try DISTINCT ON with different ORDER BY tie-breakers and see which row survives.
- Do the Practice tasks.
- Read the DISTINCT section of the SELECT reference.

## resources
- [SELECT: DISTINCT clause](https://www.postgresql.org/docs/current/sql-select.html#SQL-DISTINCT) — official reference incl. DISTINCT ON
- [Aggregate Functions](https://www.postgresql.org/docs/current/functions-aggregate.html) — COUNT(DISTINCT …)
