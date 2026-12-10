id: py-stdlib
order: 12
title: Standard Library Power Tools: collections, itertools, datetime, re
level: intermediate
icon: 🧰
prereqs: py-oop
keywords: collections Counter defaultdict namedtuple deque itertools groupby chain islice batched functools reduce lru_cache datetime timedelta timezone zoneinfo strftime strptime isoformat re regex regular expression
summary: Count, group, chain and batch data with collections and itertools; handle dates and time zones; extract text with regex.

## explain
### collections
| Tool | Use it for |
|---|---|
| `Counter(iterable)` | Counting: `.most_common(3)`, adding/subtracting counters |
| `defaultdict(list)` | Grouping without `setdefault`: missing keys get a default automatically |
| `namedtuple("Row", "id name")` | Lightweight immutable records with named fields |
| `deque(maxlen=n)` | Fast appends/pops at both ends; a rolling window |

### itertools
- `chain(a, b)` joins iterables lazily; `chain.from_iterable(list_of_lists)` flattens.
- `islice(it, n)` takes the first `n` items of any iterator (like `head`).
- `groupby(sorted_items, key)` groups **consecutive** items with the same key, so **sort by the same key first**.
- `batched(it, n)` (Python 3.12+) yields tuples of `n` items, perfect for bulk inserts.
- `product`, `combinations`, `permutations`, `accumulate` (running totals).

### functools
`lru_cache` / `cache` memoise expensive pure functions (e.g. a lookup you call many times with the same argument); `reduce` folds a sequence into one value; `partial` pre-fills arguments.

### datetime
```python
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

d = date.fromisoformat("2024-07-04")
ts = datetime(2024, 7, 4, 15, 30, tzinfo=timezone.utc)
ts.astimezone(ZoneInfo("Asia/Tokyo"))
d + timedelta(days=30)
datetime.strptime("04/07/2024", "%d/%m/%Y")   # parse with a format
ts.strftime("%Y-%m-%d %H:%M")                  # format as text
```
- A **naive** datetime has no time zone; an **aware** one has `tzinfo`. Comparing the two raises `TypeError`.
- Store and process timestamps in **UTC**; convert to local time only for display.
- Use ISO 8601 (`2024-07-04T15:30:00+00:00`) for text: it is unambiguous and sorts correctly.
- `ZoneInfo` names (`"Europe/London"`) handle daylight saving time correctly; fixed offsets do not.

### re: regular expressions
```python
import re
re.search(r"\d+", "Order 123 shipped")          # first match (or None)
re.findall(r"[\w.]+@[\w.]+", text)              # all matches as a list
re.sub(r"\s+", " ", text)                       # replace
m = re.match(r"(\d{4})-(\d{2})-(\d{2})", "2024-07-04")
m.group(1), m.groups()
```
Common pieces: `\d` digit, `\w` word character, `\s` whitespace, `.` any character, `+` one or more, `*` zero or more, `?` optional, `{n}` exactly n, `[...]` a set of characters, `^`/`$` start/end, `(...)` capture group, `(?P<name>...)` named group. Always use raw strings `r"..."` for patterns.

## analogy
The standard library is the toolbox that comes free with the house. Before installing a package or writing 30 lines yourself, check whether `collections`, `itertools` or `datetime` already has the tool.

## realWorld
Counting events per type (`Counter`), grouping records by key (`defaultdict`), inserting rows in batches (`batched`), converting API timestamps to UTC (`datetime`/`zoneinfo`), and extracting order numbers or emails from messy text (`re`) appear in almost every ingestion script.

## takeaways
- `Counter` for counting, `defaultdict(list)` for grouping.
- `itertools.groupby` needs input **sorted by the same key**.
- `batched(it, n)` and `islice` process iterators in chunks without loading everything.
- Use timezone-aware datetimes in UTC internally; ISO 8601 for text.
- Write regex patterns as raw strings and test them on edge cases.

## example: Counter and defaultdict
```python
from collections import Counter, defaultdict
statuses = ["delivered", "delivered", "delivered", "delivered", "cancelled", "delivered", "shipped",
            "delivered", "delivered", "shipped", "delivered", "pending", "delivered", "shipped",
            "pending", "delivered", "cancelled", "delivered", "pending", "shipped"]
c = Counter(statuses)
print(c)
print(c.most_common(2))
print(c["refunded"])

orders = [(1, "Alice"), (2, "Bob"), (3, "Alice"), (4, "Carla"), (9, "Bob")]
by_customer = defaultdict(list)
for order_id, name in orders:
    by_customer[name].append(order_id)
print(dict(by_customer))
```
A `Counter` returns 0 for missing keys instead of raising `KeyError`. `defaultdict(list)` creates an empty list the first time a key is used.

