id: p-elt-star
title: Project 3: ELT with a star schema and tests
level: intermediate
summary: Build staging, dimension and fact models in SQL, add tests and make the fact table load incrementally.
keywords: project elt dbt star schema staging dimension fact tests incremental duckdb lineage models

## explain
**Goal:** a small warehouse built the dbt way: raw tables in, tested star schema out.

### Build it
1. **Extract and load** raw tables unchanged (orders, customers, products from a public sample such as Olist or TPC-H).
2. **Staging models** (`stg_*`): rename columns, cast types, one row per source row.
3. **Dimensions** (`dim_*`): one row per customer, product, date, with surrogate keys.
4. **Fact** (`fct_orders`): one row per order line, foreign keys to dimensions, numeric measures.
5. **Tests**: unique and not-null on keys, relationships fact to dim, accepted values, row-count reconciliation.
6. **Incremental**: new facts since the last load only, keyed so reruns do not duplicate.
7. **Docs and lineage**: describe every model; draw the graph.

Use dbt with DuckDB or Postgres for the real project. The runnable core below uses plain DuckDB SQL.

### Deliverables
dbt project (or SQL scripts), tests passing in CI, lineage screenshot, README with the grain of each table.

## analogy
Raw is the delivery dock, staging is unpacking, dimensions are the labelled shelves and the fact table is the sales ledger pointing at those shelves.

## realWorld
This exact structure is what analytics teams run daily. Showing tests and an incremental model proves you can build one that stays correct as data grows.

## takeaways
- Staging cleans, dims describe, facts measure.
- State the grain of each table.
- Test keys and relationships on every run.
- Incremental loads need a stable key and a watermark.

## example: Staging, dimension and fact
```python
import duckdb
con = duckdb.connect()
con.sql("""
CREATE TABLE raw_orders AS SELECT * FROM (VALUES
 ('o1','c1','2024-05-01','19.9'),('o2','c2','2024-05-01','5.0'),('o3','c1','2024-05-02','12.5')) t(order_id, customer_id, order_date, amount);
CREATE TABLE raw_customers AS SELECT * FROM (VALUES ('c1','Ana','PT'),('c2','Bo','ES')) t(customer_id, name, country);

CREATE VIEW stg_orders AS SELECT order_id, customer_id, CAST(order_date AS DATE) AS order_date, CAST(amount AS DOUBLE) AS amount FROM raw_orders;
CREATE TABLE dim_customer AS SELECT row_number() OVER (ORDER BY customer_id) AS customer_key, * FROM raw_customers;
CREATE TABLE fct_orders AS
 SELECT s.order_id, d.customer_key, s.order_date, s.amount FROM stg_orders s JOIN dim_customer d USING (customer_id);
""")
print(con.sql("SELECT d.country, round(sum(f.amount), 2) FROM fct_orders f JOIN dim_customer d USING (customer_key) GROUP BY 1 ORDER BY 1").fetchall())
```
The finished star schema answers "revenue by country" with one join.

## example: Tests as queries and an incremental load
```python
import duckdb
con = duckdb.connect()
con.sql("""
CREATE TABLE fct AS SELECT * FROM (VALUES ('o1', 1, DATE '2024-05-01', 10.0)) t(order_id, customer_key, order_date, amount);
CREATE TABLE dim AS SELECT * FROM (VALUES (1, 'Ana'), (2, 'Bo')) t(customer_key, name);
CREATE TABLE stg AS SELECT * FROM (VALUES
  ('o1', 1, DATE '2024-05-01', 10.0), ('o2', 2, DATE '2024-05-02', 7.0), ('o3', 9, DATE '2024-05-02', 4.0)) t(order_id, customer_key, order_date, amount);
""")
# incremental: insert only keys we do not have yet
con.sql("INSERT INTO fct SELECT * FROM stg WHERE order_id NOT IN (SELECT order_id FROM fct)")
con.sql("INSERT INTO fct SELECT * FROM stg WHERE order_id NOT IN (SELECT order_id FROM fct)")   # rerun: no change
tests = {
  "unique order_id": "SELECT order_id FROM fct GROUP BY 1 HAVING count(*) > 1",
  "fk customer exists": "SELECT f.* FROM fct f LEFT JOIN dim d USING (customer_key) WHERE d.customer_key IS NULL",
}
print(con.sql("SELECT count(*) FROM fct").fetchone()[0], {k: len(con.sql(q).fetchall()) for k, q in tests.items()})
```
The rerun adds nothing, and the relationship test catches order o3 pointing at a customer that does not exist.

