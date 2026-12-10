id: py-concurrency
order: 22
title: Concurrency: Threads, Processes & asyncio
level: expert
icon: 🧵
prereqs: py-etl
keywords: concurrency parallelism threading ThreadPoolExecutor ProcessPoolExecutor multiprocessing GIL asyncio async await gather semaphore io-bound cpu-bound
summary: Speed up I/O-bound work with threads or asyncio and CPU-bound work with processes, and know which one to choose.

## explain
### I/O-bound vs CPU-bound
- **I/O-bound**: the program mostly **waits** (API calls, database queries, file downloads). Doing many waits at the same time gives big speed-ups.
- **CPU-bound**: the program mostly **computes** (parsing, compressing, heavy maths in pure Python). Only real parallelism on several CPU cores helps.

### The GIL
In the standard CPython build, the **Global Interpreter Lock** lets only one thread run Python bytecode at a time. Threads still help for I/O (the GIL is released while waiting), but not for pure-Python CPU work. Libraries like NumPy, pandas, Polars and DuckDB do their heavy work in C/Rust and often release the GIL or use their own threads. (Python 3.13+ also offers an optional "free-threaded" build without the GIL, which was experimental in 3.13 and is supported but still opt-in in later versions.)

### concurrent.futures: the simple, high-level API
```python
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor, as_completed

with ThreadPoolExecutor(max_workers=8) as pool:      # I/O-bound
    results = list(pool.map(fetch_page, page_numbers))

with ProcessPoolExecutor() as pool:                  # CPU-bound (separate processes, one per core)
    results = list(pool.map(parse_file, paths))
```
`pool.map` keeps input order; `submit` + `as_completed` gives results as soon as each finishes. Exceptions raised in workers are re-raised when you read the result.

### asyncio
`asyncio` runs many I/O tasks concurrently in **one thread** by switching between them at every `await`:
```python
import asyncio
async def fetch(i):
    await asyncio.sleep(1)       # stands in for an async HTTP call (e.g. httpx/aiohttp)
    return i
async def main():
    return await asyncio.gather(*(fetch(i) for i in range(100)))
asyncio.run(main())              # ~1 second total, not 100
```
Use an `asyncio.Semaphore` to limit concurrency (APIs have rate limits). asyncio needs async-aware libraries (`httpx`, `aiohttp`, `asyncpg`); calling a blocking function inside a coroutine blocks every task.

### Choosing
| Workload | Tool |
|---|---|
| Tens to hundreds of API calls / downloads | `ThreadPoolExecutor` (simplest) or asyncio |
| Thousands of concurrent connections | asyncio |
| Pure-Python CPU work on many files | `ProcessPoolExecutor` |
| DataFrame/SQL work | Let Polars/DuckDB/Spark parallelise for you |

Always bound concurrency (`max_workers`, semaphores) to respect rate limits and database connection limits.

### In this Lab
The browser Python (Pyodide) runs in a single Web Worker without OS threads or processes, so the examples below use **asyncio**, which works fully here. The thread and process pool code above runs as-is on your computer.

## analogy
One cook (one thread) can still make ten dishes at once if most of the time is waiting for ovens: start one, start the next while it bakes (asyncio / threads for I/O). If every dish needs constant chopping, you need more cooks in more kitchens (processes for CPU).

## realWorld
Extractors fetch hundreds of API pages or S3 objects concurrently to finish in minutes instead of hours; loaders upload files in parallel; CPU-heavy parsing of many files uses process pools. Orchestrators add another level of parallelism by running independent tasks at the same time.

## takeaways
- I/O-bound → threads or asyncio; CPU-bound → processes (or vectorised libraries).
- The GIL blocks parallel pure-Python CPU work in threads, not waiting.
- `concurrent.futures` is the easiest API; `pool.map` keeps order.
- asyncio needs async libraries and `await`; never call blocking code inside coroutines.
- Always limit concurrency to respect rate limits and connection pools.

