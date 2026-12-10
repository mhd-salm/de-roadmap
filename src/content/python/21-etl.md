id: py-etl
order: 21
title: Building an ETL Pipeline in Python
level: advanced
icon: 🏭
prereqs: py-testing
keywords: etl elt pipeline extract transform load staging idempotent incremental partition overwrite data quality checks config logging run metadata backfill
summary: Put everything together: a structured, idempotent, tested and observable extract → transform → load pipeline.

## explain
A pipeline is just functions wired together, but production pipelines share a set of habits that make them reliable.

### Structure: small steps with clear contracts
```python
def extract(run_date) -> dict[str, pd.DataFrame]: ...   # read sources, no business logic
def transform(raw) -> pd.DataFrame: ...                  # pure: input frames in, output frame out
def validate(df) -> None: ...                            # raise if the output breaks the contract
def load(df, run_date) -> int: ...                       # write idempotently, return row count
def run(run_date):                                       # orchestration + logging
    raw = extract(run_date); out = transform(raw); validate(out); return load(out, run_date)
```
Keeping `transform` **pure** (no I/O) makes it trivial to test with tiny DataFrames.

### Idempotency
Running the same job twice for the same date must give the same result, because jobs get retried and backfilled. Patterns:
- **Overwrite a partition**: delete the rows for `run_date` (or replace the `date=…` folder), then insert, inside one transaction.
- **Upsert/MERGE** on a business key.
- Never blindly append.

### Incremental processing and backfills
Process one **logical date** (or time window) per run, passed in as a parameter (orchestrators like Airflow pass the data interval). A backfill is then simply running the job for a list of past dates.

### Data quality gates
Check the output before publishing it: required columns present, keys unique, no nulls in required fields, row counts within expected bounds, totals reconcile with the source. Fail the run (or quarantine rows) rather than publishing wrong numbers.

### Observability
Log what happened (rows extracted, rejected, loaded, duration) and record **run metadata** (run id, date, status, counts) in a table, so you can answer "what ran, when, with what result?".

### Configuration
Paths, table names, dates and credentials come from parameters, environment variables or a config file, never hard-coded, so the same code runs locally, in CI and in production.

### Layers
Write raw data unchanged first (bronze), then cleaned/typed data (silver), then business tables (gold). If a transformation bug is found, you can rebuild silver and gold from bronze without re-extracting.

## analogy
A good pipeline is like a factory line with inspection stations: raw materials arrive and are logged, each station does one job, inspectors stop the line when parts are bad, and a logbook records every shift. Running the same shift again produces the same output, not double the output.

## realWorld
This is the core of the job. Whether the steps are Python functions called by Airflow, dbt models, or Spark jobs, the same principles apply: parameterised runs, idempotent loads, quality gates, run logs, and the ability to backfill safely.

## takeaways
- Split pipelines into extract / transform (pure) / validate / load.
- Make loads idempotent: overwrite the partition or upsert, never blind appends.
- Parameterise by logical date so retries and backfills are trivial.
- Gate publishing on data quality checks.
- Log counts and record run metadata for every run.

## example: The pipeline skeleton
```python
import pandas as pd, sqlite3, logging, sys

log = logging.getLogger("daily_sales")
log.handlers.clear()
h = logging.StreamHandler(sys.stdout); h.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
log.addHandler(h); log.setLevel(logging.INFO)

def extract():
    return {name: pd.read_csv(f"/data/{name}.csv") for name in ["orders", "order_items", "products"]}

def transform(raw):
    items = raw["order_items"].merge(raw["products"][["product_id", "category"]], on="product_id", validate="many_to_one")
    df = items.merge(raw["orders"], on="order_id", validate="many_to_one")
    df = df[df["status"] != "cancelled"]
    df = df.assign(revenue=df["quantity"] * df["unit_price"])
    out = (df.groupby(["order_date", "category"], as_index=False)
             .agg(orders=("order_id", "nunique"), revenue=("revenue", "sum")))
    out["revenue"] = out["revenue"].round(2)
    return out

def validate(df):
    assert not df.empty, "no rows"
    assert not df.duplicated(["order_date", "category"]).any(), "duplicate keys"
    assert (df["revenue"] > 0).all(), "non-positive revenue"

def load(df, con):
    with con:
        con.execute("CREATE TABLE IF NOT EXISTS daily_sales (order_date TEXT, category TEXT, orders INTEGER, revenue REAL, PRIMARY KEY (order_date, category))")
        con.execute("DELETE FROM daily_sales")
        con.executemany("INSERT INTO daily_sales VALUES (?, ?, ?, ?)", df.itertuples(index=False, name=None))
    return len(df)

con = sqlite3.connect(":memory:")
raw = extract()
log.info("extracted %s", {k: len(v) for k, v in raw.items()})
out = transform(raw)
validate(out)
log.info("loaded %d rows", load(out, con))
print(con.execute("SELECT category, ROUND(SUM(revenue), 2) FROM daily_sales GROUP BY category ORDER BY 2 DESC").fetchall())
```
Each step has one job. `transform` does no I/O, so it can be tested with small hand-made DataFrames. The full-refresh load (`DELETE` + `INSERT` in one transaction) is idempotent.

