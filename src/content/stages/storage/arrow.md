id: arrow
title: Apache Arrow
level: tool
summary: Use Arrow tables, compute functions and zero-copy hand-offs between pandas, Polars and DuckDB.
keywords: arrow pyarrow table compute columnar in-memory zero copy ipc feather interchange dictionary

## explain
**Apache Arrow** defines a standard **in-memory columnar format**. Because pandas, Polars, DuckDB, Spark and many others understand it, data can move between them **without copying or converting** (zero-copy where possible). Arrow is also the basis for fast Parquet I/O (`pyarrow.parquet`), Flight (network transfer) and Feather/IPC files.

Key pieces of **PyArrow**: `pa.array`, `pa.table`, schemas with explicit types (`int64`, `string`, `timestamp`, `decimal128`), the `pyarrow.compute` functions (vectorised filter, sum, cast), and datasets.

Why it matters: Arrow removes the "serialisation tax" between tools, so your pipeline can use pandas for one step, DuckDB for SQL and Polars for another with almost no overhead.

## analogy
Arrow is a shared shipping container standard: every ship, truck and crane can handle it, so nothing is unpacked and repacked at each handover.

## realWorld
DuckDB queries a pandas DataFrame in place; Snowflake and BigQuery connectors return results as Arrow for fast loading; Parquet readers produce Arrow tables.

## takeaways
- Arrow is a columnar in-memory standard used by most modern tools.
- Interchange between libraries is cheap.
- Use explicit schemas and types, including decimals for money.
- `pyarrow.compute` gives vectorised operations.

## example: Tables, types and compute
```python
import pyarrow as pa, pyarrow.compute as pc
t = pa.table({"item": ["a", "b", "c", "d"], "qty": [3, 5, 2, 8], "price": [1.5, 2.0, 10.0, 0.5]})
print(t.schema)
total = pc.sum(pc.multiply(t["qty"], t["price"]))
print(total.as_py())
big = t.filter(pc.greater(t["qty"], 2))
print(big.num_rows, big["item"].to_pylist())
```
Operations run on whole columns in compiled code.

## example: Zero-copy hand-off to DuckDB and pandas
```python
import pyarrow as pa, duckdb
t = pa.table({"k": ["x", "y", "x", "z"], "v": [1, 2, 3, 4]})
res = duckdb.sql("SELECT k, SUM(v) AS s FROM t GROUP BY k ORDER BY k").arrow().read_all()
print(res.to_pylist())
print(res.to_pandas().shape)
```
DuckDB reads the Arrow table directly by its variable name and returns Arrow; pandas conversion is one call.

## example: Explicit types for money
```python
import pyarrow as pa
from decimal import Decimal
prices = pa.array([Decimal("19.99"), Decimal("5.00")], type=pa.decimal128(10, 2))
print(prices.type, prices.to_pylist())
print(pa.array([0.1 + 0.2]).to_pylist(), Decimal("0.1") + Decimal("0.2"))
```
Floats cannot represent 0.30 exactly; decimals can, which matters for financial data.

## challenge: easy
Create an Arrow table `t` with `n` = 1..5 and `sq` = squares, then set `total` to the sum of `sq` using `pyarrow.compute`.

### hint
`pc.sum(t["sq"]).as_py()`

### solution
```python
import pyarrow as pa, pyarrow.compute as pc
t = pa.table({"n": [1, 2, 3, 4, 5], "sq": [1, 4, 9, 16, 25]})
total = pc.sum(t["sq"]).as_py()
```

### check
```python
print(total)
```

### explain
Aggregations like this work column-at-a-time with no Python loop.

## challenge: medium
Use DuckDB on the Arrow table `t` below to compute `result`: a list of `(region, total)` tuples ordered by region.

### starter
```python
import pyarrow as pa
t = pa.table({"region": ["eu", "us", "eu", "us", "ap"], "amount": [10, 20, 30, 40, 5]})
```

### hint
`duckdb.sql("SELECT region, SUM(amount) FROM t GROUP BY region ORDER BY region").fetchall()`

### solution
```python
import pyarrow as pa, duckdb
t = pa.table({"region": ["eu", "us", "eu", "us", "ap"], "amount": [10, 20, 30, 40, 5]})
result = duckdb.sql("SELECT region, SUM(amount) FROM t GROUP BY region ORDER BY region").fetchall()
```

### check
```python
print(result)
```

### explain
No copy or conversion step was needed to query the table with SQL.

## quiz
### What is Arrow's main benefit?
- [ ] It replaces Parquet
- [x] A shared in-memory columnar format that avoids costly conversions between tools
- [ ] It is a database
- [ ] It encrypts data
> Tools can pass data to each other cheaply.

### Which type for currency?
- [ ] float64
- [x] decimal128
- [ ] string
- [ ] int8
> Decimals avoid floating-point rounding errors.

## mistake: Confusing Arrow with Parquet
Arrow is in memory; Parquet is on disk. They pair well but are different.

## mistake: Converting to Python lists in loops
`to_pylist()` per row is slow. Keep work in vectorised compute.

## study
- Move one dataset through pandas → Arrow → DuckDB → Polars and note what is copied.
- Read the PyArrow compute function list.

## resources
- [Apache Arrow documentation](https://arrow.apache.org/docs/) — official
- [PyArrow docs](https://arrow.apache.org/docs/python/index.html) — Python API
