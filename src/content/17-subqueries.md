id: subqueries
order: 17
title: Subqueries
level: advanced
icon: 🪆
prereqs: outer-joins, case
keywords: subquery nested scalar in exists correlated derived table any all lateral
summary: Put queries inside queries: scalar values, IN lists, EXISTS checks, derived tables and correlated subqueries.

## explain
A **subquery** is a SELECT inside another statement, wrapped in parentheses. It lets you use the answer to one question inside another.

### 1. Scalar subquery: one value
It returns exactly **one row, one column**, and can be used like a value:
```sql
SELECT name, price
FROM products
WHERE price > (SELECT AVG(price) FROM products);
```
If it returns more than one row, it's an error; if it returns none, the value is NULL.

### 2. IN / NOT IN: a list of values
```sql
SELECT first_name FROM customers
WHERE customer_id IN (SELECT customer_id FROM orders WHERE status = 'pending');
```
⚠️ `NOT IN (subquery)` returns **no rows** if the subquery contains any NULL. Prefer `NOT EXISTS`.

### 3. EXISTS / NOT EXISTS: is there at least one row?
```sql
SELECT c.first_name
FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id);
```
EXISTS only cares whether a row exists (the `SELECT 1` is a convention). It stops at the first match and handles NULLs safely.

### 4. Correlated subquery
A subquery that **refers to the outer query's row** (like `c.customer_id` above). Conceptually it runs once per outer row:
```sql
SELECT p.name, p.category, p.price
FROM products p
WHERE p.price > (SELECT AVG(p2.price) FROM products p2 WHERE p2.category = p.category);
```
"Products that cost more than the average **of their own category**".

### 5. Derived table: a subquery in FROM
The result of a subquery used as a temporary table. **It must have an alias**:
```sql
SELECT category, avg_price
FROM (SELECT category, AVG(price) AS avg_price FROM products GROUP BY category) AS t
WHERE avg_price > 50;
```

### 6. ANY / ALL
`price > ALL (SELECT price FROM … )` means greater than every value; `= ANY (…)` is the same as IN.

### 7. LATERAL (advanced)
`JOIN LATERAL (subquery)` lets a FROM-subquery refer to columns of earlier tables, e.g. "the 2 most recent orders **per customer**".

### Subquery or JOIN?
Many subqueries can be rewritten as joins. PostgreSQL's planner often turns `IN`/`EXISTS` into efficient semi-joins anyway. Choose whichever reads more clearly; check performance with EXPLAIN when it matters.

## analogy
A subquery is like asking a **helper** a question before you answer your own: "What's the class average?" → *78* → "Now list the students above 78." A correlated subquery is like asking the helper a fresh question **for each student**: "What's the average *in this student's class*?"

## syntax
```sql
WHERE col > (SELECT AGG(x) FROM t)                 -- scalar
WHERE col IN (SELECT x FROM t WHERE ...)           -- list
WHERE EXISTS (SELECT 1 FROM t WHERE t.fk = outer.pk)
FROM (SELECT ...) AS alias                         -- derived table
```

## realWorld
"Customers who bought product X but never product Y", "employees earning more than their department average", "products priced above average": analysts use subqueries constantly, and they're a staple of SQL interviews.

## takeaways
- A scalar subquery must return one row and one column.
- `IN (subquery)` for lists; `EXISTS` for "is there any related row?".
- Prefer `NOT EXISTS` over `NOT IN` (NULL safety).
- Correlated subqueries refer to the outer row.
- Subqueries in FROM need an alias.

## example: Above-average products
```sql
SELECT name, price
FROM products
WHERE price > (SELECT AVG(price) FROM products)
ORDER BY price DESC;
```

## example: Scalar subquery in SELECT
```sql
SELECT name, price,
       ROUND(price - (SELECT AVG(price) FROM products), 2) AS diff_from_avg
FROM products
ORDER BY diff_from_avg DESC;
```

## example: IN with a subquery
```sql
SELECT first_name, last_name
FROM customers
WHERE customer_id IN (
  SELECT o.customer_id
  FROM orders o
  JOIN order_items i ON i.order_id = o.order_id
  JOIN products p ON p.product_id = i.product_id
  WHERE p.category = 'Furniture'
);
```
Customers who bought any furniture. IN removes duplicates naturally.

## example: NOT EXISTS: customers with no orders
```sql
SELECT c.customer_id, c.first_name
FROM customers c
WHERE NOT EXISTS (
  SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id
);
```
The same answer as the LEFT JOIN anti-join from the previous topic.

## example: Correlated: above their category's average
```sql
SELECT p.name, p.category, p.price
FROM products p
WHERE p.price > (
  SELECT AVG(p2.price) FROM products p2 WHERE p2.category = p.category
)
ORDER BY p.category;
```

