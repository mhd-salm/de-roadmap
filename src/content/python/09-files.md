id: py-files
order: 9
title: Files, CSV, JSON & pathlib
level: intermediate
icon: 📁
prereqs: py-errors
keywords: open with read write csv DictReader DictWriter json loads dumps jsonl pathlib Path glob encoding newline context manager
summary: Read and write text, CSV and JSON files safely with context managers, the csv and json modules, and pathlib.

## explain
### Opening files with `with`
```python
with open("/data/orders.csv", encoding="utf-8") as f:
    header = f.readline()
    for line in f:            # files are iterators: one line at a time, low memory
        ...
# the file is closed here automatically, even if an error happened
```
`with` is a **context manager**: it guarantees cleanup. Always pass `encoding="utf-8"` explicitly; the default depends on the operating system (on Windows it has historically not been UTF-8).

Modes: `"r"` read (default), `"w"` write (**overwrites**), `"a"` append, `"x"` create only if missing. Add `"b"` for binary (`"rb"`).

### The csv module
Real CSV has quoting rules (`"Gel Pens, 10 pack"` is one field), so never split lines by hand.
```python
import csv
with open(path, newline="", encoding="utf-8") as f:
    for row in csv.DictReader(f):     # each row is a dict keyed by the header
        print(row["status"])
```
Every value from `csv` is a **string**; you convert types yourself. Open CSV files with `newline=""` so the module handles line endings correctly. Writing: `csv.DictWriter(f, fieldnames=[...])`, then `writeheader()` and `writerows(rows)`.

### The json module
| Function | Converts |
|---|---|
| `json.loads(text)` | JSON text → Python objects |
| `json.dumps(obj, indent=2)` | Python objects → JSON text |
| `json.load(f)` / `json.dump(obj, f)` | Same, with files |

JSON objects become dicts, arrays become lists, `null` becomes `None`, `true`/`false` become `True`/`False`. Dates have no JSON type, so they travel as strings.

**JSON Lines** (`.jsonl`) stores one JSON object per line: you can append to it and stream it line by line, so it is the standard for logs and API dumps.

### pathlib: paths as objects
```python
from pathlib import Path
data = Path("/data")
for p in sorted(data.glob("*.csv")):
    print(p.name, p.stem, p.suffix, p.stat().st_size)
out = Path("output") / "2024" / "summary.json"   # / joins paths on every OS
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text("...", encoding="utf-8")
```

## analogy
`with open(...)` is borrowing a library book with an automatic return: however you leave the room (finished, or running out because of an error), the book goes back on the shelf.

## realWorld
Ingestion jobs read CSV exports, JSON API dumps and JSON Lines logs, and write intermediate files. Bugs come from encodings, quoting, everything being text, and forgetting to close files. pandas does most CSV work for you later, but you must understand what is happening underneath, and the csv/json modules are perfect for small, dependency-free scripts.

## takeaways
- Always use `with open(..., encoding="utf-8")`; open CSV files with `newline=""`.
- Use `csv.DictReader`/`DictWriter`, never `line.split(",")`.
- Everything read from CSV is a string; convert types explicitly.
- `json.loads`/`dumps` for text, `json.load`/`dump` for files; JSON Lines = one object per line.
- Use `pathlib.Path` for paths: `/` to join, `.glob()`, `.mkdir(parents=True, exist_ok=True)`.

## example: Reading a file line by line
```python
with open("/data/orders.csv", encoding="utf-8") as f:
    header = f.readline().strip()
    first_two = [next(f).strip() for _ in range(2)]
print(header)
print(first_two)
print(f.closed)
```
The file is closed as soon as the `with` block ends. Files are iterators, so `next(f)` reads the next line.

## example: csv.DictReader
```python
import csv
from collections import Counter

with open("/data/orders.csv", newline="", encoding="utf-8") as f:
    rows = list(csv.DictReader(f))
print(len(rows), rows[0])
print(Counter(r["status"] for r in rows))
print(type(rows[0]["order_id"]))
```
Each row is a dict keyed by the header line. Note that `order_id` is a `str`: CSV has no types.

## example: Writing a CSV with DictWriter
```python
import csv
from pathlib import Path

with open("/data/products.csv", newline="", encoding="utf-8") as f:
    products = list(csv.DictReader(f))
out_of_stock = [{"product_id": p["product_id"], "name": p["name"]} for p in products if int(p["stock"]) == 0]

out = Path("/tmp/out_of_stock.csv")
with open(out, "w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=["product_id", "name"])
    writer.writeheader()
    writer.writerows(out_of_stock)
print(out.read_text(encoding="utf-8"))
```
`DictWriter` handles quoting (for example names containing commas) for you.

## example: JSON in and out
```python
import json
text = '{"order_id": 8, "paid": true, "coupon": null, "items": [{"sku": "MOUSE", "qty": 1}]}'
order = json.loads(text)
print(order["paid"], order["coupon"], order["items"][0]["sku"])
order["items"].append({"sku": "HUB", "qty": 2})
print(json.dumps(order))
print(json.dumps({"total": 102.99, "currency": "USD"}, indent=2, sort_keys=True))
```
`true`/`null` become `True`/`None`. `indent=2` makes the output human-readable.

