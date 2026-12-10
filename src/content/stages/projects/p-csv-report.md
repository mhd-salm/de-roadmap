id: p-csv-report
title: Project 1: CSV to clean report
level: beginner
summary: Profile a messy CSV, clean it, load it into a database and answer business questions with SQL.
keywords: project csv cleaning profiling sqlite duckdb report beginner portfolio pandas csv module

## explain
**Goal:** turn a messy file into trustworthy answers.

### Build it
1. **Pick a dataset** you care about (open data portal, Kaggle, your own exports). 10k to 1M rows is plenty.
2. **Profile** it: row count, columns, null counts, distinct counts, min/max. Write what looks wrong.
3. **Clean**: fix types (money as numbers, dates as dates), trim text, normalise categories, remove exact duplicates, and put unfixable rows in a `rejects` file with a reason.
4. **Load** into SQLite or DuckDB with proper types and a primary key.
5. **Answer five questions** with SQL (top categories, monthly trend, year-over-year, outliers, a join if you have two files). Save the queries in `queries.sql`.
6. **README**: dataset source, cleaning decisions, the five answers with the SQL.

### Deliverables
- `clean.py` that you can rerun end to end,
- `queries.sql` and a short results table,
- a rejects file and a count of rejected rows.

The runnable core below is the profile and clean step.

## analogy
Cleaning a CSV is like preparing ingredients: wash, trim and sort before cooking. Skipping it ruins every dish after.

## realWorld
Real exports arrive with "$1,234.50", "N/A" and dates in three formats. A repeatable cleaning script is the first thing most data engineers write on a new job.

## takeaways
- Profile before you clean.
- Make cleaning a script, not manual edits.
- Reject with a reason; never silently drop rows.
- Answer real questions to prove the data is useful.

## example: Profile a CSV
```python
import csv, io
from collections import Counter
raw = """id,name,amount,date
1,Ana,"$1,200.50",2024-01-05
2,Bo,N/A,2024-01-06
3,,35,2024/01/07
3,,35,2024/01/07
4,Cy,80,2024-01-09
"""
rows = list(csv.DictReader(io.StringIO(raw)))
print("rows", len(rows))
for col in rows[0]:
    vals = [r[col] for r in rows]
    print(col, "blank", sum(v.strip() == "" for v in vals), "distinct", len(set(vals)))
print("duplicate rows", sum(c - 1 for c in Counter(tuple(r.values()) for r in rows).values()))
```
The profile reveals a blank name, a non-numeric amount, mixed date formats and one duplicate row.

## example: Clean and load into SQLite
```python
import csv, io, sqlite3, re
from datetime import datetime
raw = """id,name,amount,date
1,Ana,"$1,200.50",2024-01-05
2,Bo,N/A,2024-01-06
3,Cy,35,2024/01/07
3,Cy,35,2024/01/07
4,Di,80,2024-01-09
"""
def clean_amount(s):
    s = re.sub(r"[$,\s]", "", s)
    return float(s)
def clean_date(s):
    for fmt in ("%Y-%m-%d", "%Y/%m/%d"):
        try: return datetime.strptime(s, fmt).date().isoformat()
        except ValueError: pass
    raise ValueError(s)
good, rejects, seen = [], [], set()
for r in csv.DictReader(io.StringIO(raw)):
    try:
        rec = (int(r["id"]), r["name"].strip(), clean_amount(r["amount"]), clean_date(r["date"]))
    except ValueError as e:
        rejects.append((r["id"], str(e))); continue
    if rec[0] in seen: continue
    seen.add(rec[0]); good.append(rec)
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE sales (id INTEGER PRIMARY KEY, name TEXT, amount REAL, day TEXT)")
con.executemany("INSERT INTO sales VALUES (?,?,?,?)", good)
print(con.execute("SELECT count(*), round(sum(amount), 2) FROM sales").fetchone(), rejects)
```
Row 2 goes to rejects with a reason, the duplicate id 3 is skipped, and the primary key protects the table.

## challenge: easy
Write `clean_amount(s)` that strips `$`, commas and spaces and returns a float, or `None` for `"N/A"`/empty. Set `r = [clean_amount(x) for x in ("$1,200.50", " 35 ", "N/A", "")]`.

### hint
Use `re.sub` or `str.replace`, and check for the missing markers first.

### solution
```python
import re
def clean_amount(s):
    s = re.sub(r"[$,\s]", "", s)
    if s == "" or s.upper() == "N/A":
        return None
    return float(s)
r = [clean_amount(x) for x in ("$1,200.50", " 35 ", "N/A", "")]
```

### check
```python
print(r)
```

### explain
Returning None (and counting it) is safer than guessing a value.

## challenge: medium
Given `rows` (name, category, amount), load them into an in-memory SQLite table and set `r` = list of `(category, total)` ordered by total descending, totals rounded to 2 decimals.

### starter
```python
import sqlite3
rows = [("a", "food", 10.5), ("b", "tech", 99.0), ("c", "food", 20.25), ("d", "home", 5.0), ("e", "tech", 1.0)]
```

### hint
`SELECT category, round(sum(amount), 2) ... GROUP BY category ORDER BY 2 DESC`.

### solution
```python
import sqlite3
rows = [("a", "food", 10.5), ("b", "tech", 99.0), ("c", "food", 20.25), ("d", "home", 5.0), ("e", "tech", 1.0)]
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE t (name TEXT, category TEXT, amount REAL)")
con.executemany("INSERT INTO t VALUES (?,?,?)", rows)
r = con.execute("SELECT category, round(sum(amount), 2) FROM t GROUP BY category ORDER BY 2 DESC").fetchall()
```

### check
```python
print(r)
```

### explain
This is the shape of every "top categories" question you will answer in the project.

## quiz
### What should happen to rows you cannot clean?
- [ ] They are silently dropped
- [x] They go to a rejects file with a reason and a count
- [ ] They are guessed
- [ ] They are kept as strings
> You need evidence of upstream problems.

### Why make cleaning a script?
- [ ] It is shorter
- [x] It is repeatable and reviewable
- [ ] Spreadsheets cannot open CSV
- [ ] SQL requires it
> Manual edits cannot be re-run.

## mistake: Cleaning by hand in a spreadsheet
Nobody can reproduce it. Script every step.

## mistake: Loading everything as text
You lose type checks and fast queries. Set real types and keys.

## study
- [ ] Choose a dataset and write down its source link.
- [ ] Profile it and list five problems.
- [ ] Write clean.py with a rejects file.
- [ ] Load it into a database with a primary key.
- [ ] Answer five questions with saved SQL.
- [ ] Publish with a README.

## resources
- [DuckDB: importing CSV](https://duckdb.org/docs/data/csv/overview) — official
- [Python csv module](https://docs.python.org/3/library/csv.html) — official
