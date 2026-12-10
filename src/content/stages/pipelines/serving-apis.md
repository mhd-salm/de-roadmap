id: serving-apis
title: Serving data through APIs
level: intermediate
summary: Design a small data API with validated inputs, pagination, API-key auth and caching, built as plain functions you can test.
keywords: api fastapi flask rest pagination authentication api key pydantic validation cache rate limit serving layer endpoint

## explain
Applications and partners often need data over HTTP, not SQL. A small **data API** reads from a **serving table** (a clean, aggregated gold table, never raw data) and exposes it safely.

### Design checklist
- **Endpoints** shaped around use cases: `GET /v1/daily-sales?from=&to=&page=`.
- **Schemas**: validate every query parameter (types, ranges, allowed values) and return a documented response shape. FastAPI plus Pydantic does this declaratively.
- **Pagination**: never return unbounded results. Use `limit` and `offset`, or better a cursor.
- **Authentication**: identify the caller with an API key or OAuth token; compare secrets in constant time; never put keys in URLs or logs; store only **hashes** of keys.
- **Authorisation**: what is this caller allowed to see?
- **Rate limiting and caching**: protect the database and cut cost; cache hot, slow-changing responses with a TTL.
- **Versioning** (`/v1/`): breaking changes get a new version.
- **Errors**: consistent status codes (400 bad input, 401 unauthenticated, 403 forbidden, 404 missing, 429 slow down).

The examples build the logic as plain Python functions (the handlers), which is how you test an API without starting a server. In a real project they sit behind FastAPI routes.

## analogy
An API is a service counter: it checks your ID (auth), accepts only properly filled forms (validation), hands over a limited stack of papers at a time (pagination) and sometimes photocopies popular answers (cache).

## realWorld
A pricing service exposes product margins to the website. The API serves a small gold table with caching, so website traffic never touches the warehouse.

## takeaways
- Serve from a gold or serving table, not from raw data.
- Validate inputs, paginate outputs, authenticate callers.
- Store hashes of API keys and compare in constant time.
- Cache and rate-limit to protect the backend.

## example: Validation and pagination
```python
from dataclasses import dataclass
DATA = [{"day": f"2024-06-{d:02d}", "sales": d * 10} for d in range(1, 11)]
class BadRequest(ValueError): pass
@dataclass
class Query:
    limit: int = 3
    offset: int = 0
    def __post_init__(self):
        if not 1 <= self.limit <= 100: raise BadRequest("limit must be 1..100")
        if self.offset < 0: raise BadRequest("offset must be >= 0")
def list_sales(limit=3, offset=0):
    q = Query(int(limit), int(offset))
    page = DATA[q.offset:q.offset + q.limit]
    return {"items": page, "next_offset": q.offset + q.limit if q.offset + q.limit < len(DATA) else None}
print(list_sales()["next_offset"], [x["day"] for x in list_sales(3, 9)["items"]])
try:
    list_sales(limit=1000)
except BadRequest as e:
    print("400", e)
```
The last page has one item and no `next_offset`, and a bad `limit` is rejected with a clear message.

## example: API keys stored as hashes
```python
import hashlib, hmac, secrets
def hash_key(key):
    return hashlib.sha256(key.encode()).hexdigest()
issued = secrets.token_urlsafe(16)                 # shown to the caller once
store = {hash_key(issued): {"client": "partner-a", "scopes": ["read:sales"]}}
def authenticate(presented):
    h = hash_key(presented)
    for stored, info in store.items():
        if hmac.compare_digest(stored, h):
            return info
    return None
print(authenticate(issued)["client"], authenticate("wrong-key"))
```
If the key store leaks, attackers get hashes, not usable keys. `compare_digest` avoids timing leaks.

## example: A TTL cache and rate limit
```python
class TTLCache:
    def __init__(self, ttl): self.ttl, self.data = ttl, {}
    def get(self, key, now, compute):
        hit = self.data.get(key)
        if hit and now - hit[0] < self.ttl:
            return hit[1], "HIT"
        value = compute()
        self.data[key] = (now, value)
        return value, "MISS"
cache, calls = TTLCache(ttl=60), []
def expensive(): calls.append(1); return 42
print([cache.get("sales", t, expensive)[1] for t in (0, 10, 59, 61)], len(calls))
def allow(timestamps, now, limit=3, window=10):
    recent = [t for t in timestamps if now - t < window]
    return len(recent) < limit
print([allow([1, 2, 3], now) for now in (4, 12)])
```
Only two real computations happen across four requests. The rate limiter denies at second 4 (three requests in the last 10 seconds) and allows at second 12 once the first two requests have aged out of the window.

## challenge: easy
Write `paginate(items, limit, offset)` returning a dict with `items` (the slice) and `has_more` (whether more items follow). Set `r = [paginate(list(range(10)), 4, o) for o in (0, 8)]`.

### hint
`offset + limit < len(items)` tells you whether more remain.

### solution
```python
def paginate(items, limit, offset):
    return {"items": items[offset:offset + limit], "has_more": offset + limit < len(items)}
r = [paginate(list(range(10)), 4, o) for o in (0, 8)]
```

### check
```python
print(r)
```

### explain
Returning `has_more` (or a next cursor) lets clients page without guessing.

## challenge: medium
Write `handle(request)` returning a `(status, body)` tuple: `401` if `request["key"]` is not in `KEYS`, `400` if `limit` is missing or not between 1 and 5, otherwise `200` with the first `limit` items of `DATA`. Set `r` for the three sample requests.

### starter
```python
KEYS = {"good"}
DATA = ["a", "b", "c", "d", "e", "f"]
reqs = [{"key": "bad", "limit": 2}, {"key": "good", "limit": 9}, {"key": "good", "limit": 2}]
```

### hint
Check authentication first, then validation, then build the response.

### solution
```python
KEYS = {"good"}
DATA = ["a", "b", "c", "d", "e", "f"]
reqs = [{"key": "bad", "limit": 2}, {"key": "good", "limit": 9}, {"key": "good", "limit": 2}]
def handle(request):
    if request.get("key") not in KEYS:
        return 401, "unauthorized"
    limit = request.get("limit")
    if not isinstance(limit, int) or not 1 <= limit <= 5:
        return 400, "bad limit"
    return 200, DATA[:limit]
r = [handle(q) for q in reqs]
```

### check
```python
print(r)
```

### explain
The order matters: never reveal validation details to callers who are not authenticated.

## quiz
### Why store only hashes of API keys?
- [ ] Hashes are shorter
- [x] A leaked key store does not reveal usable keys
- [ ] Hashing speeds up requests
- [ ] HTTP requires it
> Same idea as storing password hashes.

### What should an API read from?
- [ ] Raw landing files
- [x] A clean serving or gold table
- [ ] A developer laptop
- [ ] A random replica
> Serving tables are stable, tested and indexed for the access pattern.

## mistake: Returning unbounded results
One call can pull the whole table and take the service down. Paginate with a maximum limit.

## mistake: Keys in query strings
URLs end up in logs and browser history. Send keys in headers.

## study
- Build the handlers as functions, then wrap them in FastAPI routes with Pydantic models.
- Add per-key rate limiting and a cache, and measure database queries with and without it.

## resources
- [FastAPI documentation](https://fastapi.tiangolo.com/) — official
- [OWASP API Security Top 10](https://owasp.org/API-Security/) — common mistakes
