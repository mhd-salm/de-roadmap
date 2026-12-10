id: dagster
title: Dagster & software-defined assets
level: tool
summary: Think in data assets instead of tasks: build a mini asset graph that materializes only what is stale.
keywords: dagster asset software-defined materialize partitions sensors resources lineage freshness asset graph

## explain
**Dagster** is an orchestrator that is **asset-centric**. Instead of "run task A then task B", you declare the **data assets** you want to exist (a table, a file, a model) and the assets they depend on. Dagster derives the DAG, shows **lineage**, and tracks **materializations** (when each asset was last built).

```python
from dagster import asset

@asset
def raw_orders(): ...

@asset
def clean_orders(raw_orders): ...      # dependency = parameter name
```

Concepts: **assets** and **asset checks**, **partitions** (daily slices you can backfill), **resources** (configurable connections like a warehouse), **schedules and sensors**, **IO managers** (where asset values are stored), and tight **dbt** integration (each dbt model becomes an asset).

Dagster is not installable in the browser; you will build the core idea: assets as functions whose parameter names are dependencies, with materialization only when upstream data changed.

## analogy
A task orchestrator is a to-do list; an asset orchestrator is an inventory system that knows what each product is made from and what is out of date.

## realWorld
A data team wants "the daily revenue table is fresh and its inputs are tested": assets, checks and freshness policies express exactly that.

## takeaways
- Declare assets and their dependencies; the DAG follows.
- Lineage and materialization history come for free.
- Partitions model time slices and backfills.
- Resources separate configuration from logic.

## example: Assets from function signatures
```python
import inspect, graphlib
ASSETS = {}
def asset(fn):
    ASSETS[fn.__name__] = fn
    return fn

@asset
def raw_orders():
    return [1, 2, 3, 4]
@asset
def clean_orders(raw_orders):
    return [x for x in raw_orders if x % 2 == 0]
@asset
def revenue(clean_orders):
    return sum(clean_orders) * 10

deps = {name: set(inspect.signature(fn).parameters) for name, fn in ASSETS.items()}
print(deps)
values = {}
for name in graphlib.TopologicalSorter(deps).static_order():
    values[name] = ASSETS[name](*[values[d] for d in deps[name]])
print(values["revenue"])
```
Parameter names are the dependency declarations; Dagster does the same with real objects.

## example: Materialize only stale assets
```python
import graphlib
deps = {"raw": set(), "clean": {"raw"}, "report": {"clean"}}
version = {"raw": 2, "clean": 1, "report": 1}        # version of each materialization
built_from = {"clean": {"raw": 1}, "report": {"clean": 1}}

def stale(deps, version, built_from):
    out = []
    for name in graphlib.TopologicalSorter(deps).static_order():
        for up in deps[name]:
            if built_from[name][up] != version[up] or up in out:
                out.append(name)
                break
    return out
print(stale(deps, version, built_from))
```
`raw` changed, so `clean` is stale, and therefore `report` is too. Up-to-date assets are skipped.

## example: Partitions and backfill
```python
from datetime import date, timedelta
partitions = [date(2024, 6, 1) + timedelta(days=i) for i in range(5)]
materialized = {date(2024, 6, 1), date(2024, 6, 2), date(2024, 6, 4)}
missing = [str(p) for p in partitions if p not in materialized]
print(missing)
```
Dagster's UI shows this grid of materialized vs missing partitions and lets you backfill just the gaps.

## challenge: easy
Given `fns` (name to function), set `deps` to a dict name to sorted list of parameter names, using `inspect.signature`.

### starter
```python
import inspect
def a(): pass
def b(a): pass
def c(a, b): pass
fns = {"a": a, "b": b, "c": c}
```

### hint
`sorted(inspect.signature(fn).parameters)`

### solution
```python
import inspect
def a(): pass
def b(a): pass
def c(a, b): pass
fns = {"a": a, "b": b, "c": c}
deps = {n: sorted(inspect.signature(f).parameters) for n, f in fns.items()}
```

### check
```python
print(deps)
```

### explain
No explicit edges were written: dependencies are inferred from the code.

## challenge: medium
Given `partitions` and the set `done`, set `todo` to the sorted list of partitions not yet done, and `pct` to the percentage done rounded to 1 decimal.

### starter
```python
partitions = [f"2024-06-{d:02d}" for d in range(1, 9)]
done = {"2024-06-01", "2024-06-02", "2024-06-05"}
```

### hint
List comprehension for `todo`; `len(done) / len(partitions) * 100`.

### solution
```python
partitions = [f"2024-06-{d:02d}" for d in range(1, 9)]
done = {"2024-06-01", "2024-06-02", "2024-06-05"}
todo = sorted(p for p in partitions if p not in done)
pct = round(len(done) / len(partitions) * 100, 1)
```

### check
```python
print(todo, pct)
```

### explain
Backfills in an asset orchestrator target exactly the missing partitions.

## quiz
### What does "asset-centric" mean?
- [ ] Tasks are ordered by name
- [x] You declare the data you produce and its dependencies; execution follows
- [ ] Only files are allowed
- [ ] No scheduling
> The graph is of data, not of jobs.

### What is a partition used for?
- [ ] Encryption
- [x] Splitting an asset into slices (e.g. days) that can be built and backfilled independently
- [ ] Splitting code
- [ ] Scheduling only
> Time-sliced assets make reruns cheap.

## mistake: Putting heavy compute in the orchestrator process
Offload to the warehouse or Spark; the orchestrator should coordinate.

## mistake: Assets that do too much
One asset that loads, cleans and publishes cannot be partially rebuilt. Split into steps with clear outputs.

## study
- Run the Dagster tutorial locally and open the asset graph UI.
- Convert one of your pipelines into three assets with a check each.

## resources
- [Dagster documentation](https://docs.dagster.io/) — official
- [Dagster University](https://courses.dagster.io/) — free courses
