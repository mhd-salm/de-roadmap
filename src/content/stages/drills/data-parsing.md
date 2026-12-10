id: data-parsing
title: Data-flavoured coding problems
level: intermediate
summary: Parse logs, keep running aggregates, merge sorted streams lazily and implement a sliding-window rate limit.
keywords: log parsing regex generator k-way merge heapq streaming rate limit running average top k data engineering coding interview

## explain
Data engineering coding rounds mix algorithms with realistic tasks. The recurring skills:

- **Parse** semi-structured lines with `str.split`, `partition` or a compiled regex. Handle bad lines instead of crashing.
- **Stream** large inputs with generators: process one line at a time with O(1) memory.
- **k-way merge** of already-sorted streams with `heapq.merge`, which is lazy and keeps one item per stream in memory. This is the merge step of external sorting.
- **Running aggregates**: maintain counts, sums and a heap as data flows; do not store everything.
- **Rate limiting / windows**: keep a deque of recent timestamps; drop those older than the window; allow if fewer than the limit remain.

Write tiny functions, test edge cases (empty input, ties, malformed lines), and state complexity.

## analogy
Parsing is reading a mail pile one letter at a time; merging sorted streams is a card dealer picking the smallest top card from several already-sorted stacks.

## realWorld
Merging daily sorted log files into one ordered stream, counting errors per service from 50 GB of logs, and throttling API calls to a partner's limit are all everyday pipeline tasks.

## takeaways
- Parse defensively; count and report bad lines.
- Generators keep memory constant.
- `heapq.merge` merges sorted streams lazily.
- A deque of timestamps implements a sliding-window rate limiter.

## example: Parsing log lines safely
```python
import re
LINE = re.compile(r'^(?P<ip>\S+) \[(?P<ts>[^\]]+)\] "(?P<method>\w+) (?P<path>\S+)" (?P<status>\d{3})$')
lines = [
    '1.2.3.4 [2024-05-01T10:00:00] "GET /a" 200',
    'garbage',
    '5.6.7.8 [2024-05-01T10:00:05] "POST /b" 500',
]
ok, bad = [], 0
for ln in lines:
    m = LINE.match(ln)
    if m: ok.append(m.groupdict())
    else: bad += 1
print([(r["path"], r["status"]) for r in ok], bad)
```
Bad lines are counted, not allowed to crash the job.

## example: Lazy merge of sorted streams
```python
import heapq
a = iter([1, 4, 9])
b = iter([2, 3, 10])
c = iter([5, 6, 7])
merged = heapq.merge(a, b, c)
print(list(merged))
```
Memory stays tiny because only the head of each stream is held.

## example: Sliding-window rate limiter
```python
from collections import deque
class RateLimiter:
    def __init__(self, limit, window):
        self.limit, self.window, self.q = limit, window, deque()
    def allow(self, t):
        while self.q and self.q[0] <= t - self.window:
            self.q.popleft()
        if len(self.q) < self.limit:
            self.q.append(t)
            return True
        return False
rl = RateLimiter(limit=2, window=10)
print([rl.allow(t) for t in (0, 1, 2, 9, 10, 11)])
```
The third request at t=2 is denied; at t=10 the request from t=0 has expired.

## challenge: easy
Write a generator `evens(nums)` that yields even numbers lazily. Set `r = list(evens(range(10)))`.

### hint
`for n in nums: if n % 2 == 0: yield n`

### solution
```python
def evens(nums):
    for n in nums:
        if n % 2 == 0:
            yield n
r = list(evens(range(10)))
```

### check
```python
print(r)
```

### explain
Nothing is computed until something iterates over the generator.

## challenge: medium
Write `top_errors(lines, k)` that parses lines `"service level message"` (space separated), counts lines with level `ERROR` per service, ignores malformed lines (fewer than 3 parts), and returns the top k `(service, count)` sorted by count descending then service ascending. Set `r = top_errors(logs, 2)`.

### starter
```python
logs = ["api ERROR timeout", "db ERROR deadlock", "api ERROR 500", "web INFO ok", "bad", "db ERROR slow", "api WARN x", "web ERROR oops"]
```

### hint
`Counter` plus `sorted(..., key=lambda kv: (-kv[1], kv[0]))[:k]`.

### solution
```python
from collections import Counter
logs = ["api ERROR timeout", "db ERROR deadlock", "api ERROR 500", "web INFO ok", "bad", "db ERROR slow", "api WARN x", "web ERROR oops"]
def top_errors(lines, k):
    c = Counter()
    for ln in lines:
        parts = ln.split(None, 2)
        if len(parts) == 3 and parts[1] == "ERROR":
            c[parts[0]] += 1
    return sorted(c.items(), key=lambda kv: (-kv[1], kv[0]))[:k]
r = top_errors(logs, 2)
```

### check
```python
print(r)
```

### explain
The deterministic tie-break (count then name) keeps results stable across runs, which matters for tests.

## quiz
### Why does `heapq.merge` suit very large sorted files?
- [ ] It sorts in place
- [x] It is lazy and only keeps one item per input stream in memory
- [ ] It removes duplicates
- [ ] It runs in parallel
> It streams the merged result.

### How do you make a log parser robust?
- [ ] Assume every line is valid
- [x] Handle and count malformed lines instead of crashing
- [ ] Ignore all errors silently
- [ ] Parse with one big try/except around the whole file
> Report quality problems; do not lose the good data.

## mistake: Loading the whole file into a list
Large files exhaust memory. Iterate line by line or in chunks.

## mistake: Unstable tie-breaking
Results change between runs and tests flake. Always sort with a full tie-break.

## study
- Parse a real access-log sample with a regex and count status codes.
- Implement a token-bucket limiter after the sliding-window one.

## resources
- [Python re HOWTO](https://docs.python.org/3/howto/regex.html) — official
- [Python generators](https://docs.python.org/3/howto/functional.html#generators) — official
