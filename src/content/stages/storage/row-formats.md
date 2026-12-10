id: row-formats
title: CSV, JSON & row vs columnar
level: beginner
summary: See why analytics prefers columns: measure how layout changes what a query must read.
keywords: csv json row columnar layout scan compression projection

## explain
A **row-oriented** layout stores each record together (`id,name,price | id,name,price | ...`). It is great for transactions: fetching or updating one whole record touches one place. A **columnar** layout stores each column together (`all ids | all names | all prices`). Analytics usually reads *a few columns across many rows* (`SUM(price)`), so columnar reads far less data. Same-type values stored together also **compress** much better.

CSV and JSON are row formats: simple and universal, but untyped, bulky, and every query must parse everything.

You will model both layouts in Python and count how many values each query must read.

## analogy
A spreadsheet stored row by row is like a stack of filled-in forms; to total one field you flip through every form. Columnar is a ledger with one page per field.

## realWorld
This is the fundamental reason warehouses and Parquet exist: an analytic query over 200 columns only pays for the 3 it uses.

## takeaways
- Row stores: fast single-record reads and writes (OLTP).
- Column stores: fast scans of a few columns (OLAP), better compression.
- CSV/JSON are convenient but slow, untyped and large.
- Choose the layout by access pattern.

## example: Rows to columns
```python
rows = [
    {"id": 1, "name": "Ann", "price": 10.0},
    {"id": 2, "name": "Bo", "price": 20.0},
    {"id": 3, "name": "Cy", "price": 30.0},
]
columns = {k: [r[k] for r in rows] for k in rows[0]}
print(columns)
print(sum(columns["price"]))
```
The sum touches one list, not every record.

## example: Counting values read
```python
n_rows, n_cols = 1_000_000, 50
row_store_reads = n_rows * n_cols     # must walk whole records
column_store_reads = n_rows * 1       # reads only the price column
print(row_store_reads, column_store_reads, row_store_reads // column_store_reads)
```
Reading 1 of 50 columns means about 50x less data, before compression helps further.

## example: Compression likes similar values
```python
import zlib
rows_text = "".join(f"{i},{'delivered' if i % 3 else 'shipped'},{i * 1.5}\n" for i in range(2000))
status = "".join(("delivered" if i % 3 else "shipped") + "\n" for i in range(2000))
print(len(rows_text), len(zlib.compress(rows_text.encode())))
print(len(status), len(zlib.compress(status.encode())))
```
A column of repetitive values compresses to a tiny fraction of its size.

## challenge: easy
Given `rows` (list of dicts), create `columns`: a dict mapping each key to the list of its values in row order.

### starter
```python
rows = [{"a": 1, "b": "x"}, {"a": 2, "b": "y"}, {"a": 3, "b": "z"}]
# columns = ...
```

### hint
`{k: [r[k] for r in rows] for k in rows[0]}`

### solution
```python
rows = [{"a": 1, "b": "x"}, {"a": 2, "b": "y"}, {"a": 3, "b": "z"}]
columns = {k: [r[k] for r in rows] for k in rows[0]}
```

### check
```python
print(columns)
```

### explain
This transposition is what a columnar file writer does for each batch of rows.

## challenge: medium
Set `reads` to the number of values a query `SELECT SUM(c) FROM t` must read from a table of 10,000 rows and 20 columns in (a) a row store and (b) a column store, as the tuple `(a, b)`.

### hint
Row store reads every value; column store reads only column `c`.

### solution
```python
rows_n, cols_n = 10_000, 20
reads = (rows_n * cols_n, rows_n)
```

### check
```python
print(reads)
```

### explain
Real engines also skip blocks using min/max statistics, widening the gap further.

## quiz
### Which layout suits `SELECT SUM(price)` over millions of rows?
- [ ] Row-oriented
- [x] Column-oriented
- [ ] Either is identical
- [ ] Neither
> It reads only the price column.

### Why do columns compress better?
- [ ] Columns are shorter
- [x] Values in one column are the same type and often repeat
- [ ] Compression only works on columns
- [ ] They are encrypted
> Similar neighbouring values suit dictionary and run-length encoding.

## mistake: Keeping everything as CSV
Fine for exchange, costly for repeated analytics. Convert to Parquet once and query that.

## study
- Convert `/data/orders.csv` to Parquet in the Python Lab and compare file sizes.
- Read about run-length and dictionary encoding.

## resources
- [Apache Parquet: concepts](https://parquet.apache.org/docs/concepts/) — official
