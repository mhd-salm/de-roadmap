id: sql-windows-drills
title: SQL drills: windows, dedup, top-N
level: intermediate
summary: Practise the interview staples with DuckDB SQL: dedupe to the latest row, top-N per group, running totals, lag and percent of total.
keywords: sql interview window row_number rank top n per group dedup running total lag lead percent of total duckdb drills

## explain
These five patterns cover a large share of SQL interview questions. They run in DuckDB here, using standard SQL that also works in Postgres, Snowflake and BigQuery.

1. **Dedup keep latest**: `row_number() over (partition by key order by updated_at desc)` then keep `rn = 1`.
2. **Top-N per group**: same idea with `partition by group order by metric desc` and `rn <= N`. Use `dense_rank()` when ties should share a rank.
3. **Running total**: `sum(x) over (order by day)`. Add `rows between unbounded preceding and current row` to be explicit (the default with `order by` is `range`, which treats equal order values as peers).
4. **Change vs previous**: `x - lag(x) over (order by day)`; the first row has no previous value (NULL).
5. **Percent of total**: `x / sum(x) over ()`.

Every example is a single `SELECT` over a small table so you can read the output.

## analogy
A window function looks at neighbouring rows like a spreadsheet formula copied down a column, without collapsing the rows the way `GROUP BY` does.

## realWorld
CDC feeds contain several versions of the same row; analysts need only the latest. Leaderboards, month-over-month change and share-of-total all come from these patterns.

## takeaways
- `row_number()` plus a filter handles dedup and top-N.
- Choose `row_number`, `rank` or `dense_rank` deliberately for ties.
- Running totals need an ORDER BY inside the window.
- `lag` gives the previous row; remember the NULL on the first row.

## example: Dedup keeping the latest
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE cust AS SELECT * FROM (VALUES
 (1,'ana','2024-01-01'::date),(1,'ana b','2024-03-01'),(2,'bo','2024-02-01'),(1,'ana c','2024-02-01')
) t(id, name, updated)""")
print(con.sql("""
SELECT id, name FROM (
  SELECT *, row_number() OVER (PARTITION BY id ORDER BY updated DESC) rn FROM cust)
WHERE rn = 1 ORDER BY id""").fetchall())
```
Customer 1 has three versions; only the newest survives.

## example: Top-2 per department
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE emp AS SELECT * FROM (VALUES
 ('eng','a',100),('eng','b',90),('eng','c',90),('eng','d',50),('ops','e',70),('ops','f',60)
) t(dept, name, pay)""")
print(con.sql("""
SELECT dept, name, pay FROM (
  SELECT *, dense_rank() OVER (PARTITION BY dept ORDER BY pay DESC) r FROM emp)
WHERE r <= 2 ORDER BY dept, pay DESC, name""").fetchall())
```
With `dense_rank`, b and c tie for second and both appear; `row_number` would pick one arbitrarily.

## example: Running total, change and share
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE s AS SELECT * FROM (VALUES (1,10),(2,30),(3,20),(4,40)) t(day, amt)")
for r in con.sql("""
SELECT day, amt,
  sum(amt) OVER (ORDER BY day ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running,
  amt - lag(amt) OVER (ORDER BY day) AS change,
  round(100.0 * amt / sum(amt) OVER (), 1) AS pct
FROM s ORDER BY day""").fetchall(): print(r)
```
The first row has `change` NULL because there is no previous day.

## challenge: easy
With the `orders` table, set `r` to the list of `(customer, order_id)` for each customer's **most recent** order (highest `day`), ordered by customer.

### starter
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE orders AS SELECT * FROM (VALUES
 ('a',1,1),('a',2,5),('b',3,2),('b',4,2),('c',5,9)) t(customer, order_id, day)""")
```

### hint
`row_number() OVER (PARTITION BY customer ORDER BY day DESC, order_id DESC)`; the extra key breaks ties deterministically.

### solution
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE orders AS SELECT * FROM (VALUES
 ('a',1,1),('a',2,5),('b',3,2),('b',4,2),('c',5,9)) t(customer, order_id, day)""")
r = con.sql("""SELECT customer, order_id FROM (
 SELECT *, row_number() OVER (PARTITION BY customer ORDER BY day DESC, order_id DESC) rn FROM orders)
 WHERE rn = 1 ORDER BY customer""").fetchall()
```

### check
```python
print(r)
```

### explain
Always add a tie-breaker to `ORDER BY` inside a window, or the result is nondeterministic.

## challenge: medium
Compute `r` = rows `(day, amt, moving_avg)` where `moving_avg` is the average of the current and previous 2 days, rounded to 2 decimals, ordered by day.

### starter
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE s AS SELECT * FROM (VALUES (1,10),(2,20),(3,60),(4,30),(5,50)) t(day, amt)")
```

### hint
`avg(amt) OVER (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)`

### solution
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE s AS SELECT * FROM (VALUES (1,10),(2,20),(3,60),(4,30),(5,50)) t(day, amt)")
r = con.sql("""SELECT day, amt, round(avg(amt) OVER (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2)
 FROM s ORDER BY day""").fetchall()
```

### check
```python
print(r)
```

### explain
Early rows average fewer values because fewer previous rows exist.

## quiz
### Which function gives tied rows the same rank without gaps?
- [ ] row_number
- [ ] rank
- [x] dense_rank
- [ ] ntile
> rank leaves gaps after ties; dense_rank does not.

### Why add a tie-breaker to ORDER BY in `row_number()`?
- [ ] It is required syntax
- [x] Otherwise equal rows may be ordered differently between runs
- [ ] It speeds up the query
- [ ] It removes NULLs
> Deterministic results matter for dedup.

## mistake: Filtering on a window function in WHERE
Window functions are evaluated after WHERE. Wrap in a subquery or CTE, then filter.

## mistake: Using GROUP BY when you need to keep rows
GROUP BY collapses rows; a window keeps them and adds a computed column.

## study
- Rewrite each drill without looking, on a fresh table.
- Solve five DataLemur or LeetCode SQL window questions, timing yourself.

## resources
- [DuckDB window functions](https://duckdb.org/docs/sql/functions/window_functions) — official
- [DataLemur SQL practice](https://datalemur.com/) — interview questions
