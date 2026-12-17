id: grouping-sets
order: 30
title: Conditional Aggregates, GROUPING SETS, ROLLUP & CUBE
level: expert
icon: 🧮
prereqs: lateral
keywords: filter where aggregate grouping sets rollup cube grouping subtotals grand total pivot conditional aggregation reporting
summary: Count and sum conditionally with FILTER, and produce subtotals and grand totals in one query with GROUPING SETS, ROLLUP and CUBE.

## explain
### FILTER: conditional aggregates
`FILTER (WHERE ...)` limits which rows one aggregate sees, so a single pass can produce many measures side by side, a "manual pivot":

```sql
SELECT COUNT(*)                               AS all_orders,
       COUNT(*) FILTER (WHERE status = 'delivered') AS delivered,
       SUM(x) FILTER (WHERE y > 0)            AS positive_sum
FROM t;
```
It is the clearer, standard form of `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`.

### GROUPING SETS: several GROUP BYs in one query
Reports often need totals at different levels at once: by category, by status, and overall. Instead of three queries glued with `UNION ALL`:

```sql
GROUP BY GROUPING SETS ((category), (status), ())
```
Each set in the list is one grouping. Columns not in the current set come out as `NULL`. The empty set `()` is the grand total.

### ROLLUP and CUBE: shortcuts
- `ROLLUP (a, b)` = sets `(a,b)`, `(a)`, `()`: a hierarchy of subtotals, from detail up to grand total. Ideal for year → month or category → product.
- `CUBE (a, b)` = every combination: `(a,b)`, `(a)`, `(b)`, `()`. Good for cross-tabs where either dimension can be the "total".

### Telling real NULLs from subtotal NULLs
A subtotal row shows `NULL` in the rolled-up column, but a real `NULL` in the data looks the same. `GROUPING(col)` returns **1** when the column was rolled up in that row and **0** otherwise. Use it to label rows:

```sql
CASE WHEN GROUPING(category) = 1 THEN 'ALL' ELSE category END
```

### Why data engineers care
These produce report-ready summary tables in one scan of the data (cheaper in a warehouse than three separate scans). BigQuery, Snowflake, Redshift, Spark SQL, DuckDB and PostgreSQL all support them.

## analogy
A spreadsheet pivot table with the **totals row and totals column switched on**. ROLLUP adds the row subtotals, CUBE adds both row and column totals, and GROUPING() is the little marker saying "this cell is a total, not a missing value".

## syntax
```sql
SELECT a, b, SUM(x), GROUPING(a) AS a_total
FROM t
GROUP BY ROLLUP (a, b);          -- or CUBE (a, b) or GROUPING SETS ((a,b),(a),())
```

## realWorld
Finance dashboards ("revenue by region, subtotal per country, grand total"), BI export tables and daily KPI summaries use ROLLUP and CUBE. Conditional aggregation with FILTER powers funnel counts ("signed up / activated / paid") in a single query.

## takeaways
- `FILTER (WHERE ...)` gives each aggregate its own row condition: one scan, many measures.
- `GROUPING SETS` lists the exact groupings you want; `ROLLUP` builds hierarchical subtotals; `CUBE` builds every combination.
- Rolled-up columns appear as NULL; use `GROUPING(col)` to tell subtotals from real NULLs.
- It replaces `UNION ALL` of several GROUP BY queries.

## example: Several counts in one pass
```sql
SELECT COUNT(*) AS total,
       COUNT(*) FILTER (WHERE status = 'delivered') AS delivered,
       COUNT(*) FILTER (WHERE status IN ('pending','shipped')) AS in_progress,
       ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'cancelled') / COUNT(*), 1) AS pct_cancelled
FROM orders;
```
One scan of `orders` produces four numbers.

## example: Revenue by category with a grand total (ROLLUP)
```sql
SELECT CASE WHEN GROUPING(p.category) = 1 THEN 'ALL' ELSE p.category END AS category,
       SUM(i.quantity * i.unit_price) AS revenue
FROM order_items i JOIN products p ON p.product_id = i.product_id
GROUP BY ROLLUP (p.category)
ORDER BY GROUPING(p.category), p.category;
```
The last row is the grand total.

## example: Category and status subtotals together (GROUPING SETS)
```sql
SELECT p.category, o.status, SUM(i.quantity * i.unit_price) AS revenue
FROM order_items i
JOIN products p ON p.product_id = i.product_id
JOIN orders o ON o.order_id = i.order_id
GROUP BY GROUPING SETS ((p.category), (o.status), ())
ORDER BY p.category NULLS LAST, o.status NULLS LAST;
```
Three reports in one query: per-category rows have a NULL status, per-status rows have a NULL category, and the all-NULL row is the grand total.

## example: CUBE gives every combination
```sql
SELECT p.category, o.status, COUNT(*) AS lines
FROM order_items i
JOIN products p ON p.product_id = i.product_id
JOIN orders o ON o.order_id = i.order_id
GROUP BY CUBE (p.category, o.status)
ORDER BY GROUPING(p.category), GROUPING(o.status), p.category, o.status;
```
`CUBE (a, b)` produces 2² = 4 grouping sets; with 5 columns it would be 32, so use it sparingly.

