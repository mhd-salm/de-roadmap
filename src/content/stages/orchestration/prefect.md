id: prefect
title: Prefect: flows, tasks & retries
level: tool
summary: See how decorators turn Python functions into observable, retryable flows, by building a mini Prefect.
keywords: prefect flow task retries cache deployment work pool decorator state pythonic orchestration

## explain
**Prefect** orchestrates ordinary Python: you decorate functions with `@flow` and `@task`, and Prefect adds **retries, caching, logging, state tracking and scheduling** without you writing a DAG file.

```python
from prefect import flow, task

@task(retries=3, retry_delay_seconds=10)
def fetch(day): ...

@flow
def daily(day):
    data = fetch(day)
    load(data)
```

- **Flows** are the unit you run and schedule; **tasks** are steps inside a flow with their own state (Pending, Running, Completed, Failed, Retrying, Cached).
- Dependencies come from normal Python data flow (pass one task's result to another), and dynamic logic (loops, conditionals) just works.
- **Deployments** package a flow with a schedule and infrastructure (**work pools**: Docker, Kubernetes, serverless).
- **Caching** skips a task whose inputs have not changed; **retries** handle transient failures.

Compared with Airflow: more dynamic and Pythonic, less strict DAG-up-front. Compared with Dagster: task-centric rather than asset-centric.

Since Prefect is not installed in the browser, you will build a miniature to see what the decorators do.

## analogy
Prefect is a flight recorder bolted onto your script: it behaves the same, but records every step and can retry the ones that failed.

## realWorld
Small teams adopt Prefect to turn existing scripts into scheduled, monitored jobs with little rewriting.

## takeaways
- Decorators add state, retries and caching to plain functions.
- Dependencies are just function calls.
- Deployments attach schedules and infrastructure.
- Choose tools by team style: DAG-first, asset-first or Pythonic.

## example: A mini task decorator with retries
```python
import functools
log = []

def task(retries=0):
    def deco(fn):
        @functools.wraps(fn)
        def wrapper(*a, **kw):
            for attempt in range(retries + 1):
                try:
                    result = fn(*a, **kw)
                    log.append((fn.__name__, "Completed", attempt + 1))
                    return result
                except Exception as e:
                    log.append((fn.__name__, "Failed" if attempt == retries else "Retrying", attempt + 1))
                    if attempt == retries:
                        raise
        return wrapper
    return deco

calls = {"n": 0}
@task(retries=2)
def fetch():
    calls["n"] += 1
    if calls["n"] < 3:
        raise ConnectionError("blip")
    return [1, 2, 3]

@task()
def total(rows):
    return sum(rows)

print(total(fetch()))
for entry in log:
    print(entry)
```
The same function runs three times; each state is recorded, like Prefect's run history.

## example: Caching by inputs
```python
cache, runs = {}, []
def cached_task(fn):
    def wrapper(*args):
        if args in cache:
            return cache[args]
        runs.append(args)
        cache[args] = fn(*args)
        return cache[args]
    return wrapper

@cached_task
def expensive(day):
    return f"data for {day}"

expensive("2024-06-01"); expensive("2024-06-01"); expensive("2024-06-02")
print(runs)
```
The second call with the same input is served from the cache: only two real executions.

## example: Dynamic fan-out
```python
def process(day):
    return day.upper()
days = ["mon", "tue", "wed"]
results = [process(d) for d in days]       # a flow can loop; tasks are created at run time
print(results)
```
In Prefect you can `.map()` or loop over a list known only at runtime; Airflow needs dynamic task mapping for this.

## challenge: easy
Write a decorator `counted` that counts calls in `fn.calls`. Decorate `f`, call it 3 times and set `n = f.calls`.

### hint
Increment an attribute on the wrapper function.

### solution
```python
import functools
def counted(fn):
    @functools.wraps(fn)
    def wrapper(*a, **kw):
        wrapper.calls += 1
        return fn(*a, **kw)
    wrapper.calls = 0
    return wrapper
@counted
def f():
    return 1
f(); f(); f()
n = f.calls
```

### check
```python
print(n)
```

### explain
This is how orchestrators count attempts and attach metadata.

## challenge: medium
Write `retry(times)` as a decorator that retries on `ValueError`. With `flaky` failing the first two calls, set `out = flaky()` and `attempts = state["n"]`.

### starter
```python
state = {"n": 0}
```

### hint
Loop `times + 1` attempts and re-raise on the last.

### solution
```python
state = {"n": 0}
def retry(times):
    def deco(fn):
        def wrapper(*a, **kw):
            for i in range(times + 1):
                try:
                    return fn(*a, **kw)
                except ValueError:
                    if i == times:
                        raise
        return wrapper
    return deco
@retry(3)
def flaky():
    state["n"] += 1
    if state["n"] < 3:
        raise ValueError("not yet")
    return "ok"
out = flaky()
attempts = state["n"]
```

### check
```python
print(out, attempts)
```

### explain
Retries must be paired with idempotent tasks.

## quiz
### How does Prefect know task dependencies?
- [ ] From a YAML file
- [x] From normal Python data flow: one task's result passed to another
- [ ] From file names
- [ ] From a database
> No separate DAG definition is required.

### What does caching a task do?
- [ ] Speeds up the network
- [x] Skips re-running when inputs are unchanged
- [ ] Encrypts outputs
- [ ] Prevents retries
> Useful for expensive deterministic steps.

## mistake: Retrying non-idempotent tasks
A retried insert can duplicate rows. Make tasks idempotent first.

## mistake: Putting secrets in flow parameters
They appear in the UI and logs. Use blocks or a secrets manager.

## study
- Install Prefect locally and turn a script into a flow with retries.
- Create a deployment with a daily schedule.

## resources
- [Prefect documentation](https://docs.prefect.io/) — official
- [Prefect concepts: flows and tasks](https://docs.prefect.io/v3/concepts/flows) — official
