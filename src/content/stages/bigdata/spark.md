id: spark
title: Apache Spark
level: tool
summary: Learn Spark's model (lazy transformations, actions, DAG of stages) with a lazy mini-DataFrame.
keywords: spark pyspark dataframe lazy transformation action catalyst partition executor driver rdd shuffle plan

## explain
**Apache Spark** is a distributed engine for large-scale data processing. You write DataFrame (or SQL) code on the **driver**; Spark splits the work into **tasks** that run on **executors** across a cluster.

### The key ideas
- **Lazy evaluation**: *transformations* (`select`, `filter`, `join`, `groupBy`) only build a logical plan. Nothing runs until an **action** (`count`, `show`, `collect`, `write`).
- **The optimiser (Catalyst)** rewrites the plan: pushes filters down, prunes columns, chooses join strategies.
- **Stages** are separated by shuffles (wide dependencies).
- **Partitions** are the unit of parallelism; one task processes one partition.
- Prefer **DataFrames/SQL** over RDDs and Python UDFs: built-in functions run in the JVM and are optimised, Python UDFs are slow.

```python
df = spark.read.parquet("s3://bucket/orders/")
(df.filter(df.status == "delivered")
   .groupBy("customer_id").count()
   .write.mode("overwrite").parquet("s3://bucket/out/"))
```
Spark cannot run in the browser, so you will build a lazy mini-DataFrame that behaves the same way: transformations record steps, an action executes them.

## analogy
Transformations are writing down a recipe; an action is actually cooking. Because the whole recipe is known first, the chef can reorder steps (filter before the expensive step).

## realWorld
Databricks, EMR, Dataproc and Synapse run Spark for ETL on data that no single machine can handle comfortably.

## takeaways
- Transformations are lazy; actions trigger execution.
- The optimiser reorders the plan; use `explain()` to inspect it.
- Wide operations create shuffle stage boundaries.
- Prefer built-in functions to Python UDFs.

## example: A lazy mini-DataFrame
```python
class LazyDF:
    def __init__(self, rows, steps=()):
        self.rows, self.steps = rows, tuple(steps)
    def filter(self, fn):
        return LazyDF(self.rows, self.steps + (("filter", fn),))
    def map(self, fn):
        return LazyDF(self.rows, self.steps + (("map", fn),))
    def collect(self):                       # action
        out = self.rows
        for kind, fn in self.steps:
            out = [fn(r) for r in out] if kind == "map" else [r for r in out if fn(r)]
        return out
    def explain(self):
        return " -> ".join(k for k, _ in self.steps) or "(scan only)"

df = LazyDF(range(10))
plan = df.filter(lambda x: x % 2 == 0).map(lambda x: x * x)
print(plan.explain())        # nothing has run yet
print(plan.collect())        # now it runs
```
Building `plan` did no work; `collect()` did. Spark's `df.explain()` shows the real, optimised plan.

## example: Why laziness enables optimisation
```python
rows = list(range(1_000))
calls = {"expensive": 0}
def expensive(x):
    calls["expensive"] += 1
    return x * 2

# filter AFTER the expensive map: wasteful
a = [y for y in (expensive(x) for x in rows) if y > 1_980]
cost_a = calls["expensive"]
calls["expensive"] = 0
# filter pushed BEFORE the map (what an optimiser does): same answer, fewer calls
b = [expensive(x) for x in rows if x * 2 > 1_980]
print(a == b, cost_a, calls["expensive"])
```
Predicate pushdown does the same result with 1,000 calls reduced to 9.

## example: What the PySpark code looks like
```python
code = '''
from pyspark.sql import functions as F
orders = spark.read.parquet("s3://lake/silver/orders")
daily = (orders
    .filter(F.col("status") == "delivered")
    .groupBy(F.to_date("order_ts").alias("day"))
    .agg(F.sum("total").alias("revenue"))
    .orderBy("day"))
daily.write.mode("overwrite").partitionBy("day").parquet("s3://lake/gold/daily_revenue")
'''
print(len(code.strip().splitlines()), "lines; transformations are lazy until .write")
```
This is reference code for a real cluster (the browser cannot start Spark). Compare it with the DuckDB version of the same query.

## challenge: easy
Using the `LazyDF` class from the first example (re-create it), set `result` to the collected values of `LazyDF(range(6)).map(lambda x: x + 1).filter(lambda x: x % 2 == 1)`.

### starter
```python
class LazyDF:
    def __init__(self, rows, steps=()):
        self.rows, self.steps = rows, tuple(steps)
    def filter(self, fn):
        return LazyDF(self.rows, self.steps + (("filter", fn),))
    def map(self, fn):
        return LazyDF(self.rows, self.steps + (("map", fn),))
    def collect(self):
        out = self.rows
        for kind, fn in self.steps:
            out = [fn(r) for r in out] if kind == "map" else [r for r in out if fn(r)]
        return out
```

### hint
`LazyDF(range(6)).map(...).filter(...).collect()`

### solution
```python
class LazyDF:
    def __init__(self, rows, steps=()):
        self.rows, self.steps = rows, tuple(steps)
    def filter(self, fn):
        return LazyDF(self.rows, self.steps + (("filter", fn),))
    def map(self, fn):
        return LazyDF(self.rows, self.steps + (("map", fn),))
    def collect(self):
        out = self.rows
        for kind, fn in self.steps:
            out = [fn(r) for r in out] if kind == "map" else [r for r in out if fn(r)]
        return out
result = LazyDF(range(6)).map(lambda x: x + 1).filter(lambda x: x % 2 == 1).collect()
```

### check
```python
print(result)
```

### explain
Only `collect()` (the action) ran the pipeline.

## challenge: medium
Add a `count()` action: write a function `count_after(df_rows, filter_fn)` that returns how many rows satisfy the filter, computing lazily with a generator (no list built). Set `n = count_after(range(1_000_000), lambda x: x % 7 == 0)`.

### hint
`sum(1 for r in rows if fn(r))`

### solution
```python
def count_after(df_rows, filter_fn):
    return sum(1 for r in df_rows if filter_fn(r))
n = count_after(range(1_000_000), lambda x: x % 7 == 0)
```

### check
```python
print(n)
```

### explain
Streaming through generators keeps memory flat, like Spark processing one partition at a time.

## quiz
### What triggers Spark to actually run a job?
- [ ] filter()
- [ ] select()
- [x] An action such as count(), collect() or write()
- [ ] Creating a DataFrame
> Transformations only build the plan.

### Why avoid Python UDFs when possible?
- [ ] They are illegal
- [x] They run outside the optimiser and serialise data between the JVM and Python
- [ ] They cannot use strings
- [ ] They need a licence
> Built-in functions are faster and optimisable.

## mistake: collect() on big data
`collect()` pulls everything to the driver and crashes it. Write results out or use `limit`.

## mistake: Ignoring partition count
Default shuffle partitions (200) may be far too many or too few. Check the Spark UI and tune, or enable adaptive query execution.

## study
- Run PySpark locally (`pip install pyspark`) and call `explain()` on a group-by.
- Read the Spark UI for a job and identify the shuffle stage.

## resources
- [Spark SQL guide](https://spark.apache.org/docs/latest/sql-programming-guide.html) — official
- [PySpark documentation](https://spark.apache.org/docs/latest/api/python/index.html) — API reference