## example: Sequential vs concurrent waiting with asyncio
```python
import asyncio, time

async def fake_api_call(page):
    await asyncio.sleep(0.2)          # pretend network latency
    return {"page": page, "rows": page * 10}

async def sequential(pages):
    return [await fake_api_call(p) for p in pages]

async def concurrent(pages):
    return await asyncio.gather(*(fake_api_call(p) for p in pages))

async def main():
    pages = list(range(1, 11))
    t0 = time.perf_counter(); a = await sequential(pages); t_seq = time.perf_counter() - t0
    t0 = time.perf_counter(); b = await concurrent(pages); t_con = time.perf_counter() - t0
    print(a == b, f"sequential ≈ {t_seq:.1f}s, concurrent ≈ {t_con:.1f}s")
    print(b[:2])

await main()
```
Ten calls of 0.2 s each take about 2 s one after another, but about 0.2 s concurrently. `gather` returns results **in the order of the inputs**. (The Lab allows top-level `await`; in a script you would call `asyncio.run(main())`.)

## example: Limiting concurrency with a Semaphore
```python
import asyncio

async def main():
    limit = asyncio.Semaphore(3)
    active = 0
    peak = 0

    async def fetch(i):
        nonlocal active, peak
        async with limit:
            active += 1
            peak = max(peak, active)
            await asyncio.sleep(0.05)
            active -= 1
            return i * i

    results = await asyncio.gather(*(fetch(i) for i in range(10)))
    print(results)
    print("max requests in flight:", peak)

await main()
```
Only 3 tasks can be inside the `async with limit:` block at once, which keeps you under an API's rate or connection limit.

## example: Handling errors in concurrent tasks
```python
import asyncio

async def fetch(i):
    await asyncio.sleep(0.01)
    if i % 4 == 0:
        raise ConnectionError(f"page {i} failed")
    return i

async def main():
    results = await asyncio.gather(*(fetch(i) for i in range(1, 9)), return_exceptions=True)
    ok = [r for r in results if not isinstance(r, Exception)]
    failed = [str(r) for r in results if isinstance(r, Exception)]
    print("ok:", ok)
    print("failed:", failed)

await main()
```
With `return_exceptions=True`, one failure does not cancel everything: you get the results and the exceptions side by side, and can retry only the failed pages.

## example: What threads look like (runs on your computer)
```python
code = '''
from concurrent.futures import ThreadPoolExecutor
import requests

def fetch(page):
    r = requests.get("https://api.example.com/items", params={"page": page}, timeout=30)
    r.raise_for_status()
    return r.json()

with ThreadPoolExecutor(max_workers=8) as pool:
    pages = list(pool.map(fetch, range(1, 51)))
'''
print(code)
print("Threads and processes are not available in the browser Lab, so this is shown as text.")
```
On a normal Python installation this fetches 50 pages with 8 requests in flight at a time. Swap `ThreadPoolExecutor` for `ProcessPoolExecutor` for CPU-heavy functions.

## challenge: medium
Write an async function `fetch_all(ids)` that calls the provided `get_user(i)` coroutine for every id **concurrently** with `asyncio.gather`, and returns the list of results in the same order as `ids`.

### starter
```python
import asyncio

async def get_user(i):
    await asyncio.sleep(0.05)
    return {"id": i, "name": f"user{i}"}

async def fetch_all(ids):
    ...
```

### hint
`return await asyncio.gather(*(get_user(i) for i in ids))` (gather returns a list in input order).

### solution
```python
import asyncio

async def get_user(i):
    await asyncio.sleep(0.05)
    return {"id": i, "name": f"user{i}"}

async def fetch_all(ids):
    return list(await asyncio.gather(*(get_user(i) for i in ids)))
```

### check
```python
import time
t0 = time.perf_counter()
users = await fetch_all([3, 1, 2, 5, 4, 6, 8, 7, 9, 10])
elapsed = time.perf_counter() - t0
print([u["id"] for u in users])
print("concurrent:", elapsed < 0.4)
```