## example: Idempotent partition overwrite per run date
```python
import sqlite3
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE fact_orders (run_date TEXT, order_id INTEGER, amount REAL)")

def load_partition(con, run_date, rows):
    with con:
        con.execute("DELETE FROM fact_orders WHERE run_date = ?", (run_date,))
        con.executemany("INSERT INTO fact_orders VALUES (?, ?, ?)", [(run_date, oid, amt) for oid, amt in rows])

load_partition(con, "2024-07-01", [(1, 10.0), (2, 20.0)])
load_partition(con, "2024-07-02", [(3, 5.0)])
load_partition(con, "2024-07-01", [(1, 10.0), (2, 20.0)])
load_partition(con, "2024-07-01", [(1, 10.0), (2, 25.0), (4, 7.5)])
print(con.execute("SELECT run_date, COUNT(*), SUM(amount) FROM fact_orders GROUP BY run_date ORDER BY run_date").fetchall())
```
Re-running 1 July (a retry, then a corrected backfill) replaces that day's rows instead of duplicating them, and 2 July is untouched.

## example: Incremental runs and a backfill loop
```python
import pandas as pd
orders = pd.read_csv("/data/orders.csv", parse_dates=["order_date"])

def run_for_month(month: str) -> dict:
    start = pd.Timestamp(month + "-01")
    end = start + pd.offsets.MonthBegin(1)
    window = orders[(orders["order_date"] >= start) & (orders["order_date"] < end)]
    return {"month": month, "orders": len(window), "delivered": int((window["status"] == "delivered").sum())}

results = [run_for_month(m) for m in pd.period_range("2024-01", "2024-06", freq="M").astype(str)]
pd.DataFrame(results)
```
Each run handles exactly one half-open window `[start, end)`, so windows never overlap or leave gaps. A backfill is just a loop (or an orchestrator) calling the same function for past periods.

## example: Quality gate with a reconciliation check
```python
import pandas as pd
items = pd.read_csv("/data/order_items.csv")
source_total = round((items["quantity"] * items["unit_price"]).sum(), 2)

by_order = (items.assign(rev=items["quantity"] * items["unit_price"])
                 .groupby("order_id", as_index=False)["rev"].sum())
target_total = round(by_order["rev"].sum(), 2)

checks = {
    "row count > 0": len(by_order) > 0,
    "order_id unique": by_order["order_id"].is_unique,
    "totals reconcile": abs(source_total - target_total) < 0.01,
    "orders in source == orders in target": items["order_id"].nunique() == len(by_order),
}
for name, ok in checks.items():
    print("PASS" if ok else "FAIL", name)
print(source_total, target_total)
```
Reconciliation (does the output add up to the input?) catches dropped rows and accidental duplication from joins, two of the most common silent pipeline bugs.

## example: Run metadata
```python
import sqlite3, time, uuid

con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE pipeline_runs (run_id TEXT, job TEXT, run_date TEXT, status TEXT, rows_out INTEGER, seconds REAL, error TEXT)")

def tracked(job, run_date, fn):
    run_id, t0 = uuid.uuid4().hex[:8], time.perf_counter()
    try:
        rows = fn()
        status, error = "success", None
    except Exception as e:
        rows, status, error = None, "failed", f"{type(e).__name__}: {e}"
    with con:
        con.execute("INSERT INTO pipeline_runs VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (run_id, job, run_date, status, rows, round(time.perf_counter() - t0, 3), error))
    return status

print(tracked("daily_sales", "2024-07-01", lambda: 42))
print(tracked("daily_sales", "2024-07-02", lambda: 1 / 0))
for row in con.execute("SELECT job, run_date, status, rows_out, error FROM pipeline_runs"):
    print(row)
```
A runs table answers "did yesterday's job run, how many rows did it produce, and why did it fail?" without digging through logs.

## challenge: medium
Write a **pure** function `transform(orders, items)` (two DataFrames in, one out) that returns one row per **non-cancelled** order with columns `order_id`, `customer_id` and `total` (sum of quantity × unit_price, rounded to 2), sorted by `order_id` with a fresh index. Do not read files inside the function.

### starter
```python
import pandas as pd
orders = pd.read_csv("/data/orders.csv")
items = pd.read_csv("/data/order_items.csv")

def transform(orders, items):
    ...
```

### hint
Compute line totals, `groupby("order_id")` sum, merge with the filtered orders, select the columns, round, sort, `reset_index(drop=True)`.

