id: cap-ingest-model
title: Step 2: Ingest and model
level: intermediate
summary: Load raw data idempotently with load metadata, clean and deduplicate it, then build a star schema with surrogate keys in DuckDB.
keywords: capstone ingest raw clean mart star schema surrogate key idempotent load duckdb dimension fact dedup medallion

## explain
Three layers, each re-runnable:

1. **raw**: data exactly as received, plus `_loaded_at` and `_source_file`. Never edit it. Idempotent: rerunning a load for the same file must not duplicate rows (delete-then-insert for that file, or skip files already loaded).
2. **clean**: typed, trimmed, deduplicated (keep the latest per business key), invalid rows quarantined.
3. **marts**: a **star schema**: a `fct_` table at a clear grain with foreign keys to `dim_` tables. Dimensions get **surrogate keys** (integers) so the fact stays stable if business keys change.

A rerun of the whole pipeline on the same inputs must produce the same tables. The examples below use DuckDB so you can run the entire flow in the browser, and it is the same code you would run locally against Parquet files.

## analogy
Raw is the delivery dock, clean is the sorted stockroom, marts are the shop shelves arranged for customers.

## realWorld
When a source resends yesterday's file, an idempotent loader skips or replaces it. Without that, revenue doubles on the dashboard and everyone loses trust.

## takeaways
- Keep raw untouched with load metadata.
- Make every load idempotent per source file.
- Deduplicate on the business key, keeping the latest.
- Facts hold measures and foreign keys; dimensions hold descriptions.

## example: Idempotent raw load
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE raw_orders (order_id INT, customer VARCHAR, amount DOUBLE, _source VARCHAR)")
def load(file_name, rows):
    con.sql(f"DELETE FROM raw_orders WHERE _source = '{file_name}'")
    for r in rows:
        con.execute("INSERT INTO raw_orders VALUES (?, ?, ?, ?)", [*r, file_name])
day1 = [(1, "ana", 10.0), (2, "bo", 20.0)]
load("2024-05-01.csv", day1)
load("2024-05-01.csv", day1)          # the source resends the same file
print(con.sql("SELECT count(*) FROM raw_orders").fetchone()[0])
```
Loading the same file twice still leaves 2 rows.

## example: Clean layer: type, trim, dedup
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE raw AS SELECT * FROM (VALUES
 (1,' Ana ','10.5','2024-05-01'),(1,'Ana','10.5','2024-05-02'),(2,'Bo','x','2024-05-01'),(3,'Cy','7','2024-05-01')
) t(order_id, customer, amount, loaded)""")
print(con.sql("""
CREATE TABLE clean AS
SELECT order_id, trim(customer) AS customer, CAST(amount AS DOUBLE) AS amount
FROM (SELECT *, row_number() OVER (PARTITION BY order_id ORDER BY loaded DESC) rn FROM raw WHERE TRY_CAST(amount AS DOUBLE) IS NOT NULL)
WHERE rn = 1;
SELECT * FROM clean ORDER BY order_id""").fetchall())
```
The unparseable amount ('x') is filtered out (a real pipeline writes it to a quarantine table) and the duplicate order 1 keeps its latest row.

## example: Star schema with surrogate keys
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE clean AS SELECT * FROM (VALUES
 (1,'ana',10.0),(2,'bo',20.0),(3,'ana',5.0)) t(order_id, customer, amount);
CREATE TABLE dim_customer AS
 SELECT row_number() OVER (ORDER BY customer) AS customer_key, customer FROM (SELECT DISTINCT customer FROM clean);
CREATE TABLE fct_orders AS
 SELECT c.order_id, d.customer_key, c.amount FROM clean c JOIN dim_customer d USING (customer);""")
print(con.sql("""SELECT d.customer, sum(f.amount) FROM fct_orders f JOIN dim_customer d USING (customer_key)
 GROUP BY 1 ORDER BY 1""").fetchall())
```
Order 1 and 3 share a customer key, so the totals per customer join correctly.

## challenge: easy
With `raw`, set `n` to the number of **distinct** order ids after deduplication (the count of rows in the clean layer).

### starter
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE raw AS SELECT * FROM (VALUES (1,'a'),(1,'a'),(2,'b'),(3,'c'),(3,'c')) t(order_id, v)")
```

### hint
`SELECT count(DISTINCT order_id) FROM raw`

### solution
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE raw AS SELECT * FROM (VALUES (1,'a'),(1,'a'),(2,'b'),(3,'c'),(3,'c')) t(order_id, v)")
n = con.sql("SELECT count(DISTINCT order_id) FROM raw").fetchone()[0]
```

### check
```python
print(n)
```

### explain
Dedup tests in step 3 compare this number with the clean table's row count.

## challenge: medium
Build `dim_product` with surrogate keys (ordered by product name, starting at 1) from the `clean` table and set `r` = the list of `(product_key, product)` rows.

### starter
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE clean AS SELECT * FROM (VALUES (1,'pen'),(2,'ink'),(3,'pen'),(4,'cap')) t(order_id, product)")
```

### hint
`row_number() OVER (ORDER BY product)` over `SELECT DISTINCT product`.

### solution
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE clean AS SELECT * FROM (VALUES (1,'pen'),(2,'ink'),(3,'pen'),(4,'cap')) t(order_id, product)")
r = con.sql("""SELECT row_number() OVER (ORDER BY product) AS product_key, product
 FROM (SELECT DISTINCT product FROM clean) ORDER BY product_key""").fetchall()
```

### check
```python
print(r)
```

### explain
In production you keep existing keys stable across runs (look up before inserting); generating keys from a fresh `row_number` is only safe for full rebuilds.

## quiz
### Why keep a raw layer untouched?
- [ ] To save storage
- [x] You can rebuild everything downstream and debug against the original
- [ ] SQL requires it
- [ ] It is faster to query
> Raw is your audit trail and safety net.

### What makes a load idempotent?
- [ ] Running it faster
- [x] Running it twice leaves the same result as once
- [ ] Using Parquet
- [ ] Appending only
> Delete-then-insert per file, or skip loaded files.

## mistake: Appending without a uniqueness plan
A resent file doubles the data. Track loaded files or use keys with upserts.

## mistake: Dropping bad rows silently
You lose evidence of upstream bugs. Quarantine bad rows and count them.

## study
- Apply the three layers to your capstone dataset in a local DuckDB file.
- Add an `_ingested_at` column and a quarantine table with a rejection reason.

## resources
- [DuckDB documentation](https://duckdb.org/docs/) — official
- [Kimball dimensional modeling techniques](https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/) — reference
