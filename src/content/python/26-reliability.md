id: py-reliability
order: 26
title: Reliable Pipelines: Retries with Backoff, Timeouts & Structured Logging
level: expert
icon: 🛟
prereqs: py-pytest-data
keywords: retry exponential backoff jitter timeout transient permanent error idempotent deadline retry-after tenacity logging logger handler formatter json structured log run id adapter extra exception traceback observability
summary: Make pipeline steps survive flaky networks and tell you what happened: retry only the right errors with capped, jittered backoff, set timeouts, and log structured, correlated, secret-free messages.

## explain
Networks drop, APIs return 503, databases restart. A pipeline that works only when nothing goes wrong is a demo. Two habits make the difference: **retry the right failures the right way**, and **log enough to explain every run afterwards**.

### Transient vs permanent errors
| Kind | Examples | What to do |
|---|---|---|
| **Transient** | timeouts, connection reset, HTTP 429 (rate limit), 500/502/503/504, "deadlock detected" | retry with backoff |
| **Permanent** | HTTP 400/401/403/404, validation errors, `KeyError`, a bug | **do not retry**: fail fast and report |
Retrying a permanent error wastes time and can hammer a service. Decide which exception types are retryable (`retry_on=(TimeoutError, ConnectionError)`) and let everything else propagate immediately.

### Exponential backoff with a cap and jitter
Waiting a fixed second between attempts makes thousands of clients retry in lockstep and flatten a recovering service. Instead:
```
delay(attempt) = min(cap, base * 2 ** attempt)        # 1, 2, 4, 8, ... up to the cap
sleep(random.uniform(0, delay))                        # "full jitter" spreads clients out
```
Also set a **maximum number of attempts** (3 to 6) and, for long chains, an overall **deadline**. If the server sends a `Retry-After` header, honour it.

### Retries need idempotency
Retrying is only safe if running the step twice gives the same result: upserts, partition overwrites, deduplication by key, idempotency keys on POST requests. If the first attempt actually succeeded but the response was lost, the retry must not create a duplicate. (See the upsert and design lessons.)

### Timeouts everywhere
A call with no timeout can hang forever and block the whole schedule. Always set one: `requests.get(url, timeout=(3.05, 30))` means connect timeout 3 seconds and read timeout 30. Database drivers and cloud SDKs have equivalents.

### Don't multiply retries
Orchestrators (Airflow `retries`, `retry_delay`) retry *tasks*; libraries retry *calls*. Three in-code attempts inside a task that the orchestrator retries three times is nine attempts and long delays. Pick one layer per kind of failure: small, fast retries for network calls inside the code; task-level retries for whole-step failures.

