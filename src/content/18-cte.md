id: cte
order: 18
title: CTEs & Recursive Queries
level: advanced
icon: 🧱
prereqs: subqueries
keywords: with common table expression recursive hierarchy tree readable steps
summary: Name the steps of a complex query with WITH, and walk hierarchies and sequences with WITH RECURSIVE.

## explain
A **Common Table Expression (CTE)** is a named, temporary result set defined with `WITH` at the start of a query. It works like a derived table, but it's **named and declared up front**, so complex queries read top-to-bottom like a recipe.

```sql
WITH order_totals AS (
  SELECT order_id, SUM(quantity * unit_price) AS total
  FROM order_items
  GROUP BY order_id
)
SELECT o.order_id, o.status, t.total
FROM orders o
JOIN order_totals t ON t.order_id = o.order_id
WHERE t.total > 300;
```

### Several CTEs
Separate them with commas. Each CTE can use the ones defined before it:
```sql
WITH a AS (...),
     b AS (SELECT ... FROM a ...),
     c AS (SELECT ... FROM b ...)
SELECT * FROM c;
```

### Why use CTEs?
- **Readability**: each step has a meaningful name.
- **Reuse**: reference the same CTE several times in the main query.
- **Recursion**: the only way to write recursive queries.
- **Data-modifying CTEs** (PostgreSQL): `WITH moved AS (DELETE … RETURNING *) INSERT INTO archive SELECT * FROM moved;`

Since PostgreSQL 12, simple CTEs are *inlined* by the planner, so they're as fast as subqueries. You can force a CTE to be computed once with `AS MATERIALIZED`.

### WITH RECURSIVE
A recursive CTE has two parts joined by `UNION ALL`:
1. **Anchor member**: the starting rows.
2. **Recursive member**: a query that refers to the CTE itself and produces the next "level" from the previous one.

PostgreSQL repeats the recursive part, feeding in the rows from the last step, until it produces **no new rows**.

```sql
WITH RECURSIVE chain AS (
  SELECT employee_id, name, manager_id, 1 AS level   -- anchor: the CEO
  FROM employees WHERE manager_id IS NULL
  UNION ALL
  SELECT e.employee_id, e.name, e.manager_id, c.level + 1   -- recursive: direct reports
  FROM employees e
  JOIN chain c ON e.manager_id = c.employee_id
)
SELECT * FROM chain ORDER BY level, name;
```
Uses: org charts, category trees, folder paths, bill of materials, graph walks, and generating sequences.

⚠️ Always make sure the recursion **ends**: there must be a condition (or the data itself) that eventually yields no rows. With cyclic data, track visited nodes, or use the `CYCLE` clause (PostgreSQL 14+).

## analogy
A CTE is like **prepping ingredients in labelled bowls** before cooking: "chopped onions", "sauce", "boiled pasta". The final recipe step just says "combine *sauce* with *pasta*". A recursive CTE is like a **family tree**: start with one ancestor, find their children, then the children's children, until nobody is left.

## syntax
```sql
WITH name1 AS (SELECT ...),
     name2 AS (SELECT ... FROM name1)
SELECT ... FROM name2;

WITH RECURSIVE r AS (
  anchor_query
  UNION ALL
  recursive_query_referencing_r
)
SELECT ... FROM r;
```

## realWorld
Analytics engineers (dbt users especially) write almost everything as chains of CTEs because they're easy to review and debug step by step. Recursive CTEs power org-chart tools, comment threads, product category menus and "all sub-folders" features.

## takeaways
- `WITH name AS (…)` names a temporary result for one query.
- Chain CTEs so each step builds on the previous ones.
- Recursive CTEs = anchor `UNION ALL` recursive part.
- Recursion stops when a step returns no rows, so make sure it terminates.
- CTEs exist only for the duration of that single statement.

## example: Step-by-step analysis
```sql
WITH order_totals AS (
  SELECT order_id, SUM(quantity * unit_price) AS total
  FROM order_items
  GROUP BY order_id
),
customer_totals AS (
  SELECT o.customer_id, COUNT(*) AS orders, SUM(t.total) AS spent
  FROM orders o
  JOIN order_totals t ON t.order_id = o.order_id
  WHERE o.status <> 'cancelled'
  GROUP BY o.customer_id
)
SELECT c.first_name, c.last_name, ct.orders, ct.spent
FROM customer_totals ct
JOIN customers c ON c.customer_id = ct.customer_id
ORDER BY ct.spent DESC
LIMIT 5;
```
The top 5 customers by spending. Each step is easy to test on its own.

## example: Reusing a CTE
```sql
WITH cat AS (
  SELECT category, AVG(price) AS avg_price FROM products GROUP BY category
)
SELECT p.name, p.category, p.price, ROUND(cat.avg_price, 2) AS category_avg,
       ROUND((SELECT AVG(avg_price) FROM cat), 2) AS avg_of_averages
FROM products p
JOIN cat ON cat.category = p.category
ORDER BY p.category, p.price DESC;
```

## example: Recursive: count from 1 to 10
```sql
WITH RECURSIVE nums AS (
  SELECT 1 AS n
  UNION ALL
  SELECT n + 1 FROM nums WHERE n < 10
)
SELECT n FROM nums;
```
`WHERE n < 10` stops the recursion. (In practice, `generate_series(1, 10)` does this too.)

