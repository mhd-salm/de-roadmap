id: parquet
title: Parquet in practice
level: intermediate
summary: Write and inspect real Parquet files: schema, row groups, compression and column pruning.
keywords: parquet pyarrow row group schema compression snappy zstd statistics pruning metadata

## explain
**Parquet** is a columnar, typed, compressed file format and the default for analytics. A file is split into **row groups** (a block of rows, e.g. 100k-1M). Inside each row group each column is stored as a **column chunk** with its own encoding and compression. The **footer** holds the schema and per-chunk statistics (min, max, null count), so engines can:
- **Prune columns**: read only the columns requested.
- **Skip row groups**: if a filter says `price > 500` and a chunk's max is 100, skip it.

Compression codecs: `snappy` (fast, default), `zstd` (smaller, still fast), `gzip` (slower). Typical guidance: files of 128 MB-1 GB, not thousands of tiny ones.

PyArrow lets you see all of this directly.

## analogy
A Parquet file is a book with a table of contents (footer) that tells you exactly which pages (chunks) hold each chapter (column), plus the range of values on each page.

## realWorld
Spark, DuckDB, Snowflake, BigQuery, Trino and Athena all read Parquet. Choosing sensible row-group sizes and sorting by commonly filtered columns makes queries cheaper.

## takeaways
- Parquet is columnar, typed and compressed.
- The footer has the schema and min/max statistics.
- Row groups enable skipping; sort data to make statistics useful.
- Avoid tiny files; prefer zstd or snappy.

## example: Write and read the schema
```python
import pyarrow as pa, pyarrow.parquet as pq
t = pa.table({"id": [1, 2, 3, 4], "category": ["a", "b", "a", "c"], "price": [9.5, 20.0, 3.25, 40.0]})
pq.write_table(t, "/tmp/demo.parquet", compression="zstd")
f = pq.ParquetFile("/tmp/demo.parquet")
print(f.schema_arrow)
print(f.metadata.num_rows, f.metadata.num_row_groups)
```
Types are stored in the file; unlike CSV nothing has to be guessed.

## example: Column pruning
```python
import pyarrow as pa, pyarrow.parquet as pq
t = pa.table({"id": list(range(5)), "name": list("abcde"), "price": [1.0, 2.0, 3.0, 4.0, 5.0]})
pq.write_table(t, "/tmp/p2.parquet")
only_price = pq.read_table("/tmp/p2.parquet", columns=["price"])
print(only_price.column_names, only_price.num_rows)
```
Only the `price` chunks are read from storage.

## example: Row-group statistics enable skipping
```python
import pyarrow as pa, pyarrow.parquet as pq
t = pa.table({"day": list(range(1, 101)), "amount": [float(i) for i in range(1, 101)]})
pq.write_table(t, "/tmp/p3.parquet", row_group_size=25)
md = pq.ParquetFile("/tmp/p3.parquet").metadata
for i in range(md.num_row_groups):
    st = md.row_group(i).column(0).statistics
    print(i, st.min, st.max)
```
A filter `day > 80` can skip the first three groups using the min/max alone.

## challenge: easy
Write a pyarrow table `t` with columns `x` (1..10) and `y` (squares) to `/tmp/sq.parquet`, then set `n` to the number of rows in the file's metadata.

### hint
`pq.ParquetFile(path).metadata.num_rows`

### solution
```python
import pyarrow as pa, pyarrow.parquet as pq
t = pa.table({"x": list(range(1, 11)), "y": [i * i for i in range(1, 11)]})
pq.write_table(t, "/tmp/sq.parquet")
n = pq.ParquetFile("/tmp/sq.parquet").metadata.num_rows
```

### check
```python
print(n)
```

### explain
The row count is in the footer, so it is available without reading the data.

## challenge: medium
With the same data written using `row_group_size=4`, set `groups` to the number of row groups and `skippable` to how many row groups could be skipped by a filter `x > 8` (those whose maximum x is 8 or less).

### hint
10 rows in groups of 4 gives 3 groups. Read each group's statistics max.

### solution
```python
import pyarrow as pa, pyarrow.parquet as pq
t = pa.table({"x": list(range(1, 11)), "y": [i * i for i in range(1, 11)]})
pq.write_table(t, "/tmp/sq4.parquet", row_group_size=4)
md = pq.ParquetFile("/tmp/sq4.parquet").metadata
groups = md.num_row_groups
skippable = sum(1 for i in range(groups) if md.row_group(i).column(0).statistics.max <= 8)
```

### check
```python
print(groups, skippable)
```

### explain
Only the last group (rows 9-10) can contain `x > 8`; the other two are skipped without being read.

## quiz
### Where do Parquet min/max statistics live?
- [ ] In a separate database
- [ ] In the file name
- [x] In the file's metadata (footer) per column chunk
- [ ] They do not exist
> Engines read the footer first to decide what to read.

### Why can sorting data before writing help?
- [ ] It changes types
- [x] It makes min/max ranges narrow so more row groups can be skipped
- [ ] It encrypts data
- [ ] It deletes duplicates
> Sorted data clusters similar values together.

## mistake: Many tiny Parquet files
Each file has overhead and must be listed and opened. Compact small files into larger ones.

## mistake: Using Parquet for single-row updates
Parquet files are immutable. Updates need a table format (Delta, Iceberg, Hudi) or rewriting files.

## study
- Write the sample orders to Parquet with snappy and zstd, compare sizes.
- Read a Parquet footer and list statistics per row group.

## resources
- [Apache Parquet documentation](https://parquet.apache.org/docs/) — official
- [PyArrow Parquet docs](https://arrow.apache.org/docs/python/parquet.html) — official
