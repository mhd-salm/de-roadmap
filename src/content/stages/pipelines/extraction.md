id: extraction
title: Extraction: APIs, pagination & incremental loads
level: intermediate
summary: Pull data safely: pagination, retries with backoff, rate limits and watermark-based incremental extraction.
keywords: extract api pagination cursor offset retry backoff rate limit incremental watermark updated_at full load

## explain
Extraction is the E of ETL/ELT. The questions that matter:

### Full vs incremental
- **Full load**: copy everything each time. Simple, correct for small tables, expensive for big ones.
- **Incremental**: only new/changed rows since the last run, using a **watermark** (`updated_at` > last seen, or an increasing ID). Store the watermark only **after** the load succeeded. Beware: it misses hard deletes (use CDC) and relies on trustworthy timestamps; overlap by a small safety window and dedupe.

### APIs
- **Pagination**: offset/limit (can skip or repeat rows if data changes), **cursor/keyset** (stable, preferred).
- **Rate limits**: respect `429` and `Retry-After`; use **exponential backoff with jitter**.
- **Auth**: tokens from a secrets manager; refresh when expired.
- **Raw first**: land the raw response (with timestamp and request params) before transforming.

The browser Lab cannot call most APIs freely, so you will simulate an API server and write the extractor against it.

## analogy
Incremental extraction is "bring me only the mail that arrived since I last checked", with a bookmark for where you stopped.

## realWorld
Pulling orders from a SaaS API every hour: page through results since the last `updated_at`, retry on 429, write raw JSON to the lake, then advance the watermark.

## takeaways
- Prefer incremental loads with a stored watermark; fall back to full loads for small data.
- Use cursor pagination and handle rate limits with backoff.
- Advance the watermark only after a successful load.
- Land raw data first.

## example: A fake paginated API
```python
DATA = [{"id": i, "updated_at": 100 + i} for i in range(1, 8)]

def api(cursor=None, page_size=3, since=0):
    rows = [r for r in DATA if r["updated_at"] > since and (cursor is None or r["id"] > cursor)]
    page = rows[:page_size]
    next_cursor = page[-1]["id"] if len(rows) > page_size else None
    return {"data": page, "next": next_cursor}

def fetch_all(since=0):
    out, cursor = [], None
    while True:
        r = api(cursor, since=since)
        out += r["data"]
        if r["next"] is None:
            return out
        cursor = r["next"]

print([r["id"] for r in fetch_all()])
```
The cursor is the last id seen, so inserts during extraction cannot shift pages.

## example: Retry with exponential backoff and jitter
```python
import random
random.seed(0)
calls = {"n": 0}
def flaky():
    calls["n"] += 1
    if calls["n"] < 4:
        raise ConnectionError("429 too many requests")
    return "ok"

def with_backoff(fn, tries=6, base=1.0):
    waits = []
    for i in range(tries):
        try:
            return fn(), waits
        except ConnectionError:
            waits.append(round(random.uniform(0, base * 2 ** i), 2))
    raise RuntimeError("gave up")
print(with_backoff(flaky))
```
Waits grow exponentially, and jitter spreads out retries from many clients.

## example: Watermark incremental load
```python
source = [{"id": 1, "updated_at": 10}, {"id": 2, "updated_at": 20}, {"id": 3, "updated_at": 30}]
state = {"watermark": 15}
batch = [r for r in source if r["updated_at"] > state["watermark"]]
# ... load batch into the warehouse here, and only then:
state["watermark"] = max(r["updated_at"] for r in batch)
print([r["id"] for r in batch], state)
```
Saving the watermark before a successful load would lose rows after a crash.

## challenge: easy
Select the rows of `source` updated after `watermark` and set `new_wm` to the maximum `updated_at` among them (or the old watermark if none).

### starter
```python
source = [{"id": 1, "updated_at": 5}, {"id": 2, "updated_at": 12}, {"id": 3, "updated_at": 9}]
watermark = 8
```

### hint
Filter, then `max(..., default=watermark)`.

### solution
```python
source = [{"id": 1, "updated_at": 5}, {"id": 2, "updated_at": 12}, {"id": 3, "updated_at": 9}]
watermark = 8
batch = [r for r in source if r["updated_at"] > watermark]
new_wm = max((r["updated_at"] for r in batch), default=watermark)
```

### check
```python
print([r["id"] for r in batch], new_wm)
```

### explain
An empty batch leaves the watermark unchanged.

## challenge: medium
Write a generator `pages(items, size)` yielding successive lists of at most `size` items. Set `result = list(pages(list(range(7)), 3))`.

### hint
`for i in range(0, len(items), size): yield items[i:i+size]`

### solution
```python
def pages(items, size):
    for i in range(0, len(items), size):
        yield items[i:i + size]
result = list(pages(list(range(7)), 3))
```

### check
```python
print(result)
```

### explain
Generators let you process one page at a time without holding everything in memory.

## quiz
### When should the watermark be saved?
- [ ] Before extracting
- [x] After the batch was loaded successfully
- [ ] Never
- [ ] At random
> Otherwise a crash loses data between runs.

### Why prefer cursor pagination over offset?
- [ ] It is shorter
- [x] It stays stable when rows are inserted or deleted during paging
- [ ] It uses less bandwidth
- [ ] APIs require it
> Offsets shift when data changes.

## mistake: Hammering the API without backoff
You get blocked. Respect `Retry-After` and use jittered backoff.

## mistake: Trusting `updated_at` blindly
Clock skew or late updates miss rows. Re-read a small overlap window and dedupe by key.

## study
- Extract from a public API (with `requests` locally) into raw JSON files with timestamps.
- Convert one full-load job into an incremental one with a stored watermark.

## resources
- [HTTP 429 and Retry-After (MDN)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/429) — reference
- [Airbyte: incremental sync](https://docs.airbyte.com/platform/using-airbyte/core-concepts/sync-modes/incremental-append) — concepts