## example: Recursive: the org chart
```sql
WITH RECURSIVE chain AS (
  SELECT employee_id, name, manager_id, 1 AS level, name::text AS path
  FROM employees
  WHERE manager_id IS NULL
  UNION ALL
  SELECT e.employee_id, e.name, e.manager_id, c.level + 1, c.path || ' → ' || e.name
  FROM employees e
  JOIN chain c ON e.manager_id = c.employee_id
)
SELECT level, REPEAT('    ', level - 1) || name AS org_chart, path
FROM chain
ORDER BY path;
```

## example: Recursive: everyone under Michael Ross
```sql
WITH RECURSIVE team AS (
  SELECT employee_id, name FROM employees WHERE name = 'Michael Ross'
  UNION ALL
  SELECT e.employee_id, e.name
  FROM employees e JOIN team t ON e.manager_id = t.employee_id
)
SELECT name FROM team WHERE name <> 'Michael Ross';
```
Direct *and* indirect reports.

## example: Data-modifying CTE
```sql
BEGIN;
WITH cancelled AS (
  DELETE FROM orders WHERE status = 'cancelled' RETURNING order_id, customer_id
)
SELECT COUNT(*) AS removed, ARRAY_AGG(order_id) AS ids FROM cancelled;
ROLLBACK;
```

## challenge: medium
Using a CTE named `product_sales` (product_id and total units sold), list product `name` and `units` for products that sold **more than 3 units**.

### solution
```sql
WITH product_sales AS (
  SELECT product_id, SUM(quantity) AS units FROM order_items GROUP BY product_id
)
SELECT p.name, s.units
FROM product_sales s
JOIN products p ON p.product_id = s.product_id
WHERE s.units > 3;
```

## challenge: medium ordered
Use a recursive CTE to generate the numbers **1 to 5** and their squares (columns `n`, `square`), ordered by n.

### solution
```sql
WITH RECURSIVE nums AS (
  SELECT 1 AS n
  UNION ALL
  SELECT n + 1 FROM nums WHERE n < 5
)
SELECT n, n * n AS square FROM nums ORDER BY n;
```

## challenge: hard
List the `name` of **every employee who reports (directly or indirectly) to Priya Patel**, not including Priya herself.

### hint
Anchor: Priya's row. Recursive step: employees whose manager_id is in the CTE.

### solution
```sql
WITH RECURSIVE team AS (
  SELECT employee_id, name FROM employees WHERE name = 'Priya Patel'
  UNION ALL
  SELECT e.employee_id, e.name FROM employees e JOIN team t ON e.manager_id = t.employee_id
)
SELECT name FROM team WHERE name <> 'Priya Patel';
```

## challenge: hard
For each employee show `name` and `level` in the hierarchy (the CEO is level 1, their reports level 2, and so on).

### solution
```sql
WITH RECURSIVE chain AS (
  SELECT employee_id, name, 1 AS level FROM employees WHERE manager_id IS NULL
  UNION ALL
  SELECT e.employee_id, e.name, c.level + 1 FROM employees e JOIN chain c ON e.manager_id = c.employee_id
)
SELECT name, level FROM chain;
```

## quiz
### How long does a CTE exist?
- [ ] Until the session ends
- [x] Only for the single statement it belongs to
- [ ] Until you DROP it
- [ ] Forever, like a view
> A CTE is part of one statement. Use a view or a temp table to keep a result around.

### What are the two parts of a recursive CTE?
- [ ] SELECT and WHERE
- [x] An anchor query and a recursive query combined with UNION ALL
- [ ] Two separate CTEs
- [ ] A function and a loop
> The anchor gives the starting rows; the recursive part refers to the CTE to produce the next level.

### When does a recursive CTE stop?
- [ ] After 100 iterations
- [x] When the recursive part returns no new rows
- [ ] When it reaches LIMIT
- [ ] Never
> If the data is cyclic or there's no stopping condition, it can loop forever.

### Can a later CTE use an earlier one in the same WITH?
- [x] Yes
- [ ] No
- [ ] Only in recursive CTEs
- [ ] Only with MATERIALIZED
> CTEs listed later can reference those defined before them.

## mistake: Infinite recursion
`SELECT n + 1 FROM nums` without `WHERE n < 10` never stops. Always include a termination condition.

## mistake: Using UNION instead of UNION ALL by default
`UNION` removes duplicates at every step, which costs time. It can help stop cycles, but use `UNION ALL` unless you need that.

## mistake: Expecting a CTE to persist
You can't `SELECT * FROM my_cte` in a later statement. It's gone. Use a VIEW or TEMP TABLE.

## study
- Rewrite a nested-subquery example from the previous topic as a chain of CTEs.
- Debug CTE chains by running `SELECT * FROM step1` before adding the next step.
- Draw the org chart from the recursive example on paper.
- Do the Practice tasks.
- Read "WITH Queries" in the docs, including the recursive section and the CYCLE clause.

## resources
- [WITH Queries (CTEs)](https://www.postgresql.org/docs/current/queries-with.html) — official docs, incl. recursive & data-modifying
- [PostgreSQL Exercises: Recursive queries](https://pgexercises.com/questions/recursive/) — practice
