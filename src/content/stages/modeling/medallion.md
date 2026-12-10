id: medallion
title: Medallion architecture (bronze, silver, gold)
level: intermediate
summary: Build the three layers in SQL: raw bronze, cleaned and deduplicated silver, and business-ready gold.
keywords: medallion bronze silver gold layers raw clean curated lakehouse dedupe quarantine data quality

## explain
The **medallion** (multi-hop) pattern organises a lake or lakehouse into layers of increasing quality:

- **Bronze**: raw data exactly as received (plus load metadata such as `_loaded_at`, `_source_file`). Append-only; the source of truth for replays. Little or no cleaning.
- **Silver**: cleaned, typed, **deduplicated**, conformed data; bad rows validated or quarantined. Entities such as customers and orders.
- **Gold**: business-ready aggregates, marts and features modeled for reporting (often star schemas or wide tables).

Why: you can rebuild silver and gold from bronze whenever logic changes, each layer has a clear contract and owner, and consumers pick the right trust level. Data quality checks sit between layers; rejected rows go to a **quarantine** table with the reason.

## analogy
Mining: bronze is the raw ore, silver is refined metal, gold is the finished jewellery customers actually buy.

## realWorld
Databricks popularised the term, but the same layering appears in dbt projects (staging → intermediate → marts) and in any warehouse.

## takeaways
- Bronze: raw and replayable; silver: clean and deduplicated; gold: modeled for business use.
- Rebuild downstream layers from bronze when logic changes.
- Quarantine bad rows with a reason instead of dropping them silently.
- Test between layers.

## example: Bronze to silver with dedupe
```sql
CREATE TEMP TABLE bronze_customers (customer_id int, email text, city text, _loaded_at timestamp);
INSERT INTO bronze_customers VALUES
 (1, ' Ann@X.com ', 'Paris', '2024-06-01 10:00'),
 (1, 'ann@x.com', 'Lyon', '2024-06-02 10:00'),
 (2, NULL, 'Rome', '2024-06-01 10:00'),
 (3, 'cy@x.com', 'Oslo', '2024-06-01 10:00');

CREATE TEMP TABLE silver_customers AS
SELECT customer_id, lower(trim(email)) AS email, city
FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY _loaded_at DESC) AS rn FROM bronze_customers) t
WHERE rn = 1 AND email IS NOT NULL;

SELECT * FROM silver_customers ORDER BY customer_id;
```
Customer 1 keeps only the latest record, emails are normalised, and customer 2 (no email) is excluded.

## example: Quarantine instead of dropping
```sql
CREATE TEMP TABLE bronze AS SELECT * FROM (VALUES (1, 10), (2, -5), (3, NULL)) v(id, amount);
CREATE TEMP TABLE quarantine AS
SELECT *, CASE WHEN amount IS NULL THEN 'amount is null' ELSE 'amount negative' END AS reason
FROM bronze WHERE amount IS NULL OR amount < 0;
CREATE TEMP TABLE silver AS SELECT * FROM bronze WHERE amount >= 0;
SELECT 'silver' AS layer, COUNT(*) AS n FROM silver
UNION ALL SELECT 'quarantine', COUNT(*) FROM quarantine ORDER BY layer;
```
Every row is accounted for: 1 + 2 = 3 in total, and each rejected row has a reason.

## example: Gold mart
```sql
CREATE TEMP TABLE gold_daily_revenue AS
SELECT o.order_date, COUNT(DISTINCT o.order_id) AS orders,
       ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
FROM orders o JOIN order_items oi USING (order_id)
WHERE o.status <> 'cancelled'
GROUP BY o.order_date;
SELECT * FROM gold_daily_revenue ORDER BY order_date LIMIT 3;
```
Gold tables answer business questions directly and are cheap to query.

## challenge: easy ordered
Create temp table `bronze_t(id int, v text, loaded int)` with rows (1,'a',1), (1,'b',2), (2,'c',1), then return the **latest** row per id as `id`, `v`, ordered by id.

### solution
```sql
CREATE TEMP TABLE bronze_t (id int, v text, loaded int);
INSERT INTO bronze_t VALUES (1, 'a', 1), (1, 'b', 2), (2, 'c', 1);
SELECT id, v FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY id ORDER BY loaded DESC) AS rn FROM bronze_t) t WHERE rn = 1 ORDER BY id;
```

## challenge: medium ordered
From `products`, build a gold-style summary: `category`, `products` (count), `avg_price` (rounded to 2) and `stock_value` (sum of price x stock, rounded to 2), ordered by category.

### solution
```sql
SELECT category, COUNT(*) AS products, ROUND(AVG(price), 2) AS avg_price, ROUND(SUM(price * stock), 2) AS stock_value
FROM products GROUP BY category ORDER BY category;
```

## quiz
### What belongs in bronze?
- [ ] Only aggregated data
- [x] Raw data as received, with load metadata
- [ ] Final reports
- [ ] Only deduplicated data
> It enables replays and audits.

### Why quarantine rejected rows?
- [ ] To save space
- [x] To keep them for debugging and reprocessing with the reason recorded
- [ ] SQL requires it
- [ ] To speed up gold
> Silent drops hide upstream problems.

## mistake: Cleaning in bronze
You lose the original. Keep bronze raw.

## mistake: Skipping silver and building gold from raw
Every mart repeats cleaning logic and drifts. Conform once in silver.

## study
- Build bronze, silver and gold for the sample orders and write one test per layer boundary.
- Read the Databricks medallion description and map it to dbt layers.

## resources
- [Databricks: medallion architecture](https://www.databricks.com/glossary/medallion-architecture) — overview
- [dbt: how we structure projects](https://docs.getdbt.com/best-practices/how-we-structure/1-guide-overview) — equivalent layering