## challenge: easy
Using the `fct` and `dim` tables below, set `bad` to the number of fact rows whose `customer_key` is missing from `dim`.

### starter
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE fct AS SELECT * FROM (VALUES (1,10),(2,20),(3,30),(9,5)) t(customer_key, amount);
CREATE TABLE dim AS SELECT * FROM (VALUES (1),(2),(3)) t(customer_key);""")
```

### hint
`LEFT JOIN` and keep rows where the dimension side is NULL.

### solution
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE fct AS SELECT * FROM (VALUES (1,10),(2,20),(3,30),(9,5)) t(customer_key, amount);
CREATE TABLE dim AS SELECT * FROM (VALUES (1),(2),(3)) t(customer_key);""")
bad = con.sql("SELECT count(*) FROM fct f LEFT JOIN dim d USING (customer_key) WHERE d.customer_key IS NULL").fetchone()[0]
```

### check
```python
print(bad)
```

### explain
This is exactly dbt's `relationships` test.

## challenge: medium
Build `fct_daily` (day, revenue) from `stg` for all days, then simulate a second incremental run adding only days **after** the current max day from `stg2`. Set `r` = final rows ordered by day.

### starter
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE stg AS SELECT * FROM (VALUES (DATE '2024-05-01', 10.0),(DATE '2024-05-01', 5.0),(DATE '2024-05-02', 7.0)) t(day, amount);
CREATE TABLE stg2 AS SELECT * FROM (VALUES (DATE '2024-05-02', 7.0),(DATE '2024-05-03', 4.0),(DATE '2024-05-03', 6.0)) t(day, amount);""")
```

### hint
First `CREATE TABLE fct_daily AS SELECT day, sum(amount) ... GROUP BY day`, then insert from `stg2` where `day > (SELECT max(day) FROM fct_daily)`.

### solution
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE stg AS SELECT * FROM (VALUES (DATE '2024-05-01', 10.0),(DATE '2024-05-01', 5.0),(DATE '2024-05-02', 7.0)) t(day, amount);
CREATE TABLE stg2 AS SELECT * FROM (VALUES (DATE '2024-05-02', 7.0),(DATE '2024-05-03', 4.0),(DATE '2024-05-03', 6.0)) t(day, amount);""")
con.sql("CREATE TABLE fct_daily AS SELECT day, sum(amount) AS revenue FROM stg GROUP BY day")
con.sql("""INSERT INTO fct_daily SELECT day, sum(amount) FROM stg2
 WHERE day > (SELECT max(day) FROM fct_daily) GROUP BY day""")
r = [(str(d), v) for d, v in con.sql("SELECT day, revenue FROM fct_daily ORDER BY day").fetchall()]
```

### check
```python
print(r)
```

### explain
A watermark on the max loaded day makes the load incremental. It would miss late rows for old days, which project 4 handles.

## quiz
### What does the grain of a fact table state?
- [ ] Its storage size
- [x] What one row represents
- [ ] The BI tool
- [ ] Its indexes
> Every measure and join depends on it.

### Which test catches a fact row pointing at a missing dimension row?
- [ ] unique
- [ ] not_null
- [x] relationships
- [ ] accepted_values
> It checks referential integrity.

## mistake: Facts at an unclear grain
Mixing order and line level in one table double counts. Pick one grain per table.

## mistake: Incremental loads without a unique key
Reruns duplicate rows. Key every incremental model.

## study
- [ ] Choose a sample dataset with at least three related tables.
- [ ] Build staging, dim and fact models.
- [ ] Add unique, not null and relationship tests.
- [ ] Make the fact incremental and rerun it twice.
- [ ] Generate docs and a lineage screenshot.
- [ ] Add CI that runs the tests.

## resources
- [dbt Learn](https://learn.getdbt.com/) — free courses
- [Kimball techniques](https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/) — reference
