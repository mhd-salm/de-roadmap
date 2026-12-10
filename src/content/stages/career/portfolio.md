id: portfolio
title: Building a portfolio project
level: beginner
summary: Plan a convincing data engineering project, and write the SQL that proves it works: row counts, quality checks and a business answer.
keywords: portfolio project github readme end to end pipeline reconciliation tests demo resume

## explain
A portfolio project is evidence that you can build something end to end. Hiring managers look for:

1. **A realistic problem and data**: a public API or dataset with real mess (nulls, duplicates, schema changes), not only a clean Kaggle CSV.
2. **An end-to-end pipeline**: ingest → store raw → transform (staging → marts) → serve (dashboard or table), orchestrated and scheduled.
3. **Engineering practices**: Git, tests, data quality checks, idempotent reruns, logging, Docker, CI, infrastructure as code if possible.
4. **Documentation**: a README with an architecture diagram, how to run it, design decisions and trade-offs, what you would do differently.
5. **A result**: a question answered with data (a dashboard or table), with your numbers reconciled.

### Good project shapes
- API → Postgres/DuckDB → dbt → dashboard, scheduled by Airflow/Dagster/Prefect.
- Event stream (Kafka) → lake → warehouse.
- Cloud variant: S3/GCS + Terraform + a managed warehouse (stay on free tier).

### Proof in SQL
Include a `checks.sql` that reconciles layers and asserts the data is sound. Below are patterns you would put in it.

## analogy
A portfolio is a test drive: the car's brochure (CV) says it is fast, the test drive shows it.

## realWorld
Interviewers often ask you to walk through your project: why this design, what broke, how you tested it. Having real answers matters more than the tools used.

## takeaways
- Build end to end with realistic, messy data.
- Show engineering practice: tests, idempotency, CI, docs.
- Reconcile and verify your numbers.
- Explain trade-offs and failures in the README.

## example: Reconciliation between layers
```sql
CREATE TEMP TABLE raw_orders AS SELECT * FROM orders;
CREATE TEMP TABLE mart_orders AS SELECT * FROM orders WHERE status <> 'cancelled';
SELECT (SELECT COUNT(*) FROM raw_orders) AS raw_rows,
       (SELECT COUNT(*) FROM mart_orders) AS mart_rows,
       (SELECT COUNT(*) FROM raw_orders WHERE status = 'cancelled') AS expected_dropped,
       (SELECT COUNT(*) FROM raw_orders) - (SELECT COUNT(*) FROM mart_orders)
         = (SELECT COUNT(*) FROM raw_orders WHERE status = 'cancelled') AS reconciles;
```
Every dropped row is explained: this is the kind of check recruiters love to see.

## example: Assertion queries (zero rows means pass)
```sql
SELECT 'duplicate order_id' AS failed_check, order_id::text AS detail FROM orders GROUP BY order_id HAVING COUNT(*) > 1
UNION ALL
SELECT 'orphan order_items', order_id::text FROM order_items oi WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.order_id = oi.order_id)
UNION ALL
SELECT 'negative price', product_id::text FROM products WHERE price < 0;
```
An empty result means all checks passed; any rows are failures with details.

## example: The business answer
```sql
SELECT date_trunc('month', o.order_date)::date AS month,
       ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue,
       COUNT(DISTINCT o.customer_id) AS active_customers
FROM orders o JOIN order_items oi USING (order_id)
WHERE o.status <> 'cancelled'
GROUP BY 1 ORDER BY 1 LIMIT 6;
```
End the project with a clear business output and state your metric definitions.

## challenge: easy ordered
Write a check that returns the number of orders without any order items, as `orders_without_items`.

### solution
```sql
SELECT COUNT(*) AS orders_without_items FROM orders o
WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.order_id);
```

## challenge: medium ordered
Write an assertion query that returns `customer_id` for customers with **duplicate emails** (should be zero rows for a valid dataset); return the ids ordered.

### solution
```sql
SELECT customer_id FROM customers
WHERE email IN (SELECT email FROM customers GROUP BY email HAVING COUNT(*) > 1)
ORDER BY customer_id;
```

## quiz
### What matters most in a portfolio project?
- [ ] The number of tools used
- [x] An end-to-end pipeline with real data, tests and clear documentation
- [ ] A fancy logo
- [ ] Using the newest framework
> It shows you can deliver and explain engineering.

### What does a reconciliation check show?
- [ ] Style
- [x] That rows moving between layers are accounted for
- [ ] Speed
- [ ] Cost
> It demonstrates correctness.

## mistake: Tutorial clones
Copied projects with clean data show little. Choose your own question and handle the mess.

## mistake: No README
Nobody will run it. Explain architecture, setup, and decisions.

## study
- Pick a public API and sketch the architecture for a project in one diagram.
- Write the `checks.sql` for it before building the transformations.

## resources
- [Data Engineering Zoomcamp (free)](https://github.com/DataTalksClub/data-engineering-zoomcamp) — a full project-based course
- [Awesome public datasets](https://github.com/awesomedata/awesome-public-datasets) — data sources