### solution
```python
import pandas as pd
orders = pd.read_csv("/data/orders.csv")
items = pd.read_csv("/data/order_items.csv")

def transform(orders, items):
    totals = (items.assign(total=items["quantity"] * items["unit_price"])
                   .groupby("order_id", as_index=False)["total"].sum())
    live = orders[orders["status"] != "cancelled"][["order_id", "customer_id"]]
    out = live.merge(totals, on="order_id", how="inner", validate="one_to_one")
    out["total"] = out["total"].round(2)
    return out.sort_values("order_id").reset_index(drop=True)
```

### check
```python
result = transform(orders, items)
print(len(result), list(result.columns))
print(result.head(3).to_string())
tiny_orders = pd.DataFrame({"order_id": [1, 2], "customer_id": [9, 9], "status": ["delivered", "cancelled"]})
tiny_items = pd.DataFrame({"order_id": [1, 1, 2], "product_id": [1, 2, 3], "quantity": [2, 1, 5], "unit_price": [1.5, 2.0, 9.0]})
print(transform(tiny_orders, tiny_items).to_dict("records"))
```

### explain
The checker calls your function with a tiny hand-made input, exactly as a unit test would. That is only possible because the function does no file reading.

## challenge: hard
Write `load_day(con, day, rows)` that loads `(order_id, amount)` rows into the table `daily (day TEXT, order_id INTEGER, amount REAL)` **idempotently** for that `day`: all rows for the day are replaced in a single transaction. It must return the number of rows now stored for that day.

### starter
```python
import sqlite3
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE daily (day TEXT, order_id INTEGER, amount REAL)")

def load_day(con, day, rows):
    ...
```

### hint
Inside `with con:` run `DELETE FROM daily WHERE day = ?`, then `executemany` the inserts. Finally `SELECT COUNT(*) FROM daily WHERE day = ?`.

### solution
```python
import sqlite3
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE daily (day TEXT, order_id INTEGER, amount REAL)")

def load_day(con, day, rows):
    with con:
        con.execute("DELETE FROM daily WHERE day = ?", (day,))
        con.executemany("INSERT INTO daily VALUES (?, ?, ?)", [(day, oid, amt) for oid, amt in rows])
    return con.execute("SELECT COUNT(*) FROM daily WHERE day = ?", (day,)).fetchone()[0]
```

### check
```python
print(load_day(con, "2024-07-01", [(1, 10.0), (2, 20.0)]))
print(load_day(con, "2024-07-01", [(1, 10.0), (2, 20.0)]))
print(load_day(con, "2024-07-02", [(3, 5.0)]))
print(load_day(con, "2024-07-01", [(1, 12.0)]))
print(con.execute("SELECT day, COUNT(*), SUM(amount) FROM daily GROUP BY day ORDER BY day").fetchall())
```

### explain
The repeated load returns 2 again (not 4), and the corrected load for 1 July replaces it without touching 2 July: the definition of an idempotent, partition-scoped load.

## quiz
### What makes a load idempotent?
- [ ] Appending rows quickly
- [x] Running it again for the same input gives the same table (e.g. overwrite partition or upsert)
- [ ] Using pandas
- [ ] Running it only once
> Retries and backfills then become safe.

### Why keep the transform step free of file and database I/O?
- [ ] I/O is not allowed in Python
- [x] Pure functions are easy to unit-test with small in-memory inputs
- [ ] It is faster
- [ ] Orchestrators require it
> Tests can call it directly with tiny DataFrames.

### What is a reconciliation check?
- [ ] Re-running the pipeline
- [x] Comparing totals or counts between source and output to catch lost or duplicated data
- [ ] Checking code style
- [ ] Encrypting the output
> Mismatched totals reveal bad joins and dropped rows.

### How should a backfill be implemented?
- [ ] With a separate, special script
- [x] By running the same parameterised job for each past date/window
- [ ] By editing the production table by hand
- [ ] It is not possible
> Parameterised, idempotent jobs make backfills a loop.

## mistake: Blind appends
Appending without deleting the partition or upserting doubles the data on every retry. Every load must be safe to re-run.

## mistake: Hidden dates
Using `date.today()` deep inside the transform makes runs impossible to reproduce or backfill. Pass the logical date in as a parameter.

## mistake: Publishing without checks
A broken join that duplicates rows will happily load if nothing checks it. Gate the final write on quality checks and reconciliation.

## study
- Build the stage project: read the shop CSVs, clean and join them, validate, and write a daily summary to SQLite/DuckDB and Parquet, with logging and a runs table.
- Write pytest tests for your transform with tiny inputs.
- Run your job twice and for a past date to prove it is idempotent and backfillable.

## resources
- [Fundamentals of Data Engineering (book)](https://www.oreilly.com/library/view/fundamentals-of-data/9781098108298/) — Reis & Housley
- [Functional Data Engineering (Maxime Beauchemin)](https://maximebeauchemin.medium.com/functional-data-engineering-a-modern-paradigm-for-batch-data-processing-2327ec32c42a) — idempotent, partition-based pipelines
- [Apache Airflow best practices](https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html) — official
