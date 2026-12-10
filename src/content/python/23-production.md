id: py-production
order: 23
title: Production Python: Config, CLI, Performance & PySpark
level: expert
icon: 🚀
prereqs: py-concurrency
keywords: production configuration environment variables argparse cli packaging pyproject docker profiling cProfile memory chunks performance vectorise pyspark spark dataframe lazy airflow
summary: Make pipelines configurable, runnable from the command line, fast and memory-safe, and see how the same ideas look in PySpark.

## explain
### Configuration from the environment
The same code must run on your laptop, in CI and in production with different settings. Read configuration from **environment variables** (12-factor style), optionally loaded from a local `.env` file that is never committed:
```python
import os
DB_URL = os.environ["DB_URL"]                         # required: fail fast if missing
BATCH_SIZE = int(os.environ.get("BATCH_SIZE", "10000"))  # optional with default
```
Secrets (passwords, tokens) come from a secrets manager or the orchestrator's connections, never from code or Git.

### Command-line interfaces
Pipelines are started by orchestrators, cron or CI as commands. `argparse` (standard library) turns arguments into typed options:
```python
import argparse
p = argparse.ArgumentParser(description="Load daily sales")
p.add_argument("--date", required=True)
p.add_argument("--dry-run", action="store_true")
args = p.parse_args()
```
Exit with a non-zero code on failure (an uncaught exception does this), so the orchestrator knows the run failed.

### Packaging and running
A `pyproject.toml` defines the package, its dependencies and console entry points (`orders-pipeline = "orders_pipeline.cli:main"`). In production the package is usually installed into a **Docker image** that the orchestrator runs, which pins the Python version and every dependency.

### Performance: measure first
1. **Measure** with `time.perf_counter()`, `cProfile`/`pstats`, or a sampling profiler like py-spy. Do not guess.
2. **Vectorise**: replace Python loops over rows with pandas/NumPy/Polars operations, or push the work into SQL (DuckDB, the warehouse).
3. **Read less**: select only needed columns (`usecols=`), filter early, use Parquet.
4. **Use efficient types**: `category` for repeated strings, smaller numeric types, Arrow-backed strings.
5. **Stream big inputs** in chunks (`pd.read_csv(..., chunksize=...)`, Polars lazy scans, generators) instead of loading everything.
6. **Scale out** only when one machine is not enough.

### PySpark: the same ideas at cluster scale
Spark DataFrames look like pandas/Polars, but they are **lazy** and **distributed** across a cluster:
```python
from pyspark.sql import SparkSession, functions as F
spark = SparkSession.builder.appName("daily_sales").getOrCreate()
items = spark.read.option("header", True).option("inferSchema", True).csv("s3://bucket/raw/order_items/")
daily = (items.withColumn("revenue", F.col("quantity") * F.col("unit_price"))
              .groupBy("order_id").agg(F.sum("revenue").alias("total")))
daily.write.mode("overwrite").partitionBy("order_date").parquet("s3://bucket/silver/daily/")
```
Transformations build a plan; actions (`count`, `show`, `write`, `collect`) run it. Avoid `collect()` on big data (it pulls everything to one machine), prefer built-in functions over Python UDFs, and understand shuffles (`groupBy`, `join`). Spark does not run in this browser Lab; the Big Data stage covers it in depth, and Databricks Free Edition is a good place to practise.

## analogy
A production pipeline is a well-run train service: a timetable (orchestrator) starts it with the right parameters (CLI arguments), the route settings come from the control room (environment variables), it reports delays immediately (non-zero exit codes and logs), and it is tuned by measuring where time is actually lost.

## realWorld
In a real job, your Python package is built into a Docker image by CI, Airflow (or Dagster, or a cloud scheduler) runs it as `orders-pipeline --date 2024-07-01`, configuration and secrets arrive as environment variables, logs go to the platform, and heavy transformations run in SQL engines or Spark, with Python orchestrating them.

## takeaways
- Configuration and secrets come from the environment, not from code.
- Give pipelines a CLI with explicit parameters (especially the run date), and fail with a non-zero exit code.
- Package with `pyproject.toml` and ship in a Docker image.
- Profile before optimising; vectorise, read less, stream in chunks.
- PySpark applies the same DataFrame ideas lazily across a cluster.

