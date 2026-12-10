id: window
order: 20
title: Window Functions
level: advanced
icon: 🪟
prereqs: cte
keywords: over partition by row_number rank dense_rank lag lead running total moving average ntile first_value frame
summary: Compute rankings, running totals, and comparisons with previous rows, without collapsing rows like GROUP BY does.

## explain
A **window function** computes a value for each row using a *window* (set) of related rows, **while keeping every row** in the output. GROUP BY collapses rows into one per group; window functions don't.

```sql
SELECT name, department, salary,
       AVG(salary) OVER (PARTITION BY department) AS dept_avg
FROM employees;
```
Each employee row stays, with their department's average alongside.

### The OVER clause
```sql
function(...) OVER (
  [PARTITION BY cols]      -- split rows into independent groups (like GROUP BY, but without collapsing)
  [ORDER BY cols]          -- order within each partition
  [frame clause]           -- which rows around the current row to include
)
```
- `OVER ()` with nothing inside means the window is the whole result.
- Window functions are evaluated **after** WHERE/GROUP BY/HAVING, so you **can't filter on them in WHERE**. Wrap the query in a CTE or subquery and filter outside.

### Ranking functions
| Function | Ties 100, 90, 90, 80 give… |
|---|---|
| `ROW_NUMBER()` | 1, 2, 3, 4 (unique; ties broken arbitrarily) |
| `RANK()` | 1, 2, 2, 4 (gaps after ties) |
| `DENSE_RANK()` | 1, 2, 2, 3 (no gaps) |
| `NTILE(n)` | splits rows into *n* roughly equal buckets |
| `PERCENT_RANK()` / `CUME_DIST()` | relative rank between 0 and 1 |

### Offset functions
- `LAG(col, n, default)`: the value from *n* rows **before** (default 1).
- `LEAD(col, n, default)`: the value from *n* rows **after**.
- `FIRST_VALUE(col)`, `LAST_VALUE(col)`, `NTH_VALUE(col, n)`.

### Aggregates as window functions
`SUM`, `AVG`, `COUNT`, `MIN` and `MAX` all work with OVER:
- `SUM(x) OVER (ORDER BY date)` gives a **running total**.
- `SUM(x) OVER (PARTITION BY customer_id)` gives a total per customer on every row.
- `x / SUM(x) OVER ()` gives the share of the grand total.

### Frames
With `ORDER BY` in OVER, the default frame is "from the start of the partition up to the current row (and its ties)", which is why `SUM(...) OVER (ORDER BY …)` gives a running total. You can define your own:
```sql
AVG(x) OVER (ORDER BY d ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)   -- 3-row moving average
```
⚠️ `LAST_VALUE` with the default frame just returns the current row. Use `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.

### Named windows
```sql
SELECT ..., RANK() OVER w, SUM(x) OVER w
FROM t
WINDOW w AS (PARTITION BY a ORDER BY b);
```

## analogy
Imagine each row looking through a **window** at its neighbours. A runner in a race can see where they rank among all runners (RANK), how far behind the person in front they are (LAG), and the total distance covered so far by the team (running SUM), and they still keep their own place in the line.

## syntax
```sql
SELECT col,
       ROW_NUMBER() OVER (PARTITION BY g ORDER BY x DESC) AS rn,
       SUM(v)  OVER (ORDER BY d) AS running_total,
       LAG(v)  OVER (ORDER BY d) AS previous_value
FROM t;
```

## realWorld
Top-N per group ("best-selling product per category"), running totals for finance, month-over-month growth with LAG, de-duplicating records with ROW_NUMBER, sessionising website events, and moving averages for dashboards. Window functions are one of the most valued skills in data-analyst and data-scientist interviews.

## takeaways
- Window functions keep every row; GROUP BY collapses them.
- PARTITION BY = groups; ORDER BY = order inside them; the frame = which neighbours count.
- ROW_NUMBER is unique; RANK leaves gaps; DENSE_RANK doesn't.
- LAG/LEAD compare with previous/next rows.
- Filter on window results in an outer query, not in WHERE.

## example: Department average on every row
```sql
SELECT name, department, salary,
       ROUND(AVG(salary) OVER (PARTITION BY department), 0) AS dept_avg,
       salary - ROUND(AVG(salary) OVER (PARTITION BY department), 0) AS diff
FROM employees
ORDER BY department, salary DESC;
```

## example: ROW_NUMBER vs RANK vs DENSE_RANK
```sql
SELECT name, price,
       ROW_NUMBER() OVER (ORDER BY price DESC) AS row_num,
       RANK()       OVER (ORDER BY price DESC) AS rank,
       DENSE_RANK() OVER (ORDER BY price DESC) AS dense_rank
FROM products
ORDER BY price DESC;
```
Look at the two products priced 199.00 to see the difference.

## example: Top product per category (top-N per group)
```sql
WITH ranked AS (
  SELECT category, name, price,
         ROW_NUMBER() OVER (PARTITION BY category ORDER BY price DESC) AS rn
  FROM products
)
SELECT category, name, price
FROM ranked
WHERE rn = 1
ORDER BY category;
```
The filter on `rn` must happen outside, because window functions can't go in WHERE.

## example: Running total of revenue by date
```sql
WITH daily AS (
  SELECT o.order_date, SUM(i.quantity * i.unit_price) AS revenue
  FROM orders o JOIN order_items i ON i.order_id = o.order_id
  WHERE o.status <> 'cancelled'
  GROUP BY o.order_date
)
SELECT order_date, revenue,
       SUM(revenue) OVER (ORDER BY order_date) AS running_total
