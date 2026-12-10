id: duckdb-polars
title: DuckDB & Polars at scale
level: tool
summary: Use single-machine engines for large data: query plans, projection and filter pushdown, and when you really need a cluster.
keywords: duckdb polars single node larger than memory pushdown explain parquet lazy out of core benchmark

## explain
A modern laptop or one cloud VM (hundreds of GB of RAM, dozens of cores) handles far more data than most teams have. **DuckDB** and **Polars** use all cores, columnar memory and **query optimisation** (projection and filter pushdown into Parquet) to process **tens to hundreds of GB** on one machine, often faster and cheaper than a small cluster.

Check before reaching for Spark:
1. Is the data really beyond one big machine (many TB)?
2. Is the job parallel across many machines, or just slow because of a bad query/format?
3. Can partitioned Parquet plus predicate pushdown reduce the scan?

### Reading plans
`EXPLAIN` in DuckDB (and `lazy.explain()` in Polars) shows whether filters and column selection are **pushed into the scan**, so only needed row groups and columns are read.

DuckDB can also **spill to disk** when a query exceeds memory, and can query Parquet on S3 directly.

## analogy
A well-organised workshop with a power tool (DuckDB) can build a lot before you need a factory (Spark).

## realWorld
Many teams run nightly aggregation of 50-200 GB Parquet with DuckDB on one VM and delete their Spark cluster.

## takeaways
- Single-node engines scale surprisingly far.
- Pushdown makes scans cheap; check it with EXPLAIN.
- Fix formats and queries before adding machines.
- Use a cluster when data or parallel work truly exceeds one machine.

## example: Pushdown in the plan
```python
import duckdb
duckdb.sql("COPY (SELECT * FROM read_csv('/data/order_items.csv')) TO '/tmp/oi_scale.parquet' (FORMAT parquet)")
plan = duckdb.sql("EXPLAIN SELECT product_id, SUM(quantity) FROM '/tmp/oi_scale.parquet' WHERE quantity > 1 GROUP BY product_id").fetchall()
text = plan[0][1]
print("PARQUET_SCAN" in text.upper() or "READ_PARQUET" in text.upper())
print("quantity" in text)
```
The scan node lists only the needed columns and the filter, rather than reading everything.

## example: Aggregating in chunks
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE big AS SELECT i AS id, i % 10 AS grp, random() AS v FROM range(2000000) t(i)")
print(con.sql("SELECT COUNT(*), COUNT(DISTINCT grp) FROM big").fetchone())
r = con.sql("SELECT grp, COUNT(*) AS n FROM big GROUP BY grp ORDER BY grp LIMIT 3").fetchall()
print(r)
```
Two million rows aggregate in a fraction of a second in the browser; a laptop handles billions.

## example: Polars lazy plan
```python
import polars as pl
lf = (pl.read_csv("/data/order_items.csv").lazy()
        .filter(pl.col("quantity") > 1)
        .group_by("product_id").agg((pl.col("quantity") * pl.col("unit_price")).sum().alias("rev"))
        .sort("product_id"))
plan = lf.explain()
print("FILTER" in plan.upper() or "SELECTION" in plan.upper())
print(lf.collect().height)
```
The optimised plan fuses the steps; `collect()` runs it once. Here the CSV is read eagerly first; on real files use `pl.scan_csv` or `pl.scan_parquet` so the pushdown reaches the file itself.

## challenge: easy
With DuckDB, create a table of 100,000 rows `n` (0..99999) and set `total` to the sum of all `n` values.

### hint
`SELECT SUM(i) FROM range(100000) t(i)`

### solution
```python
import duckdb
total = duckdb.sql("SELECT SUM(i) FROM range(100000) t(i)").fetchone()[0]
```

### check
```python
print(total)
```

### explain
`range()` generates rows on the fly; no data had to be stored.

## challenge: medium
With Polars (lazy), compute from `/data/order_items.csv` the total revenue (quantity x unit_price) per `product_id`, sorted by `product_id`, rounded to 2 decimals. Set `out` to a list of `(product_id, revenue)` tuples.

### hint
`.group_by("product_id").agg(...)` then `.sort(...)`, `.collect().rows()`.

### solution
```python
import polars as pl
out = (pl.read_csv("/data/order_items.csv").lazy()
         .group_by("product_id")
         .agg((pl.col("quantity") * pl.col("unit_price")).sum().round(2).alias("revenue"))
         .sort("product_id").collect().rows())
```

### check
```python
print(out[:5])
```

### explain
The whole pipeline is planned together, then executed on all cores.

## quiz
### When is a cluster justified?
- [ ] Always for Parquet
- [x] When data or parallel work truly exceeds what one big machine can handle
- [ ] For any join
- [ ] For SQL
> Clusters add cost and complexity.

### What does predicate pushdown do?
- [ ] Sorts the data
- [x] Applies filters inside the scan so less data is read
- [ ] Encrypts columns
- [ ] Caches results
> Row groups failing the filter are skipped.

## mistake: Adding Spark first
Many jobs finish in minutes with DuckDB on a single VM. Benchmark before choosing.

## mistake: Reading CSV at scale
CSV has no pushdown or types. Convert to Parquet first.

## study
- Time the same aggregation on CSV vs Parquet in DuckDB locally.
- Run DuckDB against a Parquet file on S3 with the httpfs extension.

## resources
- [DuckDB: larger-than-memory workloads](https://duckdb.org/docs/stable/guides/performance/how_to_tune_workloads) — official
- [Polars: lazy API](https://docs.pola.rs/user-guide/lazy/) — official