## example: JSON Lines
```python
import json
from pathlib import Path

events = [{"event": "view", "user": 1}, {"event": "click", "user": 1}, {"event": "view", "user": 2}]
path = Path("/tmp/events.jsonl")
with open(path, "w", encoding="utf-8") as f:
    for e in events:
        f.write(json.dumps(e) + "\n")

views = 0
with open(path, encoding="utf-8") as f:
    for line in f:
        if json.loads(line)["event"] == "view":
            views += 1
print(path.read_text(encoding="utf-8"))
print("views:", views)
```
Each line is a complete JSON document, so a reader can stream a file of any size one record at a time.

## example: pathlib
```python
from pathlib import Path
data = Path("/data")
for p in sorted(data.glob("*.csv")):
    lines = p.read_text(encoding="utf-8").count("\n")
    print(f"{p.name:<16} stem={p.stem:<12} rows={lines - 1}")

report = Path("/tmp/reports") / "2024" / "summary.txt"
report.parent.mkdir(parents=True, exist_ok=True)
report.write_text("ok\n", encoding="utf-8")
print(report, report.exists(), report.suffix)
```
`p.name` is the file name, `p.stem` the name without extension, and `p.suffix` the extension. `/` builds paths that work on Windows, macOS and Linux.

## challenge: easy
Read `/data/customers.csv` with `csv.DictReader` and create `countries`, a **sorted list of unique** country names.

### hint
`sorted({row["country"] for row in csv.DictReader(f)})`

### solution
```python
import csv
with open("/data/customers.csv", newline="", encoding="utf-8") as f:
    countries = sorted({row["country"] for row in csv.DictReader(f)})
```

### check
```python
print(countries)
```

### explain
A set comprehension removes duplicates; `sorted` turns it into an ordered list.

## challenge: medium
Using `/data/order_items.csv`, compute `revenue_by_order`: a dict mapping each `order_id` (as an **int**) to the sum of `quantity * unit_price` for that order, rounded to 2 decimals.

### hint
Loop over `DictReader` rows, convert `int(row["order_id"])`, `int(row["quantity"])`, `float(row["unit_price"])`, accumulate with `d.get(k, 0) + ...`, then round all values at the end.

### solution
```python
import csv
revenue_by_order = {}
with open("/data/order_items.csv", newline="", encoding="utf-8") as f:
    for row in csv.DictReader(f):
        oid = int(row["order_id"])
        revenue_by_order[oid] = revenue_by_order.get(oid, 0) + int(row["quantity"]) * float(row["unit_price"])
revenue_by_order = {k: round(v, 2) for k, v in revenue_by_order.items()}
```

### check
```python
print(len(revenue_by_order))
print(revenue_by_order[1], revenue_by_order[8], revenue_by_order[20])
```

### explain
Round once at the end, not on every addition, to avoid accumulating rounding differences.

## challenge: hard
Write `to_jsonl(rows, path)` that writes each dict in `rows` as one JSON line to `path` (UTF-8) and returns the number of lines written. Then write `read_jsonl(path)` that returns the list of dicts.

### starter
```python
import json

def to_jsonl(rows, path):
    ...

def read_jsonl(path):
    ...
```

### hint
Writing: `f.write(json.dumps(r) + "\n")`. Reading: `[json.loads(line) for line in f if line.strip()]`.

### solution
```python
import json

def to_jsonl(rows, path):
    with open(path, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")
    return len(rows)

def read_jsonl(path):
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]
```

### check
```python
n = to_jsonl([{"id": 1, "city": "Seoul"}, {"id": 2, "city": None}], "/tmp/check.jsonl")
print(n)
print(read_jsonl("/tmp/check.jsonl"))
print(open("/tmp/check.jsonl", encoding="utf-8").read().count("\n"))
```

### explain
Skipping blank lines makes the reader tolerant of a trailing empty line.

## quiz
### Why use `with open(...) as f:`?
- [ ] It reads files faster
- [x] It closes the file automatically, even if an error happens
- [ ] It is required for CSV files
- [ ] It converts text to UTF-8
> The context manager guarantees cleanup when the block ends.

### What type is every value read with `csv.DictReader`?
- [ ] Whatever type fits best
- [x] `str`
- [ ] `int` for numbers, `str` otherwise
- [ ] `bytes`
> CSV has no types; you must convert values yourself.

### What does `json.loads('null')` return?
- [ ] `"null"`
- [ ] `0`
- [x] `None`
- [ ] It raises an error
> JSON `null` maps to Python `None`.

### What does mode `"w"` do to an existing file?
- [ ] Appends to it
- [x] Overwrites it (truncates it to empty first)
- [ ] Raises an error
- [ ] Opens it read-only
> Use `"a"` to append and `"x"` to refuse to overwrite.

## mistake: Not specifying the encoding
`open(path)` uses a platform-dependent default. A file that works on Linux can break on Windows. Always pass `encoding="utf-8"`.

## mistake: Splitting CSV lines manually
Quoted fields with commas or line breaks break `split(",")`. Use the `csv` module or pandas.

## mistake: Loading a huge file into memory
`f.read()` or `list(reader)` on a 20 GB file will exhaust memory. Iterate line by line or in batches.

## study
- Read each sample CSV in `/data` with `DictReader` and print the first row and the row count.
- Write a small script that converts `orders.csv` into JSON Lines and back.
- Explore `Path` methods: `glob`, `rglob`, `exists`, `stat`, `with_suffix`.

## resources
- [Reading and Writing Files](https://docs.python.org/3/tutorial/inputoutput.html#reading-and-writing-files) — official tutorial
- [csv module](https://docs.python.org/3/library/csv.html) — reference
- [json module](https://docs.python.org/3/library/json.html) — reference
- [pathlib](https://docs.python.org/3/library/pathlib.html) — reference
