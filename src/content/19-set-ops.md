id: set-ops
order: 19
title: UNION, INTERSECT & EXCEPT
level: advanced
icon: ⭕
prereqs: subqueries
keywords: union union all intersect except set operations combine results stack
summary: Stack result sets with UNION, find the overlap with INTERSECT, and find differences with EXCEPT.

## explain
Set operations combine the results of **two whole queries**, stacking rows vertically (joins combine columns horizontally).

| Operator | Returns |
|---|---|
| `A UNION B` | rows in A **or** B, duplicates removed |
| `A UNION ALL B` | all rows from A then B, **duplicates kept** (faster) |
| `A INTERSECT B` | rows in **both** A and B |
| `A EXCEPT B` | rows in A **but not** in B |

`INTERSECT ALL` and `EXCEPT ALL` also exist and keep duplicate counts.

### Rules
1. Both queries must return the **same number of columns**.
2. Matching columns must have **compatible types**.
3. Output column **names come from the first query**.
4. `ORDER BY` and `LIMIT` apply to the **whole combined result**, so put them at the end.
5. For these operators, NULLs count as equal (two NULL rows are duplicates).
6. Precedence: `INTERSECT` binds tighter than `UNION`/`EXCEPT`. Use parentheses when mixing them.

### UNION vs UNION ALL
`UNION` has to sort or hash the rows to remove duplicates. If you know there are no duplicates, or you want to keep them, use **UNION ALL**. It's faster and doesn't hide data.

### Typical uses
- Combining similar data from different tables (e.g. `current_orders` + `archived_orders`).
- Building a list of "all contacts" from customers and employees.
- Comparing two datasets: `A EXCEPT B` and `B EXCEPT A` show what's different.
- Adding a total row to a report (UNION ALL a summary query).

## analogy
Picture **two guest lists**. UNION: everyone invited to either party (each name once). UNION ALL: staple the two lists together. INTERSECT: people invited to both. EXCEPT: people invited to party A who aren't coming to party B.

## syntax
```sql
SELECT col1, col2 FROM a
UNION [ALL] | INTERSECT [ALL] | EXCEPT [ALL]
SELECT col1, col2 FROM b
[ORDER BY ...] [LIMIT ...];
```

## realWorld
Data engineers use UNION ALL to merge monthly or partitioned tables, and EXCEPT to check that a migration copied every row ("source EXCEPT target should be empty"). Analysts use UNION ALL to build reports with subtotal rows or to combine events from several sources into one timeline.

## takeaways
- Set operators stack rows; joins add columns.
- Same column count and compatible types are required.
- UNION removes duplicates; UNION ALL keeps them and is faster.
- INTERSECT = in both; EXCEPT = in the first but not the second.
- ORDER BY goes once, at the very end.

## example: All people in the business
```sql
SELECT first_name || ' ' || last_name AS person, 'customer' AS role FROM customers
UNION ALL
SELECT name, 'employee' FROM employees
ORDER BY role, person;
```
The column names come from the first query; the literal adds a label.

## example: UNION removes duplicates
```sql
SELECT country FROM customers WHERE country IN ('UK', 'USA')
UNION
SELECT 'UK';
```
Compare with UNION ALL in the Lab: you'll see UK and USA repeated.

## example: INTERSECT: customers who had both delivered and pending orders
```sql
SELECT customer_id FROM orders WHERE status = 'delivered'
INTERSECT
SELECT customer_id FROM orders WHERE status = 'pending'
ORDER BY customer_id;
```

## example: EXCEPT: products never ordered
```sql
SELECT product_id FROM products
EXCEPT
SELECT product_id FROM order_items;
```
The same answer as the LEFT JOIN anti-join, written as a set difference.

## example: Report with a total row
```sql
SELECT category, SUM(stock) AS units FROM products GROUP BY category
UNION ALL
SELECT 'TOTAL', SUM(stock) FROM products;
```

## example: Comparing two datasets
```sql
WITH expected(city) AS (VALUES ('London'), ('Paris'), ('Tokyo'), ('Sydney'))
SELECT 'missing from customers' AS issue, city FROM (SELECT city FROM expected EXCEPT SELECT city FROM customers) a
UNION ALL
SELECT 'not expected', city FROM (SELECT city FROM customers WHERE city IS NOT NULL EXCEPT SELECT city FROM expected) b
ORDER BY issue, city;
```
A classic data-validation pattern.

## challenge: easy
Return a single column list of **all distinct cities** that appear for customers **or** that are `'Sydney'` (add Sydney with a second SELECT). Exclude NULL cities.

### solution
```sql
SELECT city FROM customers WHERE city IS NOT NULL
UNION
SELECT 'Sydney';
```

## challenge: medium
Using a set operator, list the `customer_id`s of customers who have **never placed an order**.

### solution
```sql
SELECT customer_id FROM customers
EXCEPT
SELECT customer_id FROM orders;
```

## challenge: medium
Using INTERSECT, find the `product_id`s that were ordered in **both** the first half of 2024 (before July 1) **and** the second half (July 1 or later).

### hint
Each half is a join of orders and order_items with a date filter.

### solution
```sql
SELECT i.product_id FROM order_items i JOIN orders o ON o.order_id = i.order_id WHERE o.order_date < '2024-07-01'
INTERSECT
SELECT i.product_id FROM order_items i JOIN orders o ON o.order_id = i.order_id WHERE o.order_date >= '2024-07-01';
```

## quiz
### Which operator keeps duplicate rows?
- [ ] UNION
- [x] UNION ALL
- [ ] INTERSECT
- [ ] EXCEPT
> UNION ALL simply appends; it doesn't remove duplicates.

### Where do the output column names of a UNION come from?
- [x] The first query
- [ ] The last query
- [ ] Both, concatenated
- [ ] They are always ?column?
> The first SELECT defines the names.

### `SELECT 1 UNION SELECT 'a';` will…
- [ ] return 1 and 'a'
- [x] fail, because the column types aren't compatible
- [ ] return 1 only
- [ ] return '1' and 'a'
> PostgreSQL can't reconcile integer and text here: *invalid input syntax for type integer: "a"*.

### `A EXCEPT B` returns…
- [ ] Rows in B not in A
- [x] Distinct rows in A that are not in B
- [ ] Rows in both
- [ ] All rows of A and B
> EXCEPT is set difference, and order matters: `A EXCEPT B` ≠ `B EXCEPT A`.

## mistake: ORDER BY in the middle
`SELECT … ORDER BY x UNION SELECT …` is a syntax error. Put a single ORDER BY at the end (or wrap a part in parentheses).

## mistake: Using UNION when you need UNION ALL
UNION silently removes legitimate duplicate rows (e.g. two equal payments), and it's slower. Default to UNION ALL unless you want de-duplication.

## mistake: Columns in a different order
`SELECT name, city … UNION SELECT city, name …` puts cities under names without any error if the types match. Keep the column order identical.

## study
- Draw two overlapping circles for each operator and shade the result.
- Rewrite "never ordered" three ways: LEFT JOIN, NOT EXISTS, EXCEPT.
- Practise data validation: compare a table to an edited copy (CREATE TABLE … AS, then change a row) with EXCEPT.
- Do the Practice tasks.
- Read the docs page "Combining Queries".

## resources
- [Combining Queries (UNION, INTERSECT, EXCEPT)](https://www.postgresql.org/docs/current/queries-union.html) — official docs
- [VALUES Lists](https://www.postgresql.org/docs/current/queries-values.html) — inline tables used in the examples
