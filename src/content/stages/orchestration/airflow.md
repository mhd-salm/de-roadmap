id: airflow
title: Apache Airflow
level: tool
summary: Learn Airflow's model (DAG, task, operator, XCom, logical date) by building a decorator-based mini TaskFlow.
keywords: airflow dag task operator taskflow xcom schedule logical date data_interval catchup sensor scheduler executor

## explain
**Apache Airflow** is the most widely used workflow orchestrator. You define DAGs in Python files; the **scheduler** decides when runs are due, **executors/workers** run tasks, and the **web UI** shows state.

### Core concepts
- **DAG**: the workflow definition, with a `schedule` (cron or preset) and `start_date`.
- **Task / Operator**: a unit of work (`BashOperator`, `PythonOperator`, provider operators for S3, BigQuery, Snowflake).
- **TaskFlow API**: decorate Python functions with `@task`; return values pass between tasks automatically via **XCom** (small metadata only, never big data).
- **Logical date / data interval**: in the classic (Airflow 2) model a daily run labelled `2024-06-01` processes data for that day and starts after the day ends; newer versions can also schedule by trigger time, so check which timetable you use. Always use the interval, not `now()`, so reruns and backfills are correct.
- **Catchup/backfill**: create runs for past intervals.
- **Sensors** wait for a condition; **retries**, **SLAs**, **pools** and **trigger rules** control behaviour.

```python
from airflow.decorators import dag, task
from datetime import datetime

@dag(schedule="@daily", start_date=datetime(2024, 1, 1), catchup=False)
def orders_pipeline():
    @task
    def extract(): ...
    @task
    def load(rows): ...
    load(extract())

orders_pipeline()
```
Airflow is not installable in the browser, so you will build a miniature of the TaskFlow decorators to understand what they do.

## analogy
Airflow is a conductor: it does not play the instruments (your jobs do the work), it makes sure each starts at the right time, in the right order.

## realWorld
Typical use: schedule dbt runs, trigger Spark/Glue jobs, wait for files, run data checks, and send alerts, with the heavy compute happening in other systems.

## takeaways
- Airflow orchestrates; do not run heavy processing inside workers.
- Keep tasks idempotent and parameterise by the data interval.
- XCom is for small values; pass large data by reference (a path or table).
- The scheduler parses DAG files continuously: keep top-level code light.

## example: A mini @task decorator
```python
import graphlib

class Task:
    registry = {}
    def __init__(self, fn):
        self.fn, self.name = fn, fn.__name__
        Task.registry[self.name] = self
    def __call__(self, *upstream):
        self.upstream = upstream
        return self

def task(fn):
    return Task(fn)

@task
def extract():
    return [1, 2, 3]

@task
def double(rows):
    return [r * 2 for r in rows]

@task
def load(rows):
    return f"loaded {len(rows)} rows, sum={sum(rows)}"

result = load(double(extract()))

def run(final):
    deps, nodes = {}, {}
    def walk(t):
        nodes[t.name] = t
        deps[t.name] = {u.name for u in getattr(t, "upstream", ())}
        for u in getattr(t, "upstream", ()):
            walk(u)
    walk(final)
    out = {}
    for name in graphlib.TopologicalSorter(deps).static_order():
        t = nodes[name]
        out[name] = t.fn(*[out[u.name] for u in getattr(t, "upstream", ())])
    return out

print(run(result)["load"])
```
Calling `load(double(extract()))` builds the graph; running executes it in dependency order, passing return values (the XCom idea).

## example: Logical date and data interval
```python
from datetime import date, timedelta
def interval_for_run(run_date, schedule_days=1):
    start = run_date
    end = run_date + timedelta(days=schedule_days)
    return start, end        # process data in [start, end)

start, end = interval_for_run(date(2024, 6, 1))
print(start, end)
print(f"SELECT * FROM orders WHERE order_date >= '{start}' AND order_date < '{end}'")
```
The run labelled 2024-06-01 handles that day's data, and runs after 2024-06-02 begins. Re-running it always produces the same query.

## example: Catchup creates the missing runs
```python
from datetime import date, timedelta
start, today = date(2024, 6, 1), date(2024, 6, 5)
runs = [start + timedelta(days=i) for i in range((today - start).days)]
print([str(d) for d in runs])
```
With `catchup=True` the scheduler creates one run for each past interval that has ended; with `catchup=False` only the latest.

## challenge: easy
Compute `runs` with the dates (as strings, `YYYY-MM-DD`) of daily runs between 2024-03-01 and 2024-03-04 inclusive.

### hint
Loop with `timedelta(days=i)`.

### solution
```python
from datetime import date, timedelta
s = date(2024, 3, 1)
runs = [str(s + timedelta(days=i)) for i in range(4)]
```

### check
```python
print(runs)
```

### explain
A backfill is exactly this list: one run per interval, each parameterised by its date.

## challenge: medium
Write `retry(fn, attempts)` that calls `fn` until it succeeds, up to `attempts` calls, and returns `(result, calls_used)`; if all fail, re-raise the last error. Use it with a `flaky` function that fails twice then returns `"ok"` and set `out = retry(flaky, 5)`.

### starter
```python
state = {"n": 0}
def flaky():
    state["n"] += 1
    if state["n"] < 3:
        raise ConnectionError("temporary")
    return "ok"
def retry(fn, attempts):
    ...
```

### hint
Loop `for i in range(1, attempts + 1)` and `try: return fn(), i`; remember the last exception.

### solution
```python
state = {"n": 0}
def flaky():
    state["n"] += 1
    if state["n"] < 3:
        raise ConnectionError("temporary")
    return "ok"
def retry(fn, attempts):
    last = None
    for i in range(1, attempts + 1):
        try:
            return fn(), i
        except Exception as e:
            last = e
    raise last
out = retry(flaky, 5)
```

### check
```python
print(out)
```

### explain
Airflow's `retries` and `retry_delay` do this for you; the task must be idempotent for it to be safe.

## quiz
### What should you use XCom for?
- [ ] Passing large DataFrames
- [x] Passing small values such as paths, IDs and counts
- [ ] Storing logs
- [ ] Scheduling
> It is stored in Airflow's metadata database.

### Why use the data interval instead of `datetime.now()`?
- [ ] It is shorter
- [x] Reruns and backfills then process the correct period reproducibly
- [ ] now() is not allowed
- [ ] It speeds up the scheduler
> The same run always handles the same slice of data.

## mistake: Heavy work at DAG file top level
The scheduler re-parses DAG files often. Database calls or big imports at import time slow everything. Do work inside tasks.

## mistake: Using Airflow as the compute engine
Pandas on a worker with 200 GB of data will crash it. Trigger a warehouse or Spark job and wait.

## study
- Run Airflow locally with Docker or `astro dev init` and build a three-task DAG.
- Practise a backfill with `airflow dags backfill` for a few days.

## resources
- [Airflow documentation](https://airflow.apache.org/docs/apache-airflow/stable/index.html) — official
- [Astronomer Learn](https://www.astronomer.io/docs/learn) — free tutorials