## example: Configuration from environment variables
```python
import os

def load_config(env=os.environ):
    missing = [k for k in ("DB_URL",) if k not in env]
    if missing:
        raise RuntimeError(f"missing required settings: {missing}")
    return {
        "db_url": env["DB_URL"],
        "batch_size": int(env.get("BATCH_SIZE", "10000")),
        "dry_run": env.get("DRY_RUN", "false").lower() in {"1", "true", "yes"},
    }

print(load_config({"DB_URL": "sqlite:///shop.db", "DRY_RUN": "yes"}))
try:
    load_config({})
except RuntimeError as e:
    print("RuntimeError:", e)
```
Passing the environment as a parameter (defaulting to `os.environ`) makes the function easy to test. Missing required settings fail immediately with a clear message, instead of failing halfway through a run.

## example: A command-line interface with argparse
```python
import argparse
from datetime import date

def build_parser():
    p = argparse.ArgumentParser(prog="orders-pipeline", description="Load daily sales into the warehouse")
    p.add_argument("--date", type=date.fromisoformat, required=True, help="logical run date, YYYY-MM-DD")
    p.add_argument("--tables", nargs="+", default=["orders", "order_items"])
    p.add_argument("--dry-run", action="store_true", help="do everything except the final write")
    return p

args = build_parser().parse_args(["--date", "2024-07-01", "--dry-run"])
print(args.date, type(args.date).__name__, args.tables, args.dry_run)
try:
    build_parser().parse_args(["--date", "07/01/2024"])
except SystemExit as e:
    print("invalid date -> exit code", e.code)
```
`type=date.fromisoformat` validates and converts the argument. Invalid input makes argparse print an error and exit with code 2, which an orchestrator treats as a failed run. (Here we pass a list instead of reading the real command line.)

## example: Profiling: find the slow part
```python
import cProfile, pstats, io

def slow_clean(rows):
    out = []
    for r in rows:
        if r.strip().lower() not in [x.strip().lower() for x in out]:
            out.append(r)
    return out

def fast_clean(rows):
    seen, out = set(), []
    for r in rows:
        key = r.strip().lower()
        if key not in seen:
            seen.add(key)
            out.append(r)
    return out

rows = [f"user{i % 300}@example.com " for i in range(3000)]
prof = cProfile.Profile()
prof.enable(); a = slow_clean(rows); prof.disable()
b = fast_clean(rows)
print(len(a), len(b), a == b)
s = io.StringIO()
pstats.Stats(prof, stream=s).sort_stats("cumulative").print_stats(3)
print("profile shows slow_clean near the top:", "slow_clean" in s.getvalue())
```
The slow version rebuilds and scans a list for every row (quadratic time); the profiler points straight at it. The fix (a set of normalised keys) gives the same result in linear time.

## example: Vectorise instead of looping
```python
import pandas as pd, numpy as np, time
rng = np.random.default_rng(0)
df = pd.DataFrame({"qty": rng.integers(1, 10, 200_000), "price": rng.uniform(1, 500, 200_000).round(2)})

t0 = time.perf_counter()
loop_total = [row.qty * row.price for row in df.itertuples()]
t_loop = time.perf_counter() - t0

t0 = time.perf_counter()
vec_total = df["qty"] * df["price"]
t_vec = time.perf_counter() - t0

print(np.allclose(loop_total, vec_total), "vectorised is faster:", t_vec < t_loop)
```
Even `itertuples` (the fastest row loop in pandas) is far slower than one vectorised expression over whole columns.

## example: Reading big files in chunks
```python
import pandas as pd
total_by_status = {}
rows_seen = 0
for chunk in pd.read_csv("/data/orders.csv", usecols=["order_id", "status"], chunksize=6):
    rows_seen += len(chunk)
    for status, n in chunk["status"].value_counts().items():
        total_by_status[status] = total_by_status.get(status, 0) + int(n)
print(rows_seen, dict(sorted(total_by_status.items())))
```
With `chunksize`, `read_csv` returns an iterator of small DataFrames, so memory use stays flat whatever the file size. `usecols` skips columns you do not need. (A chunk size of 6 is only for the demo; real jobs use tens of thousands of rows.)

## example: Memory savings with better dtypes
```python
import pandas as pd
orders = pd.read_csv("/data/orders.csv")
big = pd.concat([orders] * 2000, ignore_index=True)
before = big.memory_usage(deep=True).sum()
smaller = big.astype({"status": "category", "order_id": "int32", "customer_id": "int16"})
after = smaller.memory_usage(deep=True).sum()
print(len(big), f"{before / 1e6:.2f} MB -> {after / 1e6:.2f} MB", "smaller:", after < before)
print(smaller.dtypes)
```
A column with a handful of repeated strings stored as `category` keeps each distinct value once plus small integer codes. Smaller integer types are safe when you know the value range.

