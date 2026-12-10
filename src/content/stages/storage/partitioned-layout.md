id: partitioned-layout
title: Partitioned layouts
level: intermediate
summary: Hive-style folder partitions, partition pruning, and the small-files and over-partitioning traps.
keywords: partition hive pruning folder year month day small files layout dt=

## explain
Data lakes organise files into folders by column values: `orders/year=2024/month=06/part-0.parquet`. This is **Hive-style partitioning**. When a query filters `year = 2024 AND month = 6`, the engine only lists and reads those folders: **partition pruning**.

### Choosing partition columns
- Pick columns that are **often filtered** and have **low cardinality** (date, region).
- Avoid high-cardinality columns (user_id): millions of folders and tiny files.
- Aim for files of at least ~100 MB; too many small files slow every query.

You will write partitioned data, see the paths, and model pruning.

## analogy
Partitioning is filing folders by year and month. To find June 2024 you open one drawer instead of searching the whole cabinet.

## realWorld
Raw event data is usually partitioned by ingestion date, and warehouses (BigQuery partitioned tables, Snowflake clustering) apply the same pruning idea internally.

## takeaways
- Partition by commonly filtered, low-cardinality columns (often date).
- Folder names like `year=2024` carry the partition values.
- Pruning skips whole folders without reading files.
- Too many partitions or tiny files hurts performance.

## example: Writing a partitioned dataset
```python
import pyarrow as pa, pyarrow.parquet as pq, os
t = pa.table({
    "order_id": [1, 2, 3, 4, 5, 6],
    "year": [2024, 2024, 2024, 2025, 2025, 2025],
    "month": [1, 1, 2, 1, 2, 2],
    "amount": [10.0, 20.0, 30.0, 40.0, 50.0, 60.0],
})
pq.write_to_dataset(t, "/tmp/lake_orders", partition_cols=["year", "month"])
paths = sorted(os.path.relpath(os.path.join(d, f), "/tmp/lake_orders") for d, _, fs in os.walk("/tmp/lake_orders") for f in fs)
print(len(paths))
print(sorted(os.path.dirname(p) for p in paths))
```
Each distinct (year, month) pair becomes its own folder.

## example: Reading with a partition filter
```python
import pyarrow as pa, pyarrow.parquet as pq, pyarrow.dataset as ds
t = pa.table({"order_id": [1, 2, 3, 4, 5, 6], "year": [2024, 2024, 2024, 2025, 2025, 2025],
              "month": [1, 1, 2, 1, 2, 2], "amount": [10.0, 20.0, 30.0, 40.0, 50.0, 60.0]})
pq.write_to_dataset(t, "/tmp/lake_orders2", partition_cols=["year", "month"])
d = ds.dataset("/tmp/lake_orders2", format="parquet", partitioning="hive")
r = d.to_table(filter=(ds.field("year") == 2025) & (ds.field("month") == 2))
print(r.num_rows, sorted(r.column("order_id").to_pylist()))
```
Only the `year=2025/month=2` folder is read. The partition columns come from the folder names.

## example: A pruning calculator
```python
partitions = [f"year={y}/month={m:02d}" for y in (2023, 2024) for m in range(1, 13)]
wanted = [p for p in partitions if p.startswith("year=2024") and int(p[-2:]) >= 10]
print(len(partitions), len(wanted), wanted)
```
Reading 3 of 24 partitions is an 8x reduction in files touched.

## challenge: easy
Write a function `partition_path(row)` returning `"dt=YYYY-MM-DD"` from a dict with a `date` key. Set `p = partition_path({"date": "2024-06-07", "id": 1})`.

### hint
`f"dt={row['date']}"`

### solution
```python
def partition_path(row):
    return f"dt={row['date']}"
p = partition_path({"date": "2024-06-07", "id": 1})
```

### check
```python
print(p)
```

### explain
Using the date as the partition key lets daily loads write into exactly one folder, making reruns easy to overwrite.

## challenge: medium
Given `files` (list of paths), set `pruned` to those matching region `eu` and year 2024, by parsing the `key=value` parts of each path.

### starter
```python
files = [
    "sales/region=eu/year=2024/a.parquet",
    "sales/region=us/year=2024/b.parquet",
    "sales/region=eu/year=2023/c.parquet",
    "sales/region=eu/year=2024/d.parquet",
]
# pruned = ...
```

### hint
Split each path on `/`, split parts containing `=` into a dict, then compare.

### solution
```python
files = [
    "sales/region=eu/year=2024/a.parquet",
    "sales/region=us/year=2024/b.parquet",
    "sales/region=eu/year=2023/c.parquet",
    "sales/region=eu/year=2024/d.parquet",
]
def keys(path):
    return dict(p.split("=", 1) for p in path.split("/") if "=" in p)
pruned = [f for f in files if keys(f).get("region") == "eu" and keys(f).get("year") == "2024"]
```

### check
```python
print(pruned)
```

### explain
Engines do exactly this on the object listing, before opening any file.

## quiz
### Which column is a bad partition key?
- [ ] event_date
- [ ] region
- [x] user_id with millions of values
- [ ] country
> High cardinality creates huge numbers of tiny files.

### What is partition pruning?
- [ ] Deleting old partitions
- [x] Skipping partitions that cannot match the query filter
- [ ] Compressing partitions
- [ ] Merging partitions
> It avoids reading data that cannot satisfy the filter.

## mistake: Over-partitioning
Partitioning by day and hour and customer yields millions of tiny files. Partition coarsely and cluster/sort within files.

## mistake: Filtering with a function on the partition column
`WHERE substr(dt,1,4)='2024'` may prevent pruning in some engines. Filter directly on the partition column.

## study
- Partition the sample orders by month, then query one month and print the paths read.
- Compare the file count when partitioning by `customer_id`.

## resources
- [PyArrow datasets](https://arrow.apache.org/docs/python/dataset.html) — official
- [Hive partitioning in DuckDB](https://duckdb.org/docs/stable/data/partitioning/hive_partitioning) — official
