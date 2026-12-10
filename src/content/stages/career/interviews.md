id: interviews
title: SQL interview patterns
level: intermediate
summary: Practise the problems that data engineering interviews ask again and again: top-N per group, dedupe, gaps, running totals.
keywords: interview sql top n per group dedupe running total gaps and islands second highest consecutive window functions

## explain
Data engineer interviews almost always include SQL. The same patterns recur, so learn each as a template and practise explaining your reasoning aloud.

1. **Top-N per group**: `ROW_NUMBER() OVER (PARTITION BY g ORDER BY x DESC)` then filter `rn <= N`.
2. **Deduplicate**: keep the latest row per key with `ROW_NUMBER()`.
3. **Running total / moving average**: `SUM(x) OVER (ORDER BY d)`.
4. **Compare with previous row**: `LAG()` / `LEAD()`.
5. **Gaps and islands**: group consecutive values with `value - ROW_NUMBER()`.
6. **Anti-join**: rows with no match (`LEFT JOIN ... WHERE b.id IS NULL` or `NOT EXISTS`).
7. **Conditional aggregation**: `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`.
8. **Nth highest** and **median** (`percentile_cont`).

### How to answer
Clarify the grain and ties (ROW_NUMBER vs RANK), handle NULLs, state assumptions, then write the simple correct query before optimising. Think out loud.

## analogy
Interview SQL is like chess openings: a small number of known patterns that cover most games.

## realWorld
The same patterns appear daily at work: latest record per customer, revenue running totals, churn gaps.

## takeaways
- Memorise the eight patterns and when ROW_NUMBER, RANK or DENSE_RANK differs.
- Clarify ties, NULLs and grain first.
- Start simple, then refine.
- Explain your thinking.

## example: Top product per category
```sql
SELECT category, name, price FROM (
  SELECT category, name, price,
         ROW_NUMBER() OVER (PARTITION BY category ORDER BY price DESC, name) AS rn
  FROM products
) t WHERE rn = 1 ORDER BY category;
```
Number rows within each category from the highest price, then keep rank 1.

## example: Running total and previous value
```sql
SELECT order_id, order_date,
       COUNT(*) OVER (ORDER BY order_date, order_id) AS running_orders,
       LAG(order_date) OVER (ORDER BY order_date, order_id) AS previous_order_date
FROM orders ORDER BY order_date, order_id LIMIT 5;
```
Windows let each row see its neighbours without a self-join.

## example: Gaps and islands
```sql
WITH d(n) AS (VALUES (1), (2), (3), (7), (8), (10)),
numbered AS (SELECT n, n - ROW_NUMBER() OVER (ORDER BY n) AS grp FROM d)
SELECT MIN(n) AS start_n, MAX(n) AS end_n, COUNT(*) AS len
FROM numbered GROUP BY grp ORDER BY start_n;
```
Consecutive numbers share the same `n - row_number`, so grouping by it finds each run.

## challenge: easy ordered
Find the **second highest** product price (distinct) as `second_price`.

### solution
```sql
SELECT DISTINCT price AS second_price FROM products ORDER BY price DESC OFFSET 1 LIMIT 1;
```

## challenge: medium ordered
For each customer who has orders, return their **most recent** order as `customer_id`, `order_id`, `order_date` (break date ties by the larger order_id), ordered by customer_id.

### solution
```sql
SELECT customer_id, order_id, order_date FROM (
  SELECT customer_id, order_id, order_date,
         ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date DESC, order_id DESC) AS rn
  FROM orders
) t WHERE rn = 1 ORDER BY customer_id;
```

## challenge: hard ordered
Return customers who **never placed an order**: `customer_id`, ordered by id (use an anti-join).

### solution
```sql
SELECT c.customer_id FROM customers c
LEFT JOIN orders o USING (customer_id)
WHERE o.order_id IS NULL ORDER BY c.customer_id;
```

## quiz
### Difference between RANK and DENSE_RANK on ties?
- [ ] None
- [x] RANK leaves gaps after ties; DENSE_RANK does not
- [ ] DENSE_RANK ignores order
- [ ] RANK removes duplicates
> Values 1,1,2 become ranks 1,1,3 vs 1,1,2.

### Best tool for "latest row per key"?
- [ ] GROUP BY with MAX on every column
- [x] ROW_NUMBER() partitioned by key, ordered by timestamp descending
- [ ] DISTINCT
- [ ] UNION
> It keeps the whole row, not just an aggregate.

## mistake: Forgetting tie-breakers
Without a deterministic `ORDER BY`, results change between runs. Add a tie-break column.

## mistake: Jumping to code
Not clarifying the question leads to a correct answer to the wrong problem. Ask about grain, NULLs and ties first.

## study
- Solve each of the eight patterns on the sample data without looking at the solution.
- Do timed practice on a platform and explain each answer aloud.

## resources
- [PostgreSQL window functions tutorial](https://www.postgresql.org/docs/current/tutorial-window.html) — official
- [DataLemur SQL questions](https://datalemur.com/) — interview-style practice
