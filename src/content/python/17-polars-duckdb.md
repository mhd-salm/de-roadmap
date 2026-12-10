id: polars-duckdb
order: 17
title: DuckDB, Polars & Parquet
level: tool
icon: 🦆
prereqs: pandas-transform
keywords: duckdb polars parquet pyarrow arrow lazy scan columnar sql on files expressions group_by join fast analytics
summary: Run fast SQL on files with DuckDB, use Polars' expression and lazy APIs, and store data efficiently as Parquet.

## explain
pandas is great, but it is single-threaded for most operations and loads everything into memory. Two modern tools are much faster on one machine:

### DuckDB: SQL on anything
DuckDB is an **in-process analytical database** (no server to run), with a PostgreSQL-like SQL dialect. It can query CSV and Parquet files **directly**, and even pandas/Polars DataFrames that are in your Python variables.
```python
import duckdb
duckdb.sql("SELECT status, COUNT(*) FROM '/data/orders.csv' GROUP BY status").df()
con = duckdb.connect()             # in-memory database (or duckdb.connect("shop.duckdb") for a file)
con.sql("CREATE TABLE orders AS SELECT * FROM read_csv('/data/orders.csv')")
```
Results convert with `.df()` (pandas), `.pl()` (Polars), `.fetchall()` (Python tuples). Everything you learned in the SQL lessons works here, including window functions and CTEs.

### Polars: fast DataFrames with expressions
Polars is a DataFrame library written in Rust: multi-threaded, columnar (Arrow), with a consistent **expression** API.
```python
import polars as pl
df = pl.read_csv("/data/order_items.csv")
(df.with_columns((pl.col("quantity") * pl.col("unit_price")).alias("line_total"))
   .group_by("product_id")
   .agg(pl.col("line_total").sum().alias("revenue"))
   .sort("revenue", descending=True))
```
- No index; you refer to columns with `pl.col("name")`.
- `select`, `with_columns`, `filter`, `group_by(...).agg(...)`, `join`, `sort`.
- **Lazy API**: `pl.scan_csv(...)` / `pl.scan_parquet(...)` (or `df.lazy()`) builds a query plan; Polars optimises it (pushes filters and column selection down to the file reader) and runs it on `.collect()`. This lets it process files larger than memory. (In the browser Lab, use `read_csv(...).lazy()`: the browser build of Polars cannot run `scan_*` queries.)

### Parquet
Parquet is a **columnar, compressed, typed** file format (see the Storage stage). Compared with CSV it keeps data types, is much smaller, and lets engines read only the columns and row groups they need.
```python
df.to_parquet("/tmp/orders.parquet")          # pandas (uses pyarrow)
pl_df.write_parquet("/tmp/orders.parquet")    # Polars
duckdb.sql("COPY (SELECT * FROM orders) TO '/tmp/orders.parquet' (FORMAT parquet)")
```

### Which one to use?
- **pandas**: the ecosystem standard; fine for small to medium data; most tutorials and libraries expect it.
- **DuckDB**: when you think in SQL, or want to query files and DataFrames quickly.
- **Polars**: fast DataFrame pipelines, lazy processing of big files.
- **Spark**: data that truly needs a cluster (many TB). Try DuckDB/Polars first.
They all speak **Arrow**, so moving data between them is cheap.

## analogy
pandas is a reliable family car. Polars and DuckDB are sports cars built on the same roads (Arrow and Parquet): same destinations, far less time, and they still fit in your garage (one machine).

## realWorld
Many teams now run medium-sized transformations with DuckDB or Polars instead of Spark because they are simpler and cheaper. DuckDB is also used to query Parquet files in data lakes directly, to test dbt models locally, and as the engine behind analytics in notebooks and small services.

## takeaways
- DuckDB runs SQL directly on CSV/Parquet files and DataFrames, with no server.
- Polars uses expressions (`pl.col(...)`) and has a lazy API that optimises the whole query.
- Parquet keeps types, compresses well and allows column/row-group skipping.
- Results move between pandas, Polars, DuckDB and Arrow cheaply.
- Reach for a cluster only when one machine with DuckDB/Polars is truly not enough.

## example: DuckDB SQL directly on a CSV file
```python
import duckdb
result = duckdb.sql("""
    SELECT status, COUNT(*) AS orders
    FROM read_csv('/data/orders.csv')
    GROUP BY status
    ORDER BY orders DESC, status
""")
print(result)
result.df()
```
No loading step and no server: DuckDB reads the file, infers the column types and runs the query. `.df()` converts the result to pandas.

