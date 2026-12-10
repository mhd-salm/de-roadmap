id: py-apis
order: 18
title: APIs, HTTP & JSON Ingestion
level: advanced
icon: 🌐
prereqs: polars-duckdb
keywords: api rest http requests get post status code json pagination cursor rate limit retry backoff timeout authentication token json_normalize nested flatten incremental
summary: Pull data from REST APIs reliably: requests, status codes, auth, pagination, rate limits, retries and flattening nested JSON.

## explain
A huge share of ingestion work is calling **REST APIs** (CRMs, payment providers, ad platforms, internal services) and turning their JSON into tables.

### HTTP in one minute
A request has a **method** (`GET` read, `POST` create, `PUT`/`PATCH` update, `DELETE`), a **URL**, **headers** (auth, content type) and sometimes a JSON **body**. The response has a **status code** and usually a JSON body.

| Status | Meaning | What your code should do |
|---|---|---|
| 200–299 | Success | Parse the body |
| 400 | Bad request | Fix your request; do not retry |
| 401 / 403 | Not authenticated / not allowed | Check credentials; do not retry |
| 404 | Not found | Usually skip or fail |
| 429 | Too many requests (rate limited) | Wait (respect `Retry-After`), then retry |
| 500–599 | Server error | Retry with backoff |

### requests: the standard HTTP library
```python
import requests

session = requests.Session()                        # reuses connections
session.headers["Authorization"] = f"Bearer {token}"  # token from an env var / secrets manager

resp = session.get("https://api.example.com/v1/orders",
                   params={"updated_since": "2024-07-01", "limit": 100},
                   timeout=30)                       # ALWAYS set a timeout
resp.raise_for_status()                              # raise for 4xx/5xx
data = resp.json()
```
Never hard-code tokens in code; read them from environment variables or a secrets manager.

### Pagination
APIs return data in pages. Common styles:
- **Offset/page**: `?page=2&per_page=100`. Simple, but rows can shift if data changes while you read.
- **Cursor**: the response contains a `next_cursor` (or a `next` URL) to pass on the next request. Stable and preferred.
Loop until there is no next page, and **yield** each page or record (a generator) so memory stays flat.

### Rate limits and retries
Retry only temporary failures (429, 5xx, timeouts, connection errors), with **exponential backoff** (1s, 2s, 4s…, plus random jitter) and a maximum number of attempts. Libraries: `urllib3.Retry` mounted on a requests `Session`, or `tenacity`.

### Incremental extraction
Store a **high-water mark** (for example the max `updated_at` you loaded) and ask only for newer records next time. Re-read a small overlap window to catch late updates, and deduplicate by ID downstream.

### Nested JSON → tables
`pd.json_normalize(records, record_path="items", meta=["order_id", ["customer", "id"]])` flattens nested objects into columns and lists into rows. Keep the **raw JSON** too (bronze layer), so you can re-parse it when you discover a new field.

### In this Lab
The browser sandbox does not allow outgoing requests to arbitrary APIs, so the examples below simulate an API with a Python function that behaves like a real one (pages, cursors, errors). The `requests` code above is exactly what you would run on your computer or in Airflow.

## analogy
Calling an API is ordering from a busy restaurant by phone. You give your account (token), order one page of the menu at a time (pagination), wait politely when they say "call back in a minute" (429 + backoff), and do not hang up and redial instantly when the line is busy.

## realWorld
Pipelines such as "load Stripe charges into the warehouse every hour" are API extractors: authenticate, request everything updated since the last run, follow cursors, retry politely, write raw JSON to object storage, then flatten into staging tables. Tools like Airbyte, Fivetran and dlt package exactly this logic.

## takeaways
- Always set a `timeout`, call `raise_for_status()`, and reuse a `Session`.
- Retry only 429/5xx/timeouts, with exponential backoff and a cap.
- Follow pagination until there is no next page; use generators.
- Extract incrementally with a high-water mark plus a small overlap.
- Keep the raw JSON; flatten with `pd.json_normalize`.

## example: Parsing a JSON response
```python
import json
body = '''{"data": [
  {"id": 101, "status": "paid", "amount": {"value": 2499, "currency": "USD"}, "customer": {"id": 7, "email": "grace@example.com"}},
  {"id": 102, "status": "refunded", "amount": {"value": 1250, "currency": "EUR"}, "customer": {"id": 2, "email": null}}
], "has_more": false}'''
payload = json.loads(body)
for charge in payload["data"]:
    amount = charge["amount"]["value"] / 100
    email = charge["customer"].get("email") or "(none)"
    print(charge["id"], charge["status"], f"{amount:.2f} {charge['amount']['currency']}", email)
print("more pages?", payload["has_more"])
```
Many payment APIs send money in the **smallest currency unit** (cents) as integers to avoid float rounding. Divide by 100 only at the end, and only for display.

