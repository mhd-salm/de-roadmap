id: views
order: 21
title: Views & Materialized Views
level: advanced
icon: 👁️
prereqs: cte
keywords: create view materialized view refresh virtual table abstraction security
summary: Save queries as reusable virtual tables (views), or store their results for speed (materialized views).

## explain
### Views
A **view** is a **saved query with a name**. You query it like a table, but it stores **no data**: each time you use it, PostgreSQL runs the underlying query.
```sql
CREATE VIEW order_totals AS
SELECT o.order_id, o.customer_id, o.status, SUM(i.quantity * i.unit_price) AS total
FROM orders o JOIN order_items i ON i.order_id = o.order_id
GROUP BY o.order_id;

SELECT * FROM order_totals WHERE total > 300;
```
Benefits:
- **Simplicity**: hide complex joins behind a clear name.
- **Consistency**: everyone uses the same definition of "revenue".
- **Security**: give people access to a view showing only some columns or rows, not to the base tables.
- **Stability**: change the underlying tables while keeping the view's shape the same for apps.

Manage views with `CREATE OR REPLACE VIEW` (you can add columns at the end, but not remove or rename them) and `DROP VIEW`.

### Updatable views
Simple views (one table, no aggregates/DISTINCT/GROUP BY) are **automatically updatable**: INSERT/UPDATE/DELETE on the view change the base table. `WITH CHECK OPTION` stops changes that would make a row disappear from the view.

### Materialized views
A **materialized view** runs the query once and **stores the result** on disk like a table:
```sql
BEGIN;
CREATE MATERIALIZED VIEW category_sales AS
SELECT p.category, SUM(i.quantity * i.unit_price) AS revenue
FROM order_items i JOIN products p ON p.product_id = i.product_id
GROUP BY p.category;

REFRESH MATERIALIZED VIEW category_sales;   -- recompute when the data changes
```
- Reading it is **fast** (no recomputation), and you can add indexes to it.
- Its data is **stale** until you `REFRESH`.
- `REFRESH MATERIALIZED VIEW CONCURRENTLY` avoids blocking readers, but needs a unique index on the view.

### View vs materialized view vs table
| | View | Materialized view | Table |
|---|---|---|---|
| Stores data | no | yes (snapshot) | yes |
| Always up to date | yes | only after REFRESH | yes (you maintain it) |
| Speed of reading | same as the query | fast | fast |
| Use for | abstraction, security | expensive reports, dashboards | source data |

## analogy
A **view** is a **saved search** in your email: click it and it searches again, so it's always current. A **materialized view** is a **printed report**: instant to read, but it only shows what was true when it was printed until you print a new one (REFRESH).

## syntax
```sql
CREATE [OR REPLACE] VIEW name AS SELECT ...;
DROP VIEW [IF EXISTS] name;

CREATE MATERIALIZED VIEW name AS SELECT ... [WITH [NO] DATA];
REFRESH MATERIALIZED VIEW [CONCURRENTLY] name;
DROP MATERIALIZED VIEW name;
```

## realWorld
Companies define business metrics once in views (e.g. `active_customers`, `monthly_revenue`) so every dashboard agrees. Read-only reporting users are often given access only to views. Materialized views pre-compute heavy aggregations for dashboards and are refreshed on a schedule (e.g. every hour with a cron job).

## takeaways
- A view is a named query; it stores no data and is always current.
- Views simplify, standardise and secure access.
- Simple single-table views are updatable.
- Materialized views store results: fast, but stale until REFRESH.
- You can index materialized views.

## example: Create and use a view
```sql
CREATE OR REPLACE VIEW customer_orders AS
SELECT c.customer_id, c.first_name || ' ' || c.last_name AS customer, c.country,
       o.order_id, o.order_date, o.status
FROM customers c
JOIN orders o ON o.customer_id = c.customer_id;

SELECT customer, COUNT(*) AS orders
FROM customer_orders
WHERE status <> 'cancelled'
GROUP BY customer
ORDER BY orders DESC, customer;
```
The view hides the join. Queries against it read like queries against a simple table.

## example: A view is always current
```sql
BEGIN;
CREATE OR REPLACE VIEW low_stock AS
SELECT name, stock FROM products WHERE stock < 20;

UPDATE products SET stock = 5 WHERE name = 'Desk Lamp';
SELECT * FROM low_stock ORDER BY stock;
ROLLBACK;
```
Desk Lamp shows up immediately, because the view re-runs its query. The `BEGIN … ROLLBACK` undoes everything afterwards, so your Lab data stays clean.