### In practice
Use a library for the mechanics (`tenacity`, `urllib3.Retry` for HTTP sessions, your cloud SDK's built-in retry config), but understand what they do, and make the **sleep and random functions injectable** in your own code so that tests run instantly and deterministically.

### Logging: tell the story of a run
```python
import logging
log = logging.getLogger(__name__)      # one logger per module; name shows where the message came from
log.info("loaded %s rows from %s", n, source)          # lazy formatting: not built if level is off
log.warning("rejected %s rows (%.1f%%)", bad, pct)
log.exception("extract failed")                         # inside except: logs the message and the traceback
```
- **Configure once**, in the entry point (`logging.basicConfig(level=..., format=...)` or a handler you attach), never inside library code or modules.
- **Levels**: DEBUG (details for developers), INFO (normal progress and counts), WARNING (something odd but handled), ERROR (a step failed), CRITICAL (the run cannot continue).
- **Write to stdout/stderr** in containers; the platform (Airflow, Kubernetes, CloudWatch) collects it.
- **Structured logs**: emit JSON, one object per line, so tools can filter by fields (`run_id`, `table`, `rows`). 
- **Correlation**: add a `run_id` (and task or table name) to every record with a `LoggerAdapter`, a `Filter` or `contextvars`, so you can pull the whole story of one run.
- **What to log**: start/end, input and output **counts**, durations, retries (with attempt number), the reason for each rejected-row category, and the version of the code.
- **What never to log**: passwords, tokens, API keys, full customer records or other personal data. Log ids and counts.
- **Logs are not alerts**: turn the important facts (failures, row-count drops, freshness) into metrics or checks with alerting; do not make humans read logs to find out something broke.

## analogy
Retrying with backoff is **redialling a busy phone line**: wait a bit, then a bit longer, not all callers at the same instant, and give up after a few tries, because redialling a number that does not exist (a permanent error) never works. Logging is the **flight recorder**: you hope never to need it, but when something goes wrong it must have recorded who, what, when and how many.

## realWorld
A nightly API extract failed one night in twenty because of a 503 at the provider. Adding capped, jittered retries on 429/5xx and a read timeout cut the failures to nearly zero. Separately, a structured log with `run_id` and row counts let the on-call engineer see in one query that a Tuesday run read 0 rows, long before the dashboards went stale.

## takeaways
- Retry only transient errors; fail fast on permanent ones.
- Backoff is exponential, capped and jittered, with a limited number of attempts and a deadline.
- Retries are only safe when the step is idempotent.
- Always set timeouts, and avoid stacking retries at several layers.
- Configure logging once at the entry point; log counts, durations and a `run_id`, as structured lines; never secrets or personal data.
- Make `sleep` and the random source injectable so tests are instant and deterministic.

## example: Which errors deserve a retry?
```python
RETRYABLE_STATUS = {429, 500, 502, 503, 504}

def should_retry(exc=None, status=None):
    if exc is not None:
        return isinstance(exc, (TimeoutError, ConnectionError))
    return status in RETRYABLE_STATUS

for case in [dict(exc=TimeoutError()), dict(exc=ConnectionResetError()), dict(exc=ValueError("bad row")),
             dict(status=503), dict(status=404), dict(status=429)]:
    print(case, "->", should_retry(**case))
```
`ConnectionResetError` is a subclass of `ConnectionError`, so it is retried; a `ValueError` or a 404 will never get better by waiting.

## example: The backoff schedule, with a cap and jitter
```python
import random

def backoff_delays(attempts, base=1.0, cap=30.0):
    return [min(cap, base * 2 ** i) for i in range(attempts)]

print(backoff_delays(8))

rng = random.Random(42)                     # seeded, so the output is repeatable
jittered = [round(rng.uniform(0, d), 2) for d in backoff_delays(5)]
print(jittered, all(0 <= j <= d for j, d in zip(jittered, backoff_delays(5))))
```
Without the cap the eighth wait would be 128 seconds. Full jitter picks a random point between 0 and the delay, so clients spread out.

## example: A retry helper with injectable sleep
```python
import random

def retry(fn, attempts=4, base=1.0, cap=30.0, retry_on=(ConnectionError, TimeoutError), sleep=None, rng=None):
    sleep = sleep or (lambda s: None)
    rng = rng or random.Random(0)
    for attempt in range(attempts):
        try:
            return fn()
        except retry_on as exc:
            if attempt == attempts - 1:
                raise
            delay = rng.uniform(0, min(cap, base * 2 ** attempt))
            print(f"attempt {attempt + 1} failed ({type(exc).__name__}); waiting {delay:.2f}s")
            sleep(delay)

calls = {"n": 0}
def flaky():
    calls["n"] += 1
    if calls["n"] < 3:
        raise ConnectionError("reset by peer")
    return "ok"

slept = []
print(retry(flaky, sleep=slept.append), "after", calls["n"], "calls; slept", len(slept), "times")
```
Passing `sleep=slept.append` records the waits instead of really waiting, which is how you test retry logic in milliseconds.

## example: Permanent errors propagate immediately
```python
def retry(fn, attempts=4, retry_on=(ConnectionError,), sleep=lambda s: None):
    for attempt in range(attempts):
        try:
            return fn()
        except retry_on:
            if attempt == attempts - 1:
                raise
            sleep(2 ** attempt)

calls = {"n": 0}
def bad_input():
    calls["n"] += 1
    raise ValueError("amount must be numeric")

try:
    retry(bad_input)
except ValueError as e:
    print("raised immediately:", e, "| calls made:", calls["n"])
```
A `ValueError` is not in `retry_on`, so it escapes on the first call. Retrying it three more times would only delay the error.

## example: Logging to a stream with levels and a format
```python
import io, logging

stream = io.StringIO()
handler = logging.StreamHandler(stream)
handler.setFormatter(logging.Formatter("%(levelname)s %(name)s: %(message)s"))
log = logging.getLogger("etl.orders")
log.handlers.clear()
log.addHandler(handler)
log.setLevel(logging.INFO)
log.propagate = False

log.debug("this is hidden at INFO level")
log.info("loaded %d rows from %s", 1200, "orders.csv")
log.warning("rejected %d rows (%.1f%%)", 12, 100 * 12 / 1200)
try:
    int("abc")
except ValueError:
    log.exception("parse step failed")

for line in stream.getvalue().splitlines():
    if not line.startswith(("Traceback", "  ", "ValueError")):
        print(line)
```
`log.exception` records the message and the full traceback (filtered out of this printout). The DEBUG line never appears because the level is INFO. In a real program, `logging.basicConfig(...)` in `main()` replaces the handler set-up.

## example: Structured JSON logs with a run id
```python
import io, json, logging

class JsonFormatter(logging.Formatter):
    def format(self, record):
        payload = {"level": record.levelname, "logger": record.name, "message": record.getMessage()}
        for key in ("run_id", "table", "rows"):
            if hasattr(record, key):
                payload[key] = getattr(record, key)
        return json.dumps(payload, sort_keys=True)

stream = io.StringIO()
handler = logging.StreamHandler(stream)
handler.setFormatter(JsonFormatter())
base = logging.getLogger("etl.json_demo")
base.handlers.clear()
base.addHandler(handler)
base.setLevel(logging.INFO)
base.propagate = False

log = logging.LoggerAdapter(base, {"run_id": "2024-06-01T02:00"})
log.info("loaded", extra={"run_id": "2024-06-01T02:00", "table": "orders", "rows": 1200})
log.warning("rejected rows", extra={"run_id": "2024-06-01T02:00", "table": "orders", "rows": 12})
print(stream.getvalue())
```
One JSON object per line is trivial for CloudWatch, Datadog or Loki to filter: `run_id = ... AND rows > 0`. (In production you also add a timestamp field.)

## example: A step that retries, counts and logs a summary
```python
import io, logging, random

stream = io.StringIO()
logging.basicConfig(stream=stream, level=logging.INFO, format="%(levelname)s %(message)s", force=True)
log = logging.getLogger("etl.extract")

attempts_seen = []
def fetch_page(page):
    attempts_seen.append(page)
    if page == 2 and attempts_seen.count(2) < 3:
        raise TimeoutError("read timed out")
    return [{"id": page * 10 + i} for i in range(3)]

def with_retry(fn, *args, attempts=4, sleep=lambda s: None):
    for i in range(attempts):
        try:
            return fn(*args)
        except TimeoutError as e:
            log.warning("page %s attempt %d/%d failed: %s", args[0], i + 1, attempts, e)
            if i == attempts - 1:
                raise
            sleep(min(30, 2 ** i))

rows = []
for page in range(1, 4):
    rows.extend(with_retry(fetch_page, page))
log.info("extract finished: pages=%d rows=%d retries=%d", 3, len(rows), len(attempts_seen) - 3)
print(stream.getvalue(), end="")
```
One run produced exactly the facts you want afterwards: which page struggled, how many attempts it took, and the totals.

## challenge: easy
Write `backoff_delays(attempts, base=1.0, cap=30.0)` returning a list of `attempts` delays where the delay for attempt `i` (starting at 0) is `min(cap, base * 2 ** i)`.

### starter
```python
def backoff_delays(attempts, base=1.0, cap=30.0):
    ...
```

### hint
A list comprehension over `range(attempts)`.

### solution
```python
def backoff_delays(attempts, base=1.0, cap=30.0):
    return [min(cap, base * 2 ** i) for i in range(attempts)]
```

### check
```python
print(backoff_delays(5))
print(backoff_delays(8))
print(backoff_delays(4, base=0.5, cap=3))
print(backoff_delays(0))
```

### explain
The delays double (1, 2, 4, 8, 16) until the cap stops them growing (30, 30, ...). Capping prevents absurdly long waits late in a retry sequence.

## challenge: medium
Write `retry(fn, attempts=4, base=1.0, retry_on=(ConnectionError,), sleep=None)`. Call `fn()`; on an exception in `retry_on`, wait `base * 2 ** attempt` seconds by calling `sleep(delay)` (default: do not wait) and try again, up to `attempts` calls in total. After the last failed attempt re-raise the exception. Exceptions not in `retry_on` must propagate **immediately**, without any sleeping.

### starter
```python
def retry(fn, attempts=4, base=1.0, retry_on=(ConnectionError,), sleep=None):
    ...
```

### hint
Loop `for attempt in range(attempts)`, `try: return fn()`, `except retry_on:` re-raise on the last attempt, else call `sleep(base * 2 ** attempt)` if `sleep` is given.

### solution
```python
def retry(fn, attempts=4, base=1.0, retry_on=(ConnectionError,), sleep=None):
    for attempt in range(attempts):
        try:
            return fn()
        except retry_on:
            if attempt == attempts - 1:
                raise
            if sleep:
                sleep(base * 2 ** attempt)
```

### check
```python
log = []
state = {"n": 0}
def flaky():
    state["n"] += 1
    if state["n"] < 3:
        raise ConnectionError("down")
    return "done"
print(retry(flaky, sleep=log.append), state["n"], log)

log2, state2 = [], {"n": 0}
def always_down():
    state2["n"] += 1
    raise ConnectionError("down")
try:
    retry(always_down, sleep=log2.append)
except ConnectionError:
    print("gave up after", state2["n"], "calls; waits", log2)

log3, state3 = [], {"n": 0}
def bad():
    state3["n"] += 1
    raise ValueError("bad input")
try:
    retry(bad, sleep=log3.append)
except ValueError:
    print("ValueError after", state3["n"], "call; waits", log3)
```

### explain
With four attempts there are three waits (1, 2, 4 seconds); there is no point waiting after the last failure. The `ValueError` is not retryable, so it escapes on the first call and no sleep is recorded.

## challenge: hard
Write `make_logger(stream, run_id)` returning a logger whose records are written to `stream` as **one JSON object per line** with the keys `level`, `logger`, `message` and `run_id` (sorted keys). Use a custom `logging.Formatter` subclass and a `LoggerAdapter` (or `extra`) to carry the `run_id`. Use the logger name `"etl.job"`, level INFO, and make sure it does not propagate to the root logger or duplicate handlers if called twice.

### starter
```python
import io, json, logging

def make_logger(stream, run_id):
    ...
```

### hint
A `Formatter` subclass whose `format` builds a dict from `record.levelname`, `record.name`, `record.getMessage()` and `getattr(record, "run_id", None)`, then `json.dumps(..., sort_keys=True)`. Clear existing handlers before adding yours, set `propagate = False`, and return `logging.LoggerAdapter(logger, {"run_id": run_id})`.

### solution
```python
import io, json, logging

class JsonFormatter(logging.Formatter):
    def format(self, record):
        return json.dumps({
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "run_id": getattr(record, "run_id", None),
        }, sort_keys=True)

def make_logger(stream, run_id):
    logger = logging.getLogger("etl.job")
    logger.handlers.clear()
    handler = logging.StreamHandler(stream)
    handler.setFormatter(JsonFormatter())
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    logger.propagate = False
    return logging.LoggerAdapter(logger, {"run_id": run_id})
```

### check
```python
buf = io.StringIO()
log = make_logger(buf, "run-42")
log = make_logger(buf, "run-42")      # calling twice must not duplicate output
log.debug("hidden")
log.info("loaded %d rows", 1200)
log.warning("rejected %d rows", 12)
lines = buf.getvalue().strip().splitlines()
print(len(lines))
for line in lines:
    print(json.loads(line))
```

### explain
Every line is machine-parseable and carries the `run_id`, so a log search for one run returns its complete story. Clearing the handlers before adding one avoids the common bug of duplicated log lines when configuration code runs more than once.

## quiz
### Which error should NOT be retried?
- [ ] A connection timeout
- [ ] HTTP 503
- [x] HTTP 400 or a validation error
- [ ] HTTP 429
> Permanent errors will not improve with waiting; retrying wastes time and may harm the service.

### Why add jitter to exponential backoff?
- [ ] To make logs shorter
- [x] To stop many clients from retrying at the same moments and overloading a recovering service
- [ ] To avoid timeouts
- [ ] It is required by HTTP
> Random delays spread the retries out.

### What must be true before a step is safe to retry?
- [ ] It must be fast
- [x] It must be idempotent: running it twice leaves the same result
- [ ] It must log at DEBUG level
- [ ] It must use threads
> Otherwise a retry after a lost response creates duplicates.

### Where should logging be configured?
- [ ] At the top of every module
- [x] Once, in the program's entry point
- [ ] Inside each function
- [ ] In the library code you import
> Modules just call `logging.getLogger(__name__)`; the application decides handlers and levels.

## mistake: Retrying everything
`except Exception: retry` hides bugs and turns a quick, clear failure into a slow, confusing one. Name the retryable exceptions.

## mistake: No timeout
The default for many HTTP clients is to wait forever. One stuck connection then blocks the whole run until someone notices.

## mistake: Logging secrets and personal data
A debug line that prints a request with its Authorization header, or a full customer row, leaks credentials or personal data into log storage that many people can read. Log ids, counts and categories.

## mistake: Using print or f-string logging in loops
Prints cannot be filtered by level or collected with context, and `log.info(f"...")` formats the string even when the level is disabled. Use `log.info("... %s", value)`.

## study
- Add retries with backoff and a timeout to the API ingestion script from the earlier lessons; test it with a fake function that fails twice.
- Replace the prints in an ETL script with structured logging that includes a `run_id` and row counts.
- Install `tenacity` locally and rewrite `retry` with it; compare the code size and features.
- Do the Practice tasks.

## resources
- [Logging HOWTO](https://docs.python.org/3/howto/logging.html) and [Logging Cookbook](https://docs.python.org/3/howto/logging-cookbook.html) — official
- [AWS Builders' Library: Timeouts, retries and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) — the classic explanation
- [tenacity](https://tenacity.readthedocs.io/) — a widely used retry library
- [urllib3 Retry](https://urllib3.readthedocs.io/en/stable/reference/urllib3.util.html#urllib3.util.Retry) — HTTP-level retries
