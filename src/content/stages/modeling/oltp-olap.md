id: oltp-olap
title: OLTP vs OLAP
level: beginner
summary: Compare normalised transactional tables with denormalised analytical ones on the same data.
keywords: oltp olap normalisation denormalisation transaction analytics row store column store wide table

## explain
- **OLTP** (online transaction processing): the application database. Many small reads/writes of single records, strict consistency, **normalised** (3NF) tables to avoid duplication and update anomalies. Example: PostgreSQL behind a shop.
- **OLAP** (online analytical processing): the warehouse. Few, large, read-heavy queries scanning many rows and aggregating, **denormalised** (star schema or wide tables), usually columnar.

| | OLTP | OLAP |
|---|---|---|
| Workload | many tiny transactions | few huge scans |
| Schema | normalised | star / wide |
| Storage | row | column |
| Optimised for | writes, point lookups | aggregations |
| Users | the app | analysts, BI, ML |

**Never run heavy analytics on the production OLTP database**: it slows the application. Replicate (CDC) into a warehouse instead.

## analogy
OLTP is the cash register (record one sale fast). OLAP is the accountant's ledger review (add up a year of sales).

## realWorld
The orders schema in this app is OLTP: `customers`, `orders`, `order_items` and `products` are separate to avoid repeating data. Analytics usually flatten them into one wide table or a star.

## takeaways
- OLTP = normalised, row, small transactions; OLAP = denormalised, column, big scans.
- Separate them: replicate OLTP into a warehouse.
- Denormalisation duplicates data on purpose, to avoid joins.
- Pick by access pattern, not fashion.

## example: The normalised (OLTP) question
```sql
-- find one order's lines: touches few rows, uses keys
SELECT o.order_id, o.status, p.name, oi.quantity
FROM orders o
JOIN order_items oi USING (order_id)
JOIN products p USING (product_id)
WHERE o.order_id = 1
ORDER BY p.name;
```
Typical app query: a handful of rows found by key through several joins.

## example: Flatten into a wide analytic table
```sql
CREATE TEMP TABLE sales_wide AS
SELECT o.order_id, o.order_date, o.status,
       c.country, c.city,
       p.name AS product, p.category,
       oi.quantity, oi.unit_price, oi.quantity * oi.unit_price AS amount
FROM order_items oi
JOIN orders o USING (order_id)
JOIN customers c USING (customer_id)
JOIN products p USING (product_id);

SELECT country, category, ROUND(SUM(amount), 2) AS revenue
FROM sales_wide GROUP BY country, category ORDER BY country, category LIMIT 6;
```
Analysts query one table without joins. The cost: customer and product text is repeated on every row.

## example: Update anomaly
```sql
CREATE TEMP TABLE wide (customer text, city text, amount int);
INSERT INTO wide VALUES ('Ann', 'Paris', 10), ('Ann', 'Paris', 20), ('Ann', 'Paris', 30);
UPDATE wide SET city = 'Lyon' WHERE customer = 'Ann' AND amount = 10;   -- forgot the other rows
SELECT customer, city, COUNT(*) FROM wide GROUP BY 1, 2 ORDER BY 2;
```
In a denormalised table the same fact lives in many rows and can drift. Normalisation removes that risk for OLTP; for OLAP the data is loaded in bulk and never edited by hand.

## challenge: easy ordered
Write the OLAP-style query: total quantity sold per `category` (join `order_items` and `products`), as `category`, `units`, ordered by category.

### solution
```sql
SELECT p.category, SUM(oi.quantity) AS units
FROM order_items oi JOIN products p USING (product_id)
GROUP BY p.category ORDER BY p.category;
```

## challenge: medium
Create a temp table `customer_summary` with one row per customer: `customer_id`, `orders` (count of orders) and `items` (total quantity, 0 if none). The checker returns rows for customers 1 to 5.

### check
```sql
SELECT * FROM customer_summary WHERE customer_id <= 5 ORDER BY customer_id;
```

### solution
```sql
CREATE TEMP TABLE customer_summary AS
SELECT c.customer_id,
       COUNT(DISTINCT o.order_id)::int AS orders,
       COALESCE(SUM(oi.quantity), 0)::int AS items
FROM customers c
LEFT JOIN orders o USING (customer_id)
LEFT JOIN order_items oi USING (order_id)
GROUP BY c.customer_id;
```

## quiz
### Why avoid analytics on the production OLTP database?
- [ ] SQL is different
- [x] Big scans compete with application transactions and slow them down
- [ ] It is illegal
- [ ] It has no data
> Replicate to a warehouse instead.

### Which schema style fits OLAP?
- [ ] 3NF only
- [x] Star schema or wide denormalised tables
- [ ] Key-value
- [ ] No schema
> Fewer joins and columnar scans make aggregation fast.

## mistake: One database for everything
Dashboards slow the website. Separate the workloads.

## mistake: Normalising a warehouse to 3NF
More joins, slower analytics, no benefit. Model for reading.

## study
- Take three OLTP tables and design the star schema for "orders by month, country and category".
- Compare the join count of the same question in both shapes.

## resources
- [Designing Data-Intensive Applications](https://dataintensive.net/) — chapter on storage engines
- [PostgreSQL normalisation basics](https://www.postgresql.org/docs/current/ddl.html) — DDL reference