## example: groupby needs sorted input
```python
from itertools import groupby
rows = [("Sales", "Priya"), ("Engineering", "Tom"), ("Sales", "Sofia"), ("Engineering", "Aisha")]

print([(k, len(list(g))) for k, g in groupby(rows, key=lambda r: r[0])])

rows_sorted = sorted(rows, key=lambda r: r[0])
for dept, group in groupby(rows_sorted, key=lambda r: r[0]):
    print(dept, [name for _, name in group])
```
Unsorted input produces four tiny groups instead of two, because `groupby` only groups **neighbouring** items.

## example: chain, islice, batched, accumulate
```python
from itertools import chain, islice, batched, accumulate
january = [101, 102]
february = [201, 202, 203]
print(list(chain(january, february)))
print(list(islice(range(1_000_000_000), 3)))
for batch in batched(range(1, 11), 4):
    print(batch)
print(list(accumulate([10, 5.5, 4.5])))
```
`islice` takes the first three items from a range of a billion numbers instantly because everything is lazy. `batched` needs Python 3.12 or newer.

## example: Dates, times and time zones
```python
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

d = date.fromisoformat("2024-07-04")
print(d.year, d.strftime("%A %d %B %Y"), d + timedelta(days=30))
print((date(2024, 12, 25) - d).days)

utc_ts = datetime(2024, 3, 31, 0, 30, tzinfo=timezone.utc)
print(utc_ts.isoformat())
print(utc_ts.astimezone(ZoneInfo("Europe/London")).isoformat())
print(utc_ts.astimezone(ZoneInfo("Asia/Tokyo")).strftime("%Y-%m-%d %H:%M %Z"))

parsed = datetime.strptime("04/07/2024 15:30", "%d/%m/%Y %H:%M")
print(parsed, parsed.tzinfo)
```
London switched to summer time (BST, +01:00) at 01:00 UTC on 31 March 2024, so 00:30 UTC is still 00:30 GMT there. `strptime` returns a **naive** datetime (`tzinfo` is `None`).

## example: Naive vs aware datetimes
```python
from datetime import datetime, timezone
naive = datetime(2024, 1, 1, 12, 0)
aware = datetime(2024, 1, 1, 12, 0, tzinfo=timezone.utc)
try:
    print(naive < aware)
except TypeError as e:
    print("TypeError:", e)
print(naive.replace(tzinfo=timezone.utc) == aware)
```
Mixing naive and aware datetimes raises an error. `replace(tzinfo=...)` *labels* a naive time with a zone (it does not convert it).

## example: Regular expressions
```python
import re
text = "Order #1042 for alice@example.com shipped 2024-07-04; order #1043 for bob@shop.co.uk pending."
print(re.findall(r"#(\d+)", text))
print(re.findall(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", text))
m = re.search(r"(?P<year>\d{4})-(?P<month>\d{2})-(?P<day>\d{2})", text)
print(m.group("year"), m.groupdict())
print(re.sub(r"\s+", " ", "too    many \t spaces\n here"))
print(bool(re.fullmatch(r"[A-Z]{3}-\d{5}", "SKU-00042")))
```
With one capture group, `findall` returns just the group. `fullmatch` requires the whole string to match, which is ideal for validation.

## challenge: easy
Use `collections.Counter` to create `top_two`: the two most common products in `sold`, as a list of `(product, count)` pairs.

### starter
```python
from collections import Counter
sold = ["Mouse", "Pen", "Mug", "Mouse", "Pen", "Mouse", "Lamp", "Pen", "Mouse"]
```

### hint
`Counter(sold).most_common(2)`

### solution
```python
from collections import Counter
sold = ["Mouse", "Pen", "Mug", "Mouse", "Pen", "Mouse", "Lamp", "Pen", "Mouse"]
top_two = Counter(sold).most_common(2)
```

### check
```python
print(top_two)
```

### explain
`most_common(n)` returns pairs sorted by count, highest first.

