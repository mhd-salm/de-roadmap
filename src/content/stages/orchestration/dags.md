id: dags
title: DAGs & dependencies
level: beginner
summary: Build a small DAG runner: topological order, parallel levels, failures and skipped downstream tasks.
keywords: dag directed acyclic graph task dependency topological sort retries upstream downstream orchestration

## explain
A **DAG** (directed acyclic graph) describes a workflow: nodes are tasks, edges are "must finish before" dependencies, and there are **no cycles**. An orchestrator reads the DAG and:
- runs a task once all its upstream tasks succeeded;
- runs independent tasks **in parallel**;
- **retries** failed tasks, and **skips** (or marks `upstream_failed`) anything that depends on a failure;
- records state per run so you can inspect, rerun or backfill.

Two ways to think about it: *task-centric* (Airflow: tasks do things) and *asset-centric* (Dagster: define the data you produce, and the graph follows).

You will implement the core of an orchestrator in about 25 lines.

## analogy
A recipe: you cannot ice the cake before baking it, but you can chop fruit and preheat the oven at the same time.

## realWorld
Nightly pipelines: extract orders and customers (parallel) → join/transform → data quality → publish dashboard. If extract fails, nothing downstream runs.

## takeaways
- DAG = tasks + dependencies, with no cycles.
- Independent branches run in parallel.
- A failure blocks only its downstream tasks.
- Orchestrators store run state to support retries and backfills.

## example: Topological order and parallel levels
```python
import graphlib
deps = {"extract_orders": set(), "extract_customers": set(),
        "transform": {"extract_orders", "extract_customers"},
        "quality": {"transform"}, "publish": {"quality"}}
ts = graphlib.TopologicalSorter(deps)
ts.prepare()
level = 0
while ts.is_active():
    ready = sorted(ts.get_ready())
    print(level, ready)          # these could run in parallel
    ts.done(*ready)
    level += 1
```
`get_ready()` returns every task whose upstream tasks are finished.

## example: A mini runner with failures
```python
import graphlib

def run_dag(deps, funcs):
    status = {}
    ts = graphlib.TopologicalSorter(deps)
    for task in ts.static_order():
        if any(status[u] != "success" for u in deps[task]):
            status[task] = "upstream_failed"
            continue
        try:
            funcs[task]()
            status[task] = "success"
        except Exception:
            status[task] = "failed"
    return status

def boom():
    raise RuntimeError("source down")

deps = {"extract": set(), "transform": {"extract"}, "load": {"transform"}, "notify": set()}
funcs = {"extract": boom, "transform": lambda: None, "load": lambda: None, "notify": lambda: None}
print(run_dag(deps, funcs))
```
The independent `notify` still runs; the failure only blocks tasks downstream of `extract`.

## example: Retries with backoff
```python
attempts = {"n": 0}
def flaky():
    attempts["n"] += 1
    if attempts["n"] < 3:
        raise ConnectionError("temporary")
    return "ok"

def with_retries(fn, retries=3, base_delay=1):
    delays = []
    for i in range(retries + 1):
        try:
            return fn(), delays
        except ConnectionError:
            delays.append(base_delay * 2 ** i)
    raise RuntimeError("gave up")
print(with_retries(flaky))
```
Exponential backoff (1, 2, 4, ... seconds) gives a struggling system time to recover.

## challenge: easy
Given `deps`, compute `roots`: the sorted list of tasks with no dependencies.

### starter
```python
deps = {"a": set(), "b": {"a"}, "c": {"a"}, "d": {"b", "c"}, "e": set()}
```

### hint
`sorted(t for t, u in deps.items() if not u)`

### solution
```python
deps = {"a": set(), "b": {"a"}, "c": {"a"}, "d": {"b", "c"}, "e": set()}
roots = sorted(t for t, u in deps.items() if not u)
```

### check
```python
print(roots)
```

### explain
Roots are the tasks an orchestrator can start immediately.

## challenge: medium
Compute the **levels** of the same DAG: a list of sorted lists, each the tasks that can run in parallel at that step. Set `levels`.

### starter
```python
import graphlib
deps = {"a": set(), "b": {"a"}, "c": {"a"}, "d": {"b", "c"}, "e": set()}
```

### hint
Loop `prepare()`, `get_ready()`, `done(...)` as in the example, collecting each batch.

### solution
```python
import graphlib
deps = {"a": set(), "b": {"a"}, "c": {"a"}, "d": {"b", "c"}, "e": set()}
ts = graphlib.TopologicalSorter(deps)
ts.prepare()
levels = []
while ts.is_active():
    ready = sorted(ts.get_ready())
    levels.append(ready)
    ts.done(*ready)
```

### check
```python
print(levels)
```

### explain
The number of levels is the critical path length: the minimum number of sequential steps no matter how many workers you have.

## challenge: hard
Detect a cycle: set `has_cycle` to True/False for `deps = {"a": {"c"}, "b": {"a"}, "c": {"b"}}`.

### hint
`TopologicalSorter(deps).prepare()` raises `graphlib.CycleError`.

### solution
```python
import graphlib
deps = {"a": {"c"}, "b": {"a"}, "c": {"b"}}
try:
    graphlib.TopologicalSorter(deps).prepare()
    has_cycle = False
except graphlib.CycleError:
    has_cycle = True
```

### check
```python
print(has_cycle)
```

### explain
Airflow rejects DAGs with cycles at parse time.

## quiz
### What does "acyclic" guarantee?
- [ ] Tasks run once a day
- [x] There is a valid execution order with no circular dependencies
- [ ] Tasks never fail
- [ ] Tasks are parallel
> A cycle would mean task A waits on itself.

### If task X fails, what should happen to unrelated tasks?
- [ ] They all stop
- [x] They keep running; only X's downstream tasks are blocked
- [ ] They rerun X
- [ ] They are deleted
> The DAG expresses exactly what depends on what.

## mistake: Hidden dependencies
A task that reads a table another task writes, without a declared edge, runs too early sometimes. Declare every dependency.

## mistake: Huge, tangled DAGs
Hundreds of tasks in one DAG are hard to reason about. Split by domain and connect via datasets/assets.

## study
- Sketch your project's pipeline as a DAG and mark what can run in parallel.
- Extend the mini runner with retries and a task timeout.

## resources
- [Airflow concepts: DAGs](https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/dags.html) — official
- [Python graphlib](https://docs.python.org/3/library/graphlib.html) — official