## example: DuckDB joins and window functions
```python
import duckdb
con = duckdb.connect()
for t in ["orders", "order_items", "customers"]:
    con.sql(f"CREATE TABLE {t} AS SELECT * FROM read_csv('/data/{t}.csv')")

con.sql("""
    WITH order_totals AS (
        SELECT o.order_id, o.customer_id, o.order_date, SUM(oi.quantity * oi.unit_price) AS total
        FROM orders o JOIN order_items oi USING (order_id)
        GROUP BY ALL
    )
    SELECT c.first_name, t.order_date, ROUND(t.total, 2) AS total,
           ROUND(SUM(t.total) OVER (PARTITION BY t.customer_id ORDER BY t.order_date), 2) AS running_total
    FROM order_totals t JOIN customers c USING (customer_id)
    WHERE t.customer_id IN (1, 2)
    ORDER BY c.first_name, t.order_date
""").df()
```
The same SQL you practised on the SQL page. `GROUP BY ALL` is a DuckDB convenience that groups by every non-aggregated column.

## example: Querying a pandas DataFrame with SQL
```python
import duckdb
import pandas as pd
products = pd.read_csv("/data/products.csv")
cheap = duckdb.sql("SELECT category, COUNT(*) AS n, ROUND(AVG(price), 2) AS avg_price FROM products WHERE price < 100 GROUP BY category ORDER BY category").df()
print(type(cheap).__name__)
cheap
```
DuckDB finds the pandas DataFrame `products` by its variable name and queries it in place.

## example: Polars expressions
```python
import polars as pl
items = pl.read_csv("/data/order_items.csv")
products = pl.read_csv("/data/products.csv")
result = (
    items.with_columns((pl.col("quantity") * pl.col("unit_price")).alias("line_total"))
         .join(products.select("product_id", "name", "category"), on="product_id", how="left")
         .group_by("category")
         .agg(pl.col("line_total").sum().round(2).alias("revenue"),
              pl.col("order_id").n_unique().alias("orders"))
         .sort("revenue", descending=True)
)
result
```
Each step is an expression applied to whole columns; Polars runs the work on all CPU cores.

## example: The Polars lazy API
```python
import polars as pl
lazy = (
    pl.read_csv("/data/orders.csv", try_parse_dates=True).lazy()
      .filter(pl.col("status") == "delivered")
      .with_columns(pl.col("order_date").dt.month().alias("month"))
      .group_by("month")
      .agg(pl.len().alias("delivered_orders"))
      .sort("month")
)
print(type(lazy).__name__)
print(lazy.explain())
lazy.collect()
```
`.lazy()` turns the DataFrame into a `LazyFrame`: nothing runs until `.collect()`, and `explain()` shows the optimised plan Polars will execute. On your computer you would start with `pl.scan_csv("orders.csv")` or `pl.scan_parquet(...)` instead, so that even the file reading is planned (only needed columns are read, filters are pushed into the scan). The browser build of Polars cannot run `scan_*` queries, which is why this example reads the small file first.

## example: Writing and reading Parquet
```python
import pandas as pd
import pyarrow.parquet as pq
import os

orders = pd.read_csv("/data/orders.csv", parse_dates=["order_date"])
orders.to_parquet("/tmp/orders.parquet", index=False)
orders.to_csv("/tmp/orders_copy.csv", index=False)

back = pd.read_parquet("/tmp/orders.parquet", columns=["order_id", "order_date"])
print(back.dtypes)
meta = pq.ParquetFile("/tmp/orders.parquet")
print(meta.metadata.num_rows, meta.schema_arrow.names)
print("parquet bytes:", os.path.getsize("/tmp/orders.parquet") > 0)
```
Parquet keeps the `datetime` type (CSV would turn it back into text), and you can read just the columns you need. For tiny files Parquet can be bigger than CSV because of its metadata; the savings show up on real data sizes.

## challenge: easy
Using DuckDB on `/data/products.csv`, create `stock_value`: a **pandas DataFrame** with one row per `category` and a column `value` = SUM(price × stock), rounded to 2 decimals, sorted by `value` descending.

### hint
`duckdb.sql("SELECT category, ROUND(SUM(price * stock), 2) AS value FROM read_csv('/data/products.csv') GROUP BY category ORDER BY value DESC").df()`

### solution
```python
import duckdb
stock_value = duckdb.sql("""
    SELECT category, ROUND(SUM(price * stock), 2) AS value
    FROM read_csv('/data/products.csv')
    GROUP BY category
    ORDER BY value DESC
""").df()
```