### explain
Ten calls of 0.05 s run together in roughly 0.05 s; sequentially they would take 0.5 s. The checker verifies both the order and that the calls overlapped.

## challenge: hard
Write `async def fetch_limited(ids, limit)` that fetches every id with the provided `fetch(i)` coroutine, with **at most `limit` calls running at the same time**, and returns the results in input order. The provided code tracks the peak number of concurrent calls.

### starter
```python
import asyncio
state = {"active": 0, "peak": 0}

async def fetch(i):
    state["active"] += 1
    state["peak"] = max(state["peak"], state["active"])
    await asyncio.sleep(0.02)
    state["active"] -= 1
    return i * 10

async def fetch_limited(ids, limit):
    ...
```

### hint
Create `sem = asyncio.Semaphore(limit)`, wrap each call in `async def one(i): async with sem: return await fetch(i)`, then gather.

### solution
```python
import asyncio
state = {"active": 0, "peak": 0}

async def fetch(i):
    state["active"] += 1
    state["peak"] = max(state["peak"], state["active"])
    await asyncio.sleep(0.02)
    state["active"] -= 1
    return i * 10

async def fetch_limited(ids, limit):
    sem = asyncio.Semaphore(limit)

    async def one(i):
        async with sem:
            return await fetch(i)

    return list(await asyncio.gather(*(one(i) for i in ids)))
```

### check
```python
state["peak"] = 0
print(await fetch_limited(list(range(12)), 4))
print("peak <= 4:", state["peak"] <= 4, "| peak > 1:", state["peak"] > 1)
```

### explain
The semaphore caps concurrency (respecting rate limits) while still overlapping calls, which the checker confirms by requiring a peak above 1 but not above 4.

## quiz
### Which tool fits downloading 200 files from object storage?
- [x] A thread pool or asyncio
- [ ] A process pool
- [ ] A single for loop
- [ ] NumPy
> Downloads are I/O-bound: most time is spent waiting on the network.

### Why don't threads speed up pure-Python number crunching in standard CPython?
- [ ] Threads are not supported
- [x] The GIL lets only one thread execute Python bytecode at a time
- [ ] Python is single-core only
- [ ] Threads always crash
> Use processes, or vectorised libraries that release the GIL.

### What does `asyncio.gather(*coros)` return?
- [ ] Results in completion order
- [x] Results in the order the coroutines were passed
- [ ] Only the first result
- [ ] Nothing
> Use `asyncio.as_completed` if you want completion order.

### What happens if you call a blocking `time.sleep(5)` inside a coroutine?
- [ ] Only that task waits
- [x] The whole event loop and every task freeze for 5 seconds
- [ ] It is converted to `await asyncio.sleep(5)`
- [ ] It raises an error
> Use `await asyncio.sleep` and async libraries inside coroutines.

## mistake: Unbounded concurrency
Firing 10,000 requests at once triggers rate limits, bans or exhausted database connections. Bound concurrency with `max_workers` or a semaphore.

## mistake: Blocking calls inside async code
`requests.get` or `time.sleep` inside a coroutine blocks every task. Use `httpx.AsyncClient`, `aiohttp`, `asyncio.sleep`, or run blocking code with `asyncio.to_thread`.

## mistake: Processes for tiny tasks
Starting processes and sending data between them has overhead. For small or I/O-bound tasks, process pools are slower than threads.

## study
- On your computer, time downloading 20 web pages sequentially, with a `ThreadPoolExecutor`, and with asyncio + httpx.
- Parse many CSV files with a `ProcessPoolExecutor` and compare with a single process.
- Read the `concurrent.futures` and asyncio documentation.

## resources
- [concurrent.futures](https://docs.python.org/3/library/concurrent.futures.html) — official
- [asyncio](https://docs.python.org/3/library/asyncio.html) — official
- [Python support for free threading](https://docs.python.org/3/howto/free-threading-python.html) — official HOWTO