## example: Flattening nested JSON with json_normalize
```python
import pandas as pd
orders = [
    {"order_id": 8, "customer": {"id": 7, "city": "Seoul"},
     "items": [{"sku": "MOUSE", "qty": 1, "price": 24.99}, {"sku": "HUB", "qty": 2, "price": 39.0}]},
    {"order_id": 9, "customer": {"id": 2, "city": "London"},
     "items": [{"sku": "NOTEBOOK", "qty": 10, "price": 12.5}]},
]
headers = pd.json_normalize(orders, sep="_").drop(columns=["items"])
print(headers)
lines = pd.json_normalize(orders, record_path="items", meta=["order_id", ["customer", "id"]], sep="_")
lines
```
Nested objects become `customer_id` / `customer_city` columns. `record_path="items"` makes one row per item and copies the `meta` fields onto each row.

## example: A simulated paginated API with cursors
```python
ALL = [{"id": i, "updated_at": f"2024-07-{i:02d}"} for i in range(1, 12)]

def fake_api(cursor=None, limit=4):
    """Behaves like GET /records?cursor=...&limit=..."""
    start = int(cursor or 0)
    page = ALL[start:start + limit]
    nxt = start + limit if start + limit < len(ALL) else None
    return {"data": page, "next_cursor": None if nxt is None else str(nxt)}

def fetch_all(limit=4):
    cursor = None
    while True:
        resp = fake_api(cursor, limit)
        yield from resp["data"]
        cursor = resp["next_cursor"]
        if cursor is None:
            break

records = list(fetch_all())
print(len(records), records[0], records[-1])
```
`yield from` passes each record of the page to the caller, so a real extractor can stream millions of records without holding them all.

## example: Retries with exponential backoff
```python
import random

class TransientError(Exception):
    pass

calls = {"n": 0}
def flaky_request():
    calls["n"] += 1
    if calls["n"] <= 2:
        raise TransientError("HTTP 503 Service Unavailable")
    return {"status": 200, "data": ["ok"]}

def with_retries(fn, max_attempts=5, base_delay=1.0):
    for attempt in range(1, max_attempts + 1):
        try:
            return fn()
        except TransientError as e:
            if attempt == max_attempts:
                raise
            delay = base_delay * 2 ** (attempt - 1)
            jitter = random.uniform(0, 0.1 * delay)
            print(f"attempt {attempt} failed ({e}); would wait {delay:.0f}s (+ jitter)")
            # time.sleep(delay + jitter)  <- in real code
    raise RuntimeError("unreachable")

print(with_retries(flaky_request))
```
Delays double each time: 1s, 2s, 4s… Random jitter stops many workers from retrying at the same moment. Here we only print the delay instead of sleeping.

## example: Incremental extraction with a high-water mark
```python
SOURCE = [
    {"id": 1, "status": "created", "updated_at": "2024-07-01T10:00:00Z"},
    {"id": 2, "status": "created", "updated_at": "2024-07-02T09:00:00Z"},
    {"id": 1, "status": "paid",    "updated_at": "2024-07-03T12:00:00Z"},
    {"id": 3, "status": "created", "updated_at": "2024-07-03T12:00:00Z"},
]
state = {"high_water_mark": "2024-07-02T00:00:00Z"}

def extract_since(ts):
    return [r for r in SOURCE if r["updated_at"] > ts]

batch = extract_since(state["high_water_mark"])
print([(r["id"], r["status"]) for r in batch])
state["high_water_mark"] = max(r["updated_at"] for r in batch)
print(state)
print(extract_since(state["high_water_mark"]))
```
Only rows changed since the last run are pulled, and the new mark is the max timestamp seen. ISO-8601 UTC strings compare correctly as text. Watch out for rows that share the exact max timestamp but arrive later; real pipelines re-read a small overlap (`>=` or minus a few minutes) and deduplicate by `id`.

## challenge: easy
`payload` is a parsed API response. Create `paid_ids`: a list of the `id`s of charges whose `status` is `"paid"`.

### starter
```python
payload = {"data": [{"id": 1, "status": "paid"}, {"id": 2, "status": "failed"}, {"id": 3, "status": "paid"}], "has_more": False}
```

### hint
`[c["id"] for c in payload["data"] if c["status"] == "paid"]`

### solution
```python
payload = {"data": [{"id": 1, "status": "paid"}, {"id": 2, "status": "failed"}, {"id": 3, "status": "paid"}], "has_more": False}
paid_ids = [c["id"] for c in payload["data"] if c["status"] == "paid"]
```

### check
```python
print(paid_ids)
```

### explain
API responses are just nested dicts and lists once parsed.