### check
```python
print(type(stock_value).__name__)
print(stock_value.to_string(index=False))
```

### explain
`.df()` converts DuckDB's result into pandas, so you can mix SQL and pandas freely.

## challenge: medium
With **Polars**, read `/data/employees.csv` and create `by_dept`: a Polars DataFrame with columns `department`, `headcount` and `max_salary`, sorted by `department`.

### hint
`pl.read_csv(...).group_by("department").agg(pl.len().alias("headcount"), pl.col("salary").max().alias("max_salary")).sort("department")`

### solution
```python
import polars as pl
by_dept = (pl.read_csv("/data/employees.csv")
             .group_by("department")
             .agg(pl.len().alias("headcount"), pl.col("salary").max().alias("max_salary"))
             .sort("department"))
```

### check
```python
print(type(by_dept).__name__)
print(by_dept.rows())
```

### explain
Polars' `group_by` does not keep group order by default, so the final `sort` makes the output deterministic.

## challenge: hard
Write the orders to Parquet and query it back with DuckDB: save `/data/orders.csv` as `/tmp/orders_c.parquet` using DuckDB's `COPY ... TO ... (FORMAT parquet)`, then create `monthly`: a list of `(month, orders)` tuples (month as an integer 1–12) for 2024, from the Parquet file, ordered by month, using `.fetchall()`.

### hint
`duckdb.sql("COPY (SELECT * FROM read_csv('/data/orders.csv')) TO '/tmp/orders_c.parquet' (FORMAT parquet)")`, then `SELECT month(order_date) AS m, COUNT(*) FROM '/tmp/orders_c.parquet' WHERE year(order_date) = 2024 GROUP BY m ORDER BY m`.

### solution
```python
import duckdb
duckdb.sql("COPY (SELECT * FROM read_csv('/data/orders.csv')) TO '/tmp/orders_c.parquet' (FORMAT parquet)")
monthly = duckdb.sql("""
    SELECT month(order_date) AS m, COUNT(*) AS orders
    FROM '/tmp/orders_c.parquet'
    WHERE year(order_date) = 2024
    GROUP BY m
    ORDER BY m
""").fetchall()
```

### check
```python
print(monthly)
```

### explain
DuckDB detected `order_date` as a DATE when reading the CSV, and Parquet stored that type, so `month()` and `year()` work directly on the Parquet file.

## quiz
### What does DuckDB need to run?
- [ ] A database server
- [x] Nothing: it runs inside your Python process
- [ ] A cluster
- [ ] Docker
> DuckDB is in-process, like SQLite, but built for analytics.

### What does `pl.scan_csv(...)` return?
- [ ] A DataFrame with all rows loaded
- [x] A LazyFrame: a query plan that runs on `.collect()`
- [ ] A list of rows
- [ ] A pandas DataFrame
> Lazy evaluation lets Polars optimise the whole query before reading data.

### Why is Parquet usually better than CSV for analytics?
- [ ] It is human-readable
- [x] It is typed, compressed and columnar, so engines read less data
- [ ] It supports more rows
- [ ] It is the only format DuckDB reads
> Column pruning and predicate pushdown skip data that a query does not need.

### Which tool should you try before setting up a Spark cluster for 20 GB of data?
- [ ] None, Spark is always required above 1 GB
- [x] DuckDB or Polars on a single machine
- [ ] Excel
- [ ] A Python for loop
> Modern single-machine engines handle tens to hundreds of GB comfortably.

## mistake: Collecting too early in Polars
Calling `.collect()` after every step throws away the optimiser's chance to plan the whole query. Build the full lazy query, then collect once.

## mistake: Assuming Polars works like pandas
Polars has no index, no `inplace`, and uses expressions instead of `df["a"][mask]`. Learn its idioms rather than translating pandas line by line.

## mistake: Writing thousands of tiny Parquet files
Many tiny files are slow to list and read. Aim for files from roughly 100 MB to 1 GB in real lakes, and compact small ones.

## study
- Answer five SQL lesson questions with DuckDB directly on the CSV files.
- Re-implement the pandas transforms lesson with Polars and compare the code.
- Convert the sample CSVs to Parquet and compare types and read speed with pandas, Polars and DuckDB.

## resources
- [DuckDB Python API](https://duckdb.org/docs/stable/clients/python/overview) — official
- [Polars user guide](https://docs.pola.rs/user-guide/getting-started/) — official
- [Apache Parquet docs](https://parquet.apache.org/docs/) — the file format