FROM daily
ORDER BY order_date;
```

## example: LAG: change from the previous order
```sql
SELECT customer_id, order_id, order_date,
       LAG(order_date) OVER (PARTITION BY customer_id ORDER BY order_date) AS previous_order,
       order_date - LAG(order_date) OVER (PARTITION BY customer_id ORDER BY order_date) AS days_between
FROM orders
ORDER BY customer_id, order_date;
```
NULL for each customer's first order: there's no previous one.

## example: Share of total with OVER ()
```sql
SELECT category,
       SUM(stock) AS units,
       ROUND(100.0 * SUM(stock) / SUM(SUM(stock)) OVER (), 1) AS pct_of_all
FROM products
GROUP BY category
ORDER BY units DESC;
```
`SUM(SUM(stock)) OVER ()`: the inner SUM is the GROUP BY aggregate, and the outer one is a window over all the groups.

## example: Moving average and NTILE
```sql
SELECT order_id, order_date,
       COUNT(*) OVER (ORDER BY order_date ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS rows_in_frame,
       NTILE(4) OVER (ORDER BY order_date) AS quartile
FROM orders
ORDER BY order_date;
```

## challenge: medium
For each product show `name`, `category`, `price`, and `category_max`: the highest price in its category (on every row).

### solution
```sql
SELECT name, category, price, MAX(price) OVER (PARTITION BY category) AS category_max FROM products;
```

## challenge: medium ordered
Rank employees by salary from highest to lowest **within each department** using `RANK()`. Show `department`, `name`, `salary`, `rnk`, ordered by department then rnk.

### solution
```sql
SELECT department, name, salary,
       RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS rnk
FROM employees
ORDER BY department, rnk;
```

## challenge: hard
Find the **two highest-paid employees in each department**. Show `department`, `name`, `salary`.

### hint
ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC) in a CTE, then filter `rn <= 2`.

### solution
```sql
WITH r AS (
  SELECT department, name, salary,
         ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC) AS rn
  FROM employees
)
SELECT department, name, salary FROM r WHERE rn <= 2;
```

## challenge: hard ordered
For each order in `orders`, show `order_id`, `order_date`, and `orders_so_far`: the running count of orders up to and including that date. Order by order_date, order_id.

### hint
`COUNT(*) OVER (ORDER BY order_date)`. All order dates are unique here.

### solution
```sql
SELECT order_id, order_date, COUNT(*) OVER (ORDER BY order_date) AS orders_so_far
FROM orders
ORDER BY order_date, order_id;
```

## quiz
### Main difference between GROUP BY and window functions?
- [ ] Window functions are faster
- [x] Window functions keep every row; GROUP BY returns one row per group
- [ ] GROUP BY can't use SUM
- [ ] Window functions can't be partitioned
> Window functions add calculated columns without collapsing the rows.

### Salaries 100, 90, 90, 80. What does DENSE_RANK give the 80?
- [ ] 4
- [x] 3
- [ ] 2
- [ ] 1
> DENSE_RANK doesn't leave gaps: 1, 2, 2, 3. RANK would give 4.

### Why can't you write `WHERE ROW_NUMBER() OVER (...) = 1`?
- [ ] ROW_NUMBER requires GROUP BY
- [x] Window functions are computed after WHERE, so you need an outer query or CTE
- [ ] It's allowed in PostgreSQL
- [ ] Because of NULLs
> Compute it in a CTE/subquery, then filter in the outer query.

### What does `LAG(price) OVER (ORDER BY order_date)` return for the first row?
- [ ] 0
- [x] NULL (unless a default is given)
- [ ] The same row's price
- [ ] An error
> There's no previous row. `LAG(price, 1, 0)` would return 0 instead.

## mistake: Forgetting ORDER BY inside OVER for running totals
`SUM(x) OVER ()` gives the grand total on every row, not a running total. Add `ORDER BY` in OVER.

## mistake: ROW_NUMBER when ties matter
For "top earner per department", ROW_NUMBER picks one of the tied people at random. Use RANK/DENSE_RANK if every tied winner should appear.

## mistake: LAST_VALUE surprise
With the default frame, `LAST_VALUE(x) OVER (ORDER BY d)` returns the current row's value. Add `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.

## study
- For each ranking function, predict the numbers for the products ordered by price, then run it.
- Solve "top product per category" with DISTINCT ON, with ROW_NUMBER and with a correlated subquery, and compare.
- Build a running total and a 3-row moving average on order revenue.
- Do the Practice tasks.
- Read the official window function tutorial. It's short and excellent.

## resources
- [Tutorial: Window Functions](https://www.postgresql.org/docs/current/tutorial-window.html) — official, very approachable
- [Window Function list](https://www.postgresql.org/docs/current/functions-window.html) — ROW_NUMBER, RANK, LAG…
- [Window Function Calls (frames)](https://www.postgresql.org/docs/current/sql-expressions.html#SYNTAX-WINDOW-FUNCTIONS) — full syntax
- [PostgreSQL Exercises: Window functions](https://pgexercises.com/questions/aggregates/) — practice (later questions)
