id: etl-elt
title: ETL vs ELT
level: beginner
summary: Run the same pipeline both ways with DuckDB and see where the transformation happens and why ELT won.
keywords: etl elt extract transform load staging raw warehouse duckdb

## explain
**ETL**: Extract → Transform → Load. Data is cleaned and reshaped *before* it reaches the warehouse, on a separate compute system. **ELT**: Extract → Load → Transform. Raw data lands first, and transformation runs *inside* the warehouse with SQL.

ELT became the default because cloud warehouses have cheap, scalable compute and storage; keeping raw data means you can rebuild models when logic changes, and analysts can contribute in SQL (this is what dbt does).

| | ETL | ELT |
|---|---|---|
| Transform runs | in the pipeline tool | in the warehouse |
| Raw data kept | often not | yes (a raw layer) |
| Change logic | re-extract from source | re-run SQL on raw |
| Good for | strict privacy before load, legacy | analytics warehouses/lakes |

Below you run both shapes in DuckDB: a raw layer loaded unchanged, then SQL builds a clean model.

## analogy
ETL cooks the meal in a separate kitchen and delivers a finished plate. ELT delivers the groceries to your own kitchen and cooks there, so you can change the recipe tomorrow with the same ingredients.

## realWorld
Fivetran/Airbyte load raw tables into Snowflake/BigQuery; dbt transforms them. PII that must not be stored raw is the main reason to transform first.

## takeaways
- ELT loads raw first and transforms with SQL in the warehouse.
- Keep the raw layer: it lets you replay and fix logic.
- ETL still fits when data must be masked or reduced before landing.
- Both are the same steps in a different order.

## example: ELT with DuckDB
```python
import duckdb
con = duckdb.connect()
# L: load raw, unchanged
con.sql("CREATE TABLE raw_orders AS SELECT * FROM read_csv('/data/orders.csv')")
# T: transform with SQL inside the database
con.sql("""
    CREATE TABLE orders_clean AS
    SELECT order_id, customer_id, order_date, lower(status) AS status
    FROM raw_orders WHERE status IS NOT NULL
""")
print(con.sql("SELECT status, COUNT(*) n FROM orders_clean GROUP BY status ORDER BY status").fetchall())
```
`raw_orders` stays untouched, so a bug in the transform costs only a re-run.

## example: ETL in Python
```python
import pandas as pd, duckdb
df = pd.read_csv("/data/orders.csv")                       # E
df["status"] = df["status"].str.lower()                    # T (outside the warehouse)
df = df.dropna(subset=["status"])
con = duckdb.connect()
con.sql("CREATE TABLE orders_clean AS SELECT * FROM df")   # L
print(con.sql("SELECT COUNT(*) FROM orders_clean").fetchone())
```
Same result, but the raw data was never stored, and the transform ran in Python memory.

## example: Row counts reconcile
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE raw AS SELECT * FROM read_csv('/data/orders.csv')")
con.sql("CREATE TABLE clean AS SELECT * FROM raw WHERE status IS NOT NULL")
raw_n = con.sql("SELECT COUNT(*) FROM raw").fetchone()[0]
clean_n = con.sql("SELECT COUNT(*) FROM clean").fetchone()[0]
print(raw_n, clean_n, raw_n - clean_n)
```
A simple reconciliation check: you should be able to explain every dropped row.

## challenge: easy
ELT style: load `/data/products.csv` into a DuckDB table `raw_products` on connection `con`, then create `cheap` containing products with `price < 50`. Set `n` to the number of rows in `cheap`.

### hint
`CREATE TABLE ... AS SELECT * FROM read_csv(...)` then `CREATE TABLE cheap AS SELECT * FROM raw_products WHERE price < 50`.

### solution
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE raw_products AS SELECT * FROM read_csv('/data/products.csv')")
con.sql("CREATE TABLE cheap AS SELECT * FROM raw_products WHERE price < 50")
n = con.sql("SELECT COUNT(*) FROM cheap").fetchone()[0]
```

### check
```python
print(n)
```

### explain
Raw stays; `cheap` is a derived model that can be rebuilt at any time.

## challenge: medium
Create `by_cat`: a list of `(category, revenue)` tuples where revenue = SUM(price*stock) rounded to 2, from `/data/products.csv`, ordered by category, using SQL in DuckDB (`fetchall()`).

### hint
`SELECT category, ROUND(SUM(price*stock),2) FROM read_csv(...) GROUP BY category ORDER BY category`

### solution
```python
import duckdb
by_cat = duckdb.sql("""
    SELECT category, ROUND(SUM(price * stock), 2) AS revenue
    FROM read_csv('/data/products.csv') GROUP BY category ORDER BY category
""").fetchall()
```

### check
```python
print(by_cat)
```

### explain
The transform is plain SQL, which is why analysts can own it in an ELT setup.

## quiz
### Why is keeping a raw layer valuable?
- [ ] It saves disk space
- [x] You can re-run transformations when logic changes without re-extracting
- [ ] It speeds up loading
- [ ] It is required by SQL
> Replayability is the main benefit.

### When might ETL still be right?
- [ ] Never
- [x] When sensitive fields must be removed before data lands
- [ ] When using SQL
- [ ] When data is small
> Masking before load keeps raw PII out of the warehouse.

## mistake: Transforming in the extraction script
Mixing cleaning into the extract step makes it impossible to see what the source really sent. Land raw first.

## mistake: No reconciliation
Dropping rows silently hides bugs. Compare counts between layers.

## study
- Draw your own project's flow as ETL, then as ELT.
- Implement a raw/clean/mart layering with DuckDB on the sample orders.

## resources
- [dbt: what is ELT?](https://www.getdbt.com/blog/what-is-elt-extract-load-transform) — overview
- [DuckDB documentation](https://duckdb.org/docs/stable/) — official
