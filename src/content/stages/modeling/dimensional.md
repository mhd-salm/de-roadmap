id: dimensional
title: Dimensional modeling (star schema)
level: intermediate
summary: Build a star schema (fact and dimension tables) from the shop data and query it the way analysts do.
keywords: star schema fact table dimension grain surrogate key kimball snowflake date dimension conformed

## explain
**Dimensional modeling** (Kimball) organises analytics data for fast, understandable queries:

- **Fact table**: one row per measurable **event** at a declared **grain** (e.g. one row per order line). Holds numeric **measures** (quantity, amount) and foreign keys to dimensions.
- **Dimension tables**: descriptive context (customer, product, date). Wide, denormalised, with a **surrogate key** (a meaningless integer) rather than relying on source IDs.
- **Star schema**: a fact in the middle, dimensions around it, joined by one hop. (**Snowflake** normalises dimensions further; usually unnecessary.)

### The four-step design process
1. Pick the **business process** (sales).
2. Declare the **grain** (one row per order line). *Never mix grains in one fact.*
3. Choose the **dimensions** (who, what, when, where).
4. Choose the **facts** (measures): prefer additive ones (amount) over non-additive (ratios).

A **date dimension** (one row per day with year, month, weekday, is_weekend) is almost always built, because analysts group by those attributes constantly.

## analogy
The fact table is the receipt roll (what happened); dimensions are the catalogs (who, what, when) you look things up in.

## realWorld
BI tools (Power BI, Looker, Tableau) and semantic layers are designed around star schemas; marts in dbt are usually facts and dimensions.

## takeaways
- Declare the grain first; one grain per fact table.
- Facts hold measures + foreign keys; dimensions hold descriptions.
- Use surrogate keys and a date dimension.
- Star schemas trade storage and duplication for simple, fast queries.

## example: Build dim_product and fact_sales
```sql
CREATE TEMP TABLE dim_product AS
SELECT row_number() OVER (ORDER BY product_id) AS product_key,
       product_id, name, category
FROM products;

CREATE TEMP TABLE fact_sales AS
SELECT oi.order_id, o.order_date, dp.product_key, oi.quantity,
       oi.quantity * oi.unit_price AS amount
FROM order_items oi
JOIN orders o USING (order_id)
JOIN dim_product dp ON dp.product_id = oi.product_id;

SELECT dp.category, SUM(f.amount) AS revenue
FROM fact_sales f JOIN dim_product dp USING (product_key)
GROUP BY dp.category ORDER BY revenue DESC;
```
Grain: one row per order line. The final query is a single join plus a group, the classic star query.

## example: A date dimension
```sql
CREATE TEMP TABLE dim_date AS
SELECT d::date AS date_key,
       EXTRACT(YEAR FROM d)::int AS year,
       EXTRACT(MONTH FROM d)::int AS month,
       to_char(d, 'Dy') AS weekday,
       EXTRACT(ISODOW FROM d) IN (6, 7) AS is_weekend
FROM generate_series('2024-01-01'::date, '2024-01-10'::date, interval '1 day') AS d;

SELECT * FROM dim_date ORDER BY date_key LIMIT 5;
```
`generate_series` creates one row per day, so the calendar attributes are computed once instead of in every query.

## example: Grain matters (counting at the right level)
```sql
-- Line grain: one row per order line, so COUNT(*) counts lines, not orders
SELECT SUM(oi.quantity * oi.unit_price) AS correct_revenue,
       COUNT(*) AS lines,
       COUNT(DISTINCT o.order_id) AS orders
FROM orders o JOIN order_items oi USING (order_id);
```
Counting `orders` from a line-grain join needs `DISTINCT`; `COUNT(*)` would count lines. Mixing grains is the most common modeling bug.

## challenge: easy
From `products`, create a **temp table** `dim_category` with columns `category_key` (1,2,3... in alphabetical order of category) and `category`. The checker reads it back.

### check
```sql
SELECT * FROM dim_category ORDER BY category_key;
```

### solution
```sql
CREATE TEMP TABLE dim_category AS
SELECT row_number() OVER (ORDER BY category)::int AS category_key, category
FROM (SELECT DISTINCT category FROM products) c;
```

## challenge: medium
Create a temp **fact table** `fact_lines` with the grain "one row per order line" and columns `order_id`, `product_id`, `quantity` and `amount` (quantity × unit_price). The checker returns the total amount and the row count.

### check
```sql
SELECT SUM(amount) AS total, COUNT(*) AS lines FROM fact_lines;
```

### solution
```sql
CREATE TEMP TABLE fact_lines AS
SELECT order_id, product_id, quantity, quantity * unit_price AS amount
FROM order_items;
```

## challenge: hard ordered
Using `orders` joined with `order_items` (a star-style query), show revenue by **year and month** of `order_date` for non-cancelled orders as `year`, `month`, `revenue` (rounded to 2), ordered chronologically.

### solution
```sql
SELECT EXTRACT(YEAR FROM o.order_date)::int AS year,
       EXTRACT(MONTH FROM o.order_date)::int AS month,
       ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
FROM orders o JOIN order_items oi USING (order_id)
WHERE o.status <> 'cancelled'
GROUP BY 1, 2 ORDER BY 1, 2;
```

## quiz
### What is the "grain" of a fact table?
- [ ] Its size on disk
- [x] What one row represents
- [ ] Its primary key type
- [ ] Number of columns
> Every measure and dimension must be true at that level.

### Why use surrogate keys in dimensions?
- [ ] They are faster to type
- [x] They isolate the warehouse from changing source IDs and allow history (SCD2)
- [ ] They are required by SQL
- [ ] They save memory only
> Several versions of one customer can coexist with different keys.

### Which is an additive measure?
- [ ] Unit price
- [x] Sales amount
- [ ] Conversion rate
- [ ] Customer age
> Additive measures can be summed across every dimension.

## mistake: Mixed grains in one fact
Putting order-level shipping and line-level amounts in one table double-counts. Use separate facts or allocate.

## mistake: Snowflaking everything
Over-normalised dimensions force many joins. Denormalise dimensions unless there is a strong reason.

## study
- Pick a business process (library loans, bike rentals) and write the grain, dimensions and facts.
- Build a star schema on the sample data and answer five business questions with one join each.

## resources
- [Kimball Group: dimensional modeling techniques](https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/) — the source
- [The Data Warehouse Toolkit (book)](https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/books/data-warehouse-dw-toolkit/) — the standard text