## challenge: medium
Write `parse_args(argv)` using `argparse` that accepts `--date` (required, converted with `date.fromisoformat`) and `--limit` (optional `int`, default `100`), and returns the parsed namespace.

### starter
```python
import argparse
from datetime import date

def parse_args(argv):
    ...
```

### hint
Create the parser, `add_argument("--date", type=date.fromisoformat, required=True)` and `add_argument("--limit", type=int, default=100)`, then `return p.parse_args(argv)`.

### solution
```python
import argparse
from datetime import date

def parse_args(argv):
    p = argparse.ArgumentParser()
    p.add_argument("--date", type=date.fromisoformat, required=True)
    p.add_argument("--limit", type=int, default=100)
    return p.parse_args(argv)
```

### check
```python
a = parse_args(["--date", "2024-07-01"])
print(a.date, a.limit, type(a.date).__name__)
b = parse_args(["--limit", "5", "--date", "2024-12-31"])
print(b.date, b.limit)
```

### explain
Typed arguments mean the rest of your code receives a real `date` and `int`, not strings.

## challenge: hard
Write `count_by_status(path, chunksize)` that reads the CSV at `path` **in chunks** with pandas (only the `status` column) and returns a dict mapping each status to its total count, with keys sorted alphabetically and plain `int` values.

### starter
```python
import pandas as pd

def count_by_status(path, chunksize):
    ...
```

### hint
Loop over `pd.read_csv(path, usecols=["status"], chunksize=chunksize)`, add up `chunk["status"].value_counts()` into a dict, then return `dict(sorted(...))` with `int(...)` values.

### solution
```python
import pandas as pd

def count_by_status(path, chunksize):
    totals = {}
    for chunk in pd.read_csv(path, usecols=["status"], chunksize=chunksize):
        for status, n in chunk["status"].value_counts().items():
            totals[status] = totals.get(status, 0) + int(n)
    return dict(sorted(totals.items()))
```

### check
```python
print(count_by_status("/data/orders.csv", 3))
print(count_by_status("/data/orders.csv", 100) == count_by_status("/data/orders.csv", 7))
```

### explain
The result is the same for any chunk size, which the checker verifies. Only one chunk is in memory at a time.

## quiz
### Where should database passwords for a production pipeline come from?
- [ ] A constant in the code
- [ ] A comment in the README
- [x] Environment variables injected from a secrets manager or the orchestrator
- [ ] The Git repository
> Secrets in code end up in Git history and logs.

### What should a pipeline command do when it fails?
- [ ] Print "error" and exit with code 0
- [x] Exit with a non-zero code so the orchestrator marks the run failed
- [ ] Retry forever
- [ ] Delete its output
> Orchestrators rely on exit codes (an uncaught exception exits non-zero).

### What is the first step when a job is too slow?
- [ ] Rewrite it in another language
- [ ] Add more servers
- [x] Measure/profile to find where the time goes
- [ ] Add caching everywhere
> Optimise the measured hotspot; guesses are usually wrong.

### In PySpark, when does work actually run?
- [ ] On every transformation
- [x] When an action such as `write`, `count` or `collect` is called
- [ ] When the SparkSession starts
- [ ] Never in local mode
> Transformations are lazy and build a plan that Spark optimises.

## mistake: Hard-coded environments
`if host == "prod-db-1":` scattered in code makes testing impossible. Put environment-specific values in configuration.

## mistake: collect() on big Spark DataFrames
`df.collect()` or `toPandas()` on billions of rows sends everything to the driver machine and crashes it. Aggregate or write in Spark, and collect only small results.

## mistake: Optimising the wrong thing
Hours spent micro-optimising Python while the job spends 95% of its time waiting on one unindexed SQL query. Profile end to end first.

## study
- Turn your ETL script into a package with a `pyproject.toml`, a CLI (`--date`, `--dry-run`) and configuration from environment variables.
- Write a Dockerfile for it and run it in a container.
- Profile your pipeline with `cProfile`, fix the top hotspot, and measure again.
- Try the same transformation in PySpark on Databricks Free Edition.

## resources
- [argparse tutorial](https://docs.python.org/3/howto/argparse.html) — official
- [The Python Profilers](https://docs.python.org/3/library/profile.html) — cProfile and pstats
- [pandas: Scaling to large datasets](https://pandas.pydata.org/docs/user_guide/scale.html) — official
- [PySpark getting started](https://spark.apache.org/docs/latest/api/python/getting_started/index.html) — official
- [The Twelve-Factor App: Config](https://12factor.net/config)