## example: GROUPING() separates a real NULL from a subtotal
```sql
SELECT city, COUNT(*) AS customers, GROUPING(city) AS is_total
FROM customers
GROUP BY ROLLUP (city)
ORDER BY is_total, city NULLS FIRST;
```
Two customers have a real `NULL` city (`is_total = 0`). The grand total row also shows NULL but has `is_total = 1`.

## challenge: easy ordered
In a single row, return `delivered`, `shipped`, `pending` and `cancelled`: the number of orders with each status, using `FILTER`.

### hint
`COUNT(*) FILTER (WHERE status = 'delivered') AS delivered`, and so on.

### solution
```sql
SELECT COUNT(*) FILTER (WHERE status = 'delivered') AS delivered,
       COUNT(*) FILTER (WHERE status = 'shipped')   AS shipped,
       COUNT(*) FILTER (WHERE status = 'pending')   AS pending,
       COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled
FROM orders;
```

### explain
This is a one-scan "pivot" of statuses into columns.

## challenge: medium ordered
Return revenue (`SUM(quantity * unit_price)` of `order_items`) per product `category` **plus a grand total row** labelled `ALL`. Columns `category`, `revenue`; categories alphabetical with `ALL` last.

### hint
`GROUP BY ROLLUP (p.category)`, label with `CASE WHEN GROUPING(p.category) = 1 THEN 'ALL' ...`, order by `GROUPING(p.category), p.category`.

### solution
```sql
SELECT CASE WHEN GROUPING(p.category) = 1 THEN 'ALL' ELSE p.category END AS category,
       SUM(i.quantity * i.unit_price) AS revenue
FROM order_items i
JOIN products p ON p.product_id = i.product_id
GROUP BY ROLLUP (p.category)
ORDER BY GROUPING(p.category), p.category;
```

### explain
The grand total row has `GROUPING = 1`, so it sorts last and gets the label ALL.

## challenge: hard ordered
Build a report from **non-cancelled** orders with `GROUPING SETS`: revenue per `(category)`, revenue per `(status)` and the grand total. Return `category`, `status`, `revenue` (NULL where not part of the set), ordered by category (NULLs last), then status (NULLs last).

### hint
Join order_items, products and orders, add `WHERE o.status <> 'cancelled'`, then `GROUP BY GROUPING SETS ((p.category), (o.status), ())`.

### solution
```sql
SELECT p.category, o.status, SUM(i.quantity * i.unit_price) AS revenue
FROM order_items i
JOIN products p ON p.product_id = i.product_id
JOIN orders o ON o.order_id = i.order_id
WHERE o.status <> 'cancelled'
GROUP BY GROUPING SETS ((p.category), (o.status), ())
ORDER BY p.category NULLS LAST, o.status NULLS LAST;
```

### explain
Category rows come first (status NULL), then the status rows (category NULL), then the grand total. The grand total equals the sum of either group of rows, a handy sanity check.

## quiz
### What does ROLLUP (a, b) produce?
- [ ] Only (a, b)
- [ ] Every combination of a and b
- [x] The groupings (a, b), (a) and the grand total ()
- [ ] Only the grand total
> ROLLUP builds a hierarchy: detail, then subtotals as you drop columns from the right, then the grand total.

### How do you tell a subtotal's NULL from a real NULL?
- [ ] You cannot
- [x] GROUPING(col) returns 1 for rolled-up columns
- [ ] COUNT(col) is zero
- [ ] Use IS NOT DISTINCT FROM
> GROUPING is designed exactly for this.

### What is `COUNT(*) FILTER (WHERE x > 5)`?
- [ ] A syntax error
- [x] A count of only the rows that satisfy the condition
- [ ] A count of all rows then filtered by HAVING
- [ ] A window function
> FILTER limits the rows seen by that one aggregate.

### CUBE (a, b, c) produces how many grouping sets?
- [ ] 3
- [ ] 6
- [x] 8
- [ ] 9
> 2 to the power of the number of columns.

## mistake: Using ROLLUP column order carelessly
`ROLLUP (year, month)` gives yearly subtotals; `ROLLUP (month, year)` gives monthly subtotals across years, which is rarely what you meant.

## mistake: Mistaking a real NULL for a total
Customers with a NULL city look like the subtotal row in the output. Use `GROUPING()` (or `COALESCE` before grouping) so reports do not mislabel data.

## mistake: CUBE on many columns
The number of grouping sets doubles with each column. Prefer an explicit `GROUPING SETS` list with only the combinations a report needs.

## study
- Rewrite any `UNION ALL` of three GROUP BY queries as one `GROUPING SETS` query and compare plans with EXPLAIN.
- Build a summary table of revenue by month with `ROLLUP` and labels using `GROUPING`.
- Replace a `SUM(CASE WHEN ...)` pivot with `FILTER`.
- Do the Practice tasks.

## resources
- [GROUPING SETS, CUBE, and ROLLUP (PostgreSQL docs)](https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-GROUPING-SETS) — official
- [Aggregate expressions & FILTER](https://www.postgresql.org/docs/current/sql-expressions.html#SYNTAX-AGGREGATES) — official
- [Modern SQL: FILTER](https://modern-sql.com/feature/filter) — conditional aggregates