## example: Materialized view and REFRESH
```sql
BEGIN;
CREATE MATERIALIZED VIEW category_sales AS
SELECT p.category, SUM(i.quantity * i.unit_price) AS revenue
FROM order_items i JOIN products p ON p.product_id = i.product_id
GROUP BY p.category;

INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (2, 7, 1, 449.00);
SELECT 'before refresh' AS moment, * FROM category_sales WHERE category = 'Furniture';
REFRESH MATERIALIZED VIEW category_sales;
SELECT 'after refresh' AS moment, * FROM category_sales WHERE category = 'Furniture';
ROLLBACK;
```
Open it in the Lab to see both results: Furniture revenue only changes after REFRESH.

## example: Updatable view with CHECK OPTION
```sql
BEGIN;
CREATE OR REPLACE VIEW uk_customers_v AS
SELECT customer_id, first_name, last_name, city, country
FROM customers WHERE country = 'UK'
WITH CHECK OPTION;

UPDATE uk_customers_v SET city = 'Manchester' WHERE first_name = 'Emma';
SELECT first_name, city FROM customers WHERE country = 'UK';
ROLLBACK;
```
Updating the view updated the base table. Trying `SET country = 'USA'` would fail, because the row would leave the view.

## example: Inspect a view's definition
```sql
CREATE OR REPLACE VIEW expensive AS SELECT name, price FROM products WHERE price > 100;
SELECT pg_get_viewdef('expensive', true) AS definition;
```

## challenge: medium
Create a view **`electronics_v`** showing `name` and `price` of all Electronics products. (The checker then runs `SELECT * FROM electronics_v`.)

### check
```sql
SELECT * FROM electronics_v;
```

### solution
```sql
CREATE VIEW electronics_v AS
SELECT name, price FROM products WHERE category = 'Electronics';
```

## challenge: medium
Create a view **`dept_stats`** with one row per department: `department`, `headcount`, `avg_salary` (rounded to 2 decimals).

### check
```sql
SELECT * FROM dept_stats;
```

### solution
```sql
CREATE VIEW dept_stats AS
SELECT department, COUNT(*) AS headcount, ROUND(AVG(salary), 2) AS avg_salary
FROM employees
GROUP BY department;
```

## challenge: hard
Create a **materialized view** `customer_spend` with `customer_id` and `spent` (sum of quantity × unit_price over all their orders). The checker reads it back.

### check
```sql
SELECT * FROM customer_spend;
```

### solution
```sql
CREATE MATERIALIZED VIEW customer_spend AS
SELECT o.customer_id, SUM(i.quantity * i.unit_price) AS spent
FROM orders o JOIN order_items i ON i.order_id = o.order_id
GROUP BY o.customer_id;
```

## quiz
### Does a regular view store data?
- [ ] Yes, a full copy
- [x] No, it re-runs its query each time
- [ ] Only the first 1000 rows
- [ ] Only when indexed
> A view is a stored query, not stored data.

### When does a materialized view's data change?
- [ ] Automatically on every insert
- [x] When you run REFRESH MATERIALIZED VIEW
- [ ] Every hour
- [ ] Never
> PostgreSQL doesn't auto-refresh materialized views. You (or a scheduler) must refresh them.

### Which is a good reason to use a view?
- [ ] To make every query faster
- [x] To give users access to only certain columns or rows
- [ ] To store a backup of a table
- [ ] To replace indexes
> Views provide abstraction and security; they don't make the underlying query faster by themselves.

### What does WITH CHECK OPTION do on an updatable view?
- [ ] Checks the SQL syntax
- [x] Rejects inserts/updates that would produce rows not visible through the view
- [ ] Validates foreign keys
- [ ] Makes the view read-only
> It keeps changes made through the view consistent with the view's WHERE clause.

## mistake: Expecting a view to speed things up
A regular view runs its query every time. If the query is slow, the view is slow. Consider a materialized view or indexes.

## mistake: Forgetting to refresh
Dashboards built on materialized views show old numbers unless REFRESH is scheduled.

## mistake: Stacking views many layers deep
Views of views of views become hard to understand and optimise. Keep the layers shallow.

## study
- Create a view for a metric you care about (e.g. order totals) and use it in several queries.
- Do the "before/after refresh" experiment in the Lab on your own data.
- Try updating through a simple view, then through a view with GROUP BY (it fails), and read the error.
- Do the Practice tasks.
- Read the docs on CREATE VIEW and materialized views.

## resources
- [Views (tutorial)](https://www.postgresql.org/docs/current/tutorial-views.html) — official
- [CREATE VIEW reference](https://www.postgresql.org/docs/current/sql-createview.html) — incl. updatable views
- [Materialized Views](https://www.postgresql.org/docs/current/rules-materializedviews.html) — official explanation
- [REFRESH MATERIALIZED VIEW](https://www.postgresql.org/docs/current/sql-refreshmaterializedview.html) — reference