## challenge: medium
Using `pd.json_normalize`, turn `orders` into `lines`: one row per item, with columns `sku`, `qty`, `order_id` and `customer_id` (use `sep="_"`), in that column order.

### starter
```python
import pandas as pd
orders = [
    {"order_id": 1, "customer": {"id": 1}, "items": [{"sku": "MOUSE", "qty": 2}, {"sku": "NOTEBOOK", "qty": 3}]},
    {"order_id": 2, "customer": {"id": 2}, "items": [{"sku": "KEYBOARD", "qty": 1}]},
]
```

### hint
`pd.json_normalize(orders, record_path="items", meta=["order_id", ["customer", "id"]], sep="_")`, then select the columns in order.

### solution
```python
import pandas as pd
orders = [
    {"order_id": 1, "customer": {"id": 1}, "items": [{"sku": "MOUSE", "qty": 2}, {"sku": "NOTEBOOK", "qty": 3}]},
    {"order_id": 2, "customer": {"id": 2}, "items": [{"sku": "KEYBOARD", "qty": 1}]},
]
lines = pd.json_normalize(orders, record_path="items", meta=["order_id", ["customer", "id"]], sep="_")[["sku", "qty", "order_id", "customer_id"]]
```

### check
```python
print(lines.to_string(index=False))
```

### explain
A nested meta path like `["customer", "id"]` becomes the column `customer_id` with `sep="_"`.

## challenge: hard
Write a generator `paginate(fetch)` that calls `fetch(page)` starting with `page=1` and yields every item in `response["items"]`, moving to the next page while `response["next_page"]` is not `None`. Then use it with the provided `fake_fetch` to create `all_ids`.

### starter
```python
PAGES = {1: {"items": [1, 2, 3], "next_page": 2}, 2: {"items": [4, 5], "next_page": 3}, 3: {"items": [6], "next_page": None}}

def fake_fetch(page):
    return PAGES[page]

def paginate(fetch):
    ...
```

### hint
`page = 1`, then `while page is not None: resp = fetch(page); yield from resp["items"]; page = resp["next_page"]`.

### solution
```python
PAGES = {1: {"items": [1, 2, 3], "next_page": 2}, 2: {"items": [4, 5], "next_page": 3}, 3: {"items": [6], "next_page": None}}

def fake_fetch(page):
    return PAGES[page]

def paginate(fetch):
    page = 1
    while page is not None:
        resp = fetch(page)
        yield from resp["items"]
        page = resp["next_page"]

all_ids = list(paginate(fake_fetch))
```

### check
```python
print(all_ids)
import types
print(isinstance(paginate(fake_fetch), types.GeneratorType))
```

### explain
Passing `fetch` as a parameter makes `paginate` testable without a network: in production you pass a function that calls the real API.

## quiz
### Which status code should you retry with backoff?
- [ ] 400
- [ ] 401
- [x] 429
- [ ] 404
> 429 means rate limited: wait and retry. 4xx client errors like 400/401/404 will not succeed on retry.

### Why always pass `timeout=` to requests?
- [ ] It makes requests faster
- [x] Without it a request can hang forever and block the pipeline
- [ ] It is required by HTTP
- [ ] It enables retries
> requests has no default timeout.

### What is a high-water mark in incremental extraction?
- [ ] The maximum number of rows per page
- [x] The latest timestamp or ID already loaded, used to request only newer data
- [ ] The API rate limit
- [ ] The size of the raw JSON
> Store it after each successful run and start the next run from it.

### Why keep the raw JSON responses?
- [ ] They are smaller than tables
- [x] So you can re-parse history when you need a new field or find a parsing bug
- [ ] APIs require it
- [ ] To avoid using pandas
> The raw (bronze) layer makes reprocessing possible without calling the API again.

## mistake: No timeout and no retries
A single slow server can hang a job forever, and one 503 can fail a nightly run. Use timeouts plus retries for transient errors.

## mistake: Hard-coded API tokens
Tokens in code end up in Git history. Read them from environment variables or a secrets manager, and rotate any token that was committed.

## mistake: Loading everything into memory
Collecting all pages into one list before writing fails for big APIs. Stream pages to storage as you go (a generator), and checkpoint the cursor.

## study
- On your computer, call a free public API (for example a weather or public-transport API) with requests and save the raw JSON.
- Implement cursor pagination, retries with backoff, and a high-water mark against that API.
- Flatten the saved JSON with `json_normalize` and load it into DuckDB.

## resources
- [requests: Quickstart](https://requests.readthedocs.io/en/latest/user/quickstart/) — official
- [pandas.json_normalize](https://pandas.pydata.org/docs/reference/api/pandas.json_normalize.html) — reference
- [MDN: HTTP response status codes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Status) — reference
- [tenacity](https://tenacity.readthedocs.io/) — retry library
