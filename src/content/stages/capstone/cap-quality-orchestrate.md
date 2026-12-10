id: cap-quality-orchestrate
title: Step 3: Tests, quality and orchestration
level: intermediate
summary: Write data tests that fail loudly, run tasks in dependency order with retries and a run log, and make backfills safe.
keywords: capstone data tests quality not null unique referential integrity freshness dag retry run log backfill orchestration

## explain
### Data tests
Run them after each build, and **stop the pipeline** on failure:
- **not null** and **unique** on keys,
- **referential integrity**: every fact foreign key exists in the dimension,
- **accepted values** and ranges,
- **row-count reconciliation** between layers (clean rows = distinct raw keys),
- **freshness**: the newest timestamp is within the SLA.
Each test is a query that returns the bad rows; zero rows means pass.

### Orchestration
Tasks form a DAG. Run in dependency order, **retry** transient failures with a delay, record each attempt in a **run log** (task, status, attempts, duration), and skip downstream tasks when an upstream task fails. Tools like Airflow, Dagster or Prefect provide this; here you build the core idea.

### Backfills
Because loads are idempotent per partition (a date), a backfill is just "run the same DAG for each past date". Never write pipelines that depend on "today".

## analogy
Quality tests are the inspectors at each station of a factory line. The orchestrator is the conveyor that stops the line when an inspector rejects a part, and logs it.

## realWorld
A missing partner file produced zero rows one morning. A row-count test failed the run before the empty table reached the dashboard, and the alert named the source file.

## takeaways
- Tests are queries that return offending rows; zero means pass.
- Fail loudly and stop downstream tasks.
- Retry transient errors, never logical ones.
- Idempotent partitions make backfills trivial.

## example: Data tests as queries
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE dim AS SELECT * FROM (VALUES (1,'ana'),(2,'bo')) t(k, name);
CREATE TABLE fct AS SELECT * FROM (VALUES (10,1,5.0),(11,2,7.0),(12,3,2.0),(13,NULL,1.0),(13,1,9.0)) t(id, k, amt);""")
TESTS = {
 "fct.id unique": "SELECT id FROM fct GROUP BY id HAVING count(*) > 1",
 "fct.k not null": "SELECT * FROM fct WHERE k IS NULL",
 "fct.k in dim": "SELECT f.* FROM fct f LEFT JOIN dim d ON f.k = d.k WHERE f.k IS NOT NULL AND d.k IS NULL",
}
for name, sql in TESTS.items():
    print(name, "FAIL" if con.sql(sql).fetchall() else "ok")
```
All three tests fail on this deliberately broken data: a duplicate id, a null key and an orphan key.

## example: A tiny orchestrator with retries
```python
from graphlib import TopologicalSorter
log = []
attempts = {"flaky": 0}
def ok(): pass
def flaky():
    attempts["flaky"] += 1
    if attempts["flaky"] < 3: raise ConnectionError("temporary")
def broken(): raise ValueError("bad data")
TASKS = {"extract": ok, "load": flaky, "transform": broken, "report": ok}
DEPS = {"extract": [], "load": ["extract"], "transform": ["load"], "report": ["transform"]}
def run(max_retries=3):
    status = {}
    for t in TopologicalSorter(DEPS).static_order():
        if any(status[d] != "success" for d in DEPS[t]):
            status[t] = "skipped"; log.append((t, "skipped", 0)); continue
        for n in range(1, max_retries + 1):
            try:
                TASKS[t](); status[t] = "success"; break
            except ConnectionError:
                status[t] = "failed"
            except Exception:
                status[t] = "failed"; break
        log.append((t, status[t], n))
    return status
print(run())
print(log)
```
`load` succeeds on its third attempt, `transform` fails once (a logical error is not retried), and `report` is skipped.

## example: Backfill over a date range
```python
from datetime import date, timedelta
done = {}
def run_for(day):
    done[day] = f"rows for {day}"      # idempotent: same day overwrites, never duplicates
def backfill(start, end):
    d = start
    while d <= end:
        run_for(d)
        d += timedelta(days=1)
backfill(date(2024, 5, 1), date(2024, 5, 3))
backfill(date(2024, 5, 2), date(2024, 5, 4))
print(sorted(str(d) for d in done))
```
Overlapping backfills are harmless because each day overwrites its own partition.

## challenge: easy
Write `freshness_ok(latest_hour, now_hour, sla_hours)` returning True when the data is no older than the SLA. Set `r` for `(10, 12, 3)`, `(5, 12, 3)` and `(12, 12, 0)`.

### hint
`now_hour - latest_hour <= sla_hours`

### solution
```python
def freshness_ok(latest_hour, now_hour, sla_hours):
    return now_hour - latest_hour <= sla_hours
r = [freshness_ok(10, 12, 3), freshness_ok(5, 12, 3), freshness_ok(12, 12, 0)]
```

### check
```python
print(r)
```

### explain
Freshness is the cheapest test and catches stuck upstream jobs.

## challenge: medium
Write `run_with_retry(fn, max_attempts)` that calls `fn()` and retries on `ConnectionError`, returning `(attempts_used, "success")` or `(attempts_used, "failed")`. A `ValueError` must not be retried (return `(1, "failed")`). Set `r` using the helper tasks.

### starter
```python
state = {"n": 0}
def flaky():
    state["n"] += 1
    if state["n"] < 3: raise ConnectionError("x")
def logic_bug(): raise ValueError("bad")
def always_down(): raise ConnectionError("down")
```

### hint
Loop over attempts; catch `ConnectionError` and continue; catch `ValueError` and return immediately.

### solution
```python
state = {"n": 0}
def flaky():
    state["n"] += 1
    if state["n"] < 3: raise ConnectionError("x")
def logic_bug(): raise ValueError("bad")
def always_down(): raise ConnectionError("down")
def run_with_retry(fn, max_attempts):
    for attempt in range(1, max_attempts + 1):
        try:
            fn()
            return attempt, "success"
        except ConnectionError:
            continue
        except ValueError:
            return attempt, "failed"
    return max_attempts, "failed"
r = [run_with_retry(flaky, 5), run_with_retry(logic_bug, 5), run_with_retry(always_down, 2)]
```

### check
```python
print(r)
```

### explain
Retrying a logical error just fails slower and hides the bug.

## quiz
### What should a failing data test do?
- [ ] Log a warning and continue
- [x] Stop the run (or quarantine) and alert before bad data reaches consumers
- [ ] Delete the table
- [ ] Be ignored on weekends
> Fail loudly.

### Why are idempotent partitions good for backfills?
- [ ] They are smaller
- [x] Rerunning any date overwrites that date only, so overlaps are safe
- [ ] They avoid tests
- [ ] They need no keys
> Backfill equals rerun.

## mistake: Retrying every exception
Logic errors and bad data do not heal with retries. Retry only transient errors.

## mistake: Pipelines that read "today"
You cannot backfill. Pass the run date as a parameter.

## study
- Add three tests (unique, not null, relationships) to your capstone and make one fail on purpose.
- Port the mini orchestrator to an Airflow or Dagster DAG.

## resources
- [dbt tests](https://docs.getdbt.com/docs/build/data-tests) — official
- [Apache Airflow documentation](https://airflow.apache.org/docs/) — official
