id: p-api-ingest
title: Project 2: API ingestion with retries
level: beginner
summary: Pull paginated API data with backoff and idempotent writes, keeping the raw responses and a clean table.
keywords: project api ingestion pagination cursor retry exponential backoff rate limit idempotent raw json requests

## explain
**Goal:** pull data from a public API reliably, and be able to rerun it safely.

### Build it
1. Choose an API (weather, GitHub events, public transport, a games API).
2. **Paginate**: follow cursors or page numbers until the API says there is no more.
3. **Respect limits**: sleep between calls, honour `Retry-After`, send an identifying User-Agent.
4. **Retry** transient failures (timeouts, 429, 5xx) with **exponential backoff plus jitter**; do not retry 4xx client errors.
5. **Store raw**: save each response body as JSON with the request parameters and a timestamp.
6. **Write a clean table** with an **upsert by primary key** so a rerun never duplicates rows.
7. Log counts: pages fetched, rows seen, rows inserted, retries used.

### Deliverables
- `ingest.py` with a `--since` argument,
- raw JSON files and a clean table,
- tests using a fake API (as below), so tests do not need the network.

## analogy
Fetching pages from an API is like asking a librarian for one shelf at a time. You wait politely, ask again if the librarian was busy, and note which shelves you already have.

## realWorld
Production ingestion fails mostly in boring ways: a 429 at 3 a.m., a half-finished run, a source that repeats a record on two pages. Retries, raw storage and idempotent upserts handle all three.

## takeaways
- Paginate until exhausted, using the API's own cursor.
- Retry only transient errors, with backoff and jitter.
- Store raw responses so you can reprocess without refetching.
- Upsert by key for safe reruns.

## example: Cursor pagination against a fake API
```python
PAGES = {None: ([{"id": 1}, {"id": 2}], "c2"), "c2": ([{"id": 3}, {"id": 2}], "c3"), "c3": ([{"id": 4}], None)}
def api_get(cursor):
    return PAGES[cursor]
def fetch_all():
    cursor, out, pages = None, {}, 0
    while True:
        items, nxt = api_get(cursor)
        pages += 1
        for it in items:
            out[it["id"]] = it          # upsert by id: the repeat of id 2 is harmless
        if nxt is None: break
        cursor = nxt
    return pages, sorted(out)
print(fetch_all())
```
The API repeats id 2 across pages; keying by id deduplicates it.

## example: Retry with exponential backoff
```python
import random
def backoff_delays(max_retries, base=1.0, cap=30.0, jitter=False, rng=None):
    out = []
    for n in range(max_retries):
        d = min(cap, base * 2 ** n)
        if jitter:
            d = (rng or random).uniform(0, d)
        out.append(round(d, 2))
    return out
print(backoff_delays(6))
calls = {"n": 0}
def flaky():
    calls["n"] += 1
    if calls["n"] < 3: raise TimeoutError("slow")
    return "ok"
slept = []
def call_with_retry(fn, delays):
    for d in [*delays, None]:
        try: return fn()
        except TimeoutError:
            if d is None: raise
            slept.append(d)
print(call_with_retry(flaky, backoff_delays(4)), slept)
```
Delays double (1, 2, 4, 8, 16, capped at 30) and the third attempt succeeds. In real code `slept.append(d)` becomes `time.sleep(d)`, and jitter spreads clients out so they do not all retry at once.

## challenge: easy
Write `delays(n, base, cap)` returning the first n backoff delays (no jitter). Set `r = delays(7, 0.5, 10)`.

### hint
`min(cap, base * 2 ** i)` for `i` in `range(n)`.

### solution
```python
def delays(n, base, cap):
    return [min(cap, base * 2 ** i) for i in range(n)]
r = delays(7, 0.5, 10)
```

### check
```python
print(r)
```

### explain
The cap keeps one bad hour from creating minutes-long sleeps forever.

## challenge: medium
Write `fetch_all(get)` that follows `get(cursor) -> (items, next_cursor)` until `next_cursor` is None, and returns items de-duplicated by `id`, keeping the **last** version seen, sorted by id. Set `r` using the given `get`.

### starter
```python
DATA = {None: ([{"id": 1, "v": "a"}, {"id": 2, "v": "b"}], "x"), "x": ([{"id": 2, "v": "b2"}, {"id": 3, "v": "c"}], None)}
def get(cursor):
    return DATA[cursor]
```

### hint
A dict keyed by id overwritten on each sighting does "last wins" for free.

### solution
```python
DATA = {None: ([{"id": 1, "v": "a"}, {"id": 2, "v": "b"}], "x"), "x": ([{"id": 2, "v": "b2"}, {"id": 3, "v": "c"}], None)}
def get(cursor):
    return DATA[cursor]
def fetch_all(get):
    cursor, seen = None, {}
    while True:
        items, nxt = get(cursor)
        for it in items:
            seen[it["id"]] = it
        if nxt is None:
            break
        cursor = nxt
    return [seen[k] for k in sorted(seen)]
r = fetch_all(get)
```

### check
```python
print(r)
```

### explain
"Last version wins" matches how sources correct earlier records.

## quiz
### Which errors should you retry?
- [ ] All of them
- [x] Transient ones like timeouts, 429 and 5xx
- [ ] Only 404
- [ ] None
> Retrying a 400 just repeats the mistake.

### Why store raw API responses?
- [ ] To use more disk
- [x] You can reprocess after a bug fix without calling the API again
- [ ] APIs require it
- [ ] It speeds up the API
> Raw is your replay buffer.

## mistake: Retrying forever with no backoff
You hammer a struggling server and get blocked. Back off with a cap and a maximum number of attempts.

## mistake: Plain INSERT on reruns
A rerun duplicates rows. Use upsert by primary key.

## study
- [ ] Pick an API and read its pagination and rate-limit docs.
- [ ] Write the ingest with cursor loop, backoff and a User-Agent.
- [ ] Save raw JSON per page.
- [ ] Upsert into a clean table by id.
- [ ] Test with a fake API and a failing-then-succeeding function.
- [ ] Rerun twice and show the row count does not change.

## resources
- [Requests library](https://requests.readthedocs.io/) — HTTP in Python
- [AWS: exponential backoff and jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) — why jitter matters