## challenge: medium
Given UTC timestamp strings, create `local_dates`: a list of the **calendar dates in Tokyo** (as `"YYYY-MM-DD"` strings) for each timestamp.

### starter
```python
from datetime import datetime
from zoneinfo import ZoneInfo
stamps = ["2024-07-04T10:00:00+00:00", "2024-07-04T16:30:00+00:00", "2024-12-31T20:00:00+00:00"]
```

### hint
`datetime.fromisoformat(s).astimezone(ZoneInfo("Asia/Tokyo")).date().isoformat()`

### solution
```python
from datetime import datetime
from zoneinfo import ZoneInfo
stamps = ["2024-07-04T10:00:00+00:00", "2024-07-04T16:30:00+00:00", "2024-12-31T20:00:00+00:00"]
local_dates = [datetime.fromisoformat(s).astimezone(ZoneInfo("Asia/Tokyo")).date().isoformat() for s in stamps]
```

### check
```python
print(local_dates)
```

### explain
Tokyo is UTC+9 with no daylight saving time, so 16:30 UTC is already the next day there. "Which day did this happen?" depends on the time zone, a classic source of off-by-one-day bugs in daily reports.

## challenge: hard
Write `extract_orders(text)` that returns a list of `(order_number, amount)` tuples for every occurrence of the pattern `order <number>: $<amount>` (case-insensitive), with the number as an `int` and the amount as a `float`. Amounts may have commas as thousands separators.

### starter
```python
import re

def extract_orders(text):
    ...
```

### hint
Pattern: `r"order\s+(\d+):\s*\$([\d,]+(?:\.\d+)?)"` with `re.IGNORECASE`. Remove commas with `.replace(",", "")` before `float()`.

### solution
```python
import re

def extract_orders(text):
    pattern = r"order\s+(\d+):\s*\$([\d,]+(?:\.\d+)?)"
    return [(int(n), float(a.replace(",", ""))) for n, a in re.findall(pattern, text, flags=re.IGNORECASE)]
```

### check
```python
print(extract_orders("Order 12: $1,299.50 and ORDER 13: $8.99; order 14:$40"))
print(extract_orders("no orders here"))
```

### explain
With two capture groups, `findall` returns tuples of the two groups. `(?:...)` is a non-capturing group used for the optional decimal part.

## quiz
### Why might `itertools.groupby` return the same key several times?
- [ ] It is a bug in Python
- [x] The input was not sorted by the grouping key
- [ ] The key function returned None
- [ ] groupby only works on numbers
> It groups consecutive equal keys only.

### What does `Counter(["a", "b", "a"])["z"]` return?
- [ ] `None`
- [ ] It raises KeyError
- [x] `0`
- [ ] `""`
> Counters return 0 for missing keys.

### What should pipelines use internally for timestamps?
- [ ] Local time of the server
- [ ] Naive datetimes
- [x] Timezone-aware UTC datetimes
- [ ] Strings in DD/MM/YYYY format
> UTC avoids daylight-saving gaps and ambiguity; convert for display only.

### What does `re.fullmatch(r"\d{3}", "1234")` return?
- [ ] A match for "123"
- [x] `None`
- [ ] `True`
- [ ] A match for "1234"
> `fullmatch` requires the entire string to match the pattern.

## mistake: Comparing naive and aware datetimes
Mixing them raises `TypeError` (or worse, silently mislabels times if you strip zones). Decide on UTC-aware datetimes at the edges of your pipeline.

## mistake: Using fixed UTC offsets instead of time zones
`+01:00` is not "London": London is +00:00 in winter and +01:00 in summer. Use `ZoneInfo("Europe/London")`.

## mistake: Regex for everything
Regular expressions are great for small patterns but unreadable for complex formats. Use real parsers for JSON, CSV, HTML and dates.

## study
- Replace every manual counting/grouping loop you have written with `Counter`/`defaultdict`.
- Convert a list of timestamps from three time zones to UTC and sort them.
- Practise regex on a site like regex101.com (choose the Python flavour), then move the pattern into code with tests.

## resources
- [collections](https://docs.python.org/3/library/collections.html) — reference
- [itertools](https://docs.python.org/3/library/itertools.html) — reference with recipes
- [datetime](https://docs.python.org/3/library/datetime.html) and [zoneinfo](https://docs.python.org/3/library/zoneinfo.html) — reference
- [Regular Expression HOWTO](https://docs.python.org/3/howto/regex.html) — official guide