## example: Derived table
```sql
SELECT t.customer_id, t.order_count
FROM (
  SELECT customer_id, COUNT(*) AS order_count
  FROM orders
  GROUP BY customer_id
) AS t
WHERE t.order_count = (SELECT MAX(cnt) FROM (SELECT COUNT(*) AS cnt FROM orders GROUP BY customer_id) AS x);
```
The customer(s) with the most orders, ties included.

## example: LATERAL: latest 2 orders per customer
```sql
SELECT c.first_name, r.order_id, r.order_date
FROM customers c
CROSS JOIN LATERAL (
  SELECT o.order_id, o.order_date
  FROM orders o
  WHERE o.customer_id = c.customer_id
  ORDER BY o.order_date DESC
  LIMIT 2
) AS r
ORDER BY c.first_name, r.order_date DESC;
```

## challenge: easy
List the `name` and `price` of products that are **more expensive than the 'Office Chair'**.

### hint
Use a scalar subquery: `(SELECT price FROM products WHERE name = 'Office Chair')`.

### solution
```sql
SELECT name, price FROM products
WHERE price > (SELECT price FROM products WHERE name = 'Office Chair');
```

## challenge: medium
List the `first_name` and `last_name` of customers who have **at least one order with status 'shipped'**. Use `EXISTS`.

### solution
```sql
SELECT c.first_name, c.last_name
FROM customers c
WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id AND o.status = 'shipped');
```

## challenge: medium
List employees (`name`, `department`, `salary`) who earn **more than the average salary of their own department**.

### hint
A correlated subquery comparing with `AVG(salary)` where `department = e.department`.

### solution
```sql
SELECT e.name, e.department, e.salary
FROM employees e
WHERE e.salary > (SELECT AVG(e2.salary) FROM employees e2 WHERE e2.department = e.department);
```

## challenge: hard
Find the **product(s) that sold the most units** in total. Show `name` and `units`.

### hint
Build a derived table of units per product, then keep rows where units equals the maximum.

### solution
```sql
SELECT p.name, t.units
FROM (SELECT product_id, SUM(quantity) AS units FROM order_items GROUP BY product_id) t
JOIN products p ON p.product_id = t.product_id
WHERE t.units = (SELECT MAX(u) FROM (SELECT SUM(quantity) AS u FROM order_items GROUP BY product_id) x);
```

## quiz
### What happens if a scalar subquery returns two rows?
- [ ] It uses the first row
- [x] An error: more than one row returned by a subquery used as an expression
- [ ] It returns NULL
- [ ] It returns both values
> Scalar subqueries must return at most one row.

### Why is NOT EXISTS usually safer than NOT IN?
- [ ] It's shorter
- [x] NOT IN returns no rows if the subquery yields a NULL
- [ ] NOT IN isn't supported in PostgreSQL
- [ ] NOT EXISTS returns duplicates
> `x NOT IN (1, NULL)` is never TRUE. NOT EXISTS has no such problem.

### What makes a subquery "correlated"?
- [ ] It uses JOIN
- [x] It references columns from the outer query
- [ ] It's in the FROM clause
- [ ] It uses an aggregate
> Conceptually it's re-evaluated for each outer row.

### What's required for a subquery in FROM?
- [ ] A WHERE clause
- [ ] A LIMIT
- [x] An alias
- [ ] An ORDER BY
> `FROM (SELECT …) AS t`. PostgreSQL 16+ relaxed this, but always aliasing is good practice and portable.

## mistake: NOT IN with NULLs
`WHERE id NOT IN (SELECT manager_id FROM employees)` returns nothing, because one manager_id is NULL. Use NOT EXISTS, or add `WHERE manager_id IS NOT NULL` inside.

## mistake: Scalar subquery that isn't scalar
`WHERE price = (SELECT price FROM products WHERE category = 'Home')` fails when there are several Home products. Use `IN` or an aggregate.

## mistake: Over-nesting
Three levels of nested subqueries are hard to read. CTEs (next topic) let you name each step.

## study
- Solve "customers with no orders" three ways: LEFT JOIN, NOT EXISTS and NOT IN, then add a NULL to see NOT IN break.
- Rewrite the correlated example as a JOIN to a derived table of category averages.
- Practise reading queries "inside-out": run the inner query alone first.
- Do the Practice tasks.
- Read the docs on subquery expressions.

## resources
- [Subquery Expressions (EXISTS, IN, ANY, ALL)](https://www.postgresql.org/docs/current/functions-subquery.html) — official docs
- [Scalar Subqueries](https://www.postgresql.org/docs/current/sql-expressions.html#SQL-SYNTAX-SCALAR-SUBQUERIES) — official docs
- [LATERAL Subqueries](https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-LATERAL) — official docs
- [PostgreSQL Exercises: Subqueries & more](https://pgexercises.com/questions/aggregates/) — practice
