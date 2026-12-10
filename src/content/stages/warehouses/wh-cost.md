id: wh-cost
title: Warehouse cost & performance
level: intermediate
summary: Reduce what a query scans: select only needed columns, filter on partitions, pre-aggregate and avoid fan-out.
keywords: cost bytes scanned partition clustering materialized view select star pre-aggregate incremental warehouse credits slot

## explain
Cloud warehouses charge for **compute time** (Snowflake credits, Redshift nodes) or **bytes scanned** (BigQuery on-demand). Either way the levers are similar:

1. **Scan less**: select only needed columns (`SELECT *` reads every column in columnar storage); filter on **partition/cluster** columns so whole blocks are skipped.
2. **Compute less**: **pre-aggregate** heavy joins into summary tables or materialized views; build incrementally (only new data) instead of full rebuilds.
3. **Avoid explosions**: a join that multiplies rows (a many-to-many fan-out) multiplies cost.
4. **Right-size and auto-suspend** compute; set budgets, alerts and query timeouts.
5. **Cache**: identical queries can hit result caches.

Measure before optimising: look at bytes scanned, rows processed and query duration in the warehouse's history (Snowflake QUERY_HISTORY, BigQuery INFORMATION_SCHEMA.JOBS, Redshift system tables).

In this Lab you can reproduce the ideas with Postgres: compare row counts through different plans, and summarise a fact table once for many queries.

## analogy
Paying per page photocopied: copy only the pages you need, and keep one summary sheet instead of re-copying the whole report each time someone asks.

## realWorld
Replacing a dashboard that rescans two years of events every refresh with a daily summary table cut costs by orders of magnitude.

## takeaways
- Cost follows data scanned and compute time.
- Select columns, filter on partitions, pre-aggregate.
- Watch for join fan-out and cross joins.
- Set budgets and monitor expensive queries.

## example: Pre-aggregate once, query many times
```sql
CREATE TEMP TABLE daily_sales AS
SELECT o.order_date, SUM(oi.quantity * oi.unit_price) AS revenue, COUNT(DISTINCT o.order_id) AS orders
FROM orders o JOIN order_items oi USING (order_id)
GROUP BY o.order_date;

SELECT COUNT(*) AS summary_rows,
       (SELECT COUNT(*) FROM order_items) AS detail_rows
FROM daily_sales;
```
Dashboards read the small summary table instead of re-joining and re-aggregating the detail every time.

## example: Join fan-out inflates results and cost
```sql
SELECT
  (SELECT COUNT(*) FROM orders) AS orders,
  (SELECT COUNT(*) FROM orders o JOIN order_items oi USING (order_id)) AS after_join_to_lines,
  (SELECT COUNT(*) FROM orders o JOIN order_items oi USING (order_id) JOIN order_items oi2 USING (order_id)) AS after_second_fanout;
```
Each one-to-many join multiplies rows; joining two many-sides together explodes them. Aggregate before joining.

## example: Aggregate before joining
```sql
WITH line_totals AS (
  SELECT order_id, SUM(quantity * unit_price) AS total FROM order_items GROUP BY order_id
)
SELECT c.country, ROUND(SUM(lt.total), 2) AS revenue
FROM orders o
JOIN line_totals lt USING (order_id)
JOIN customers c USING (customer_id)
GROUP BY c.country ORDER BY c.country;
```
The big table is reduced to one row per order before the next join, so later steps process far fewer rows.

## challenge: easy ordered
Rewrite `SELECT * FROM products` to read **only** `product_id` and `price` for products in category `'Electronics'`, ordered by `product_id`.

### solution
```sql
SELECT product_id, price FROM products WHERE category = 'Electronics' ORDER BY product_id;
```

## challenge: medium ordered
Create a temp summary table `monthly_orders` with `month` (first day of month as date) and `orders` (count) from `orders`, then return all of it ordered by month.

### solution
```sql
CREATE TEMP TABLE monthly_orders AS
SELECT date_trunc('month', order_date)::date AS month, COUNT(*) AS orders
FROM orders GROUP BY 1;
SELECT * FROM monthly_orders ORDER BY month;
```

## quiz
### Why is `SELECT *` costly in a columnar warehouse?
- [ ] It sorts the table
- [x] It reads every column instead of only the needed ones
- [ ] It locks the table
- [ ] It is not allowed
> Column pruning is the main saving.

### What is the best fix for a dashboard that scans two years of raw events on each load?
- [ ] Bigger warehouse
- [x] A pre-aggregated summary table or materialized view
- [ ] More dashboards
- [ ] Remove filters
> Compute once, read cheaply many times.

## mistake: Scaling up instead of fixing the query
A larger warehouse hides a bad query at higher cost. Fix the scan and join first.

## mistake: No budgets or alerts
One runaway query can burn a month's budget. Set resource monitors and timeouts.

## study
- Look up your warehouse's query history view and list the top 5 most expensive queries.
- Convert one slow query to read from a summary table.

## resources
- [Snowflake: query performance](https://docs.snowflake.com/en/user-guide/performance-query) — official
- [BigQuery: optimise query computation](https://cloud.google.com/bigquery/docs/best-practices-performance-compute) — official
