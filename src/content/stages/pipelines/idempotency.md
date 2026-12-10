id: idempotency
title: Idempotency & backfills
level: intermediate
summary: Make reruns safe: overwrite-by-partition, upserts and deterministic keys, proven by running twice.
keywords: idempotent upsert merge overwrite partition backfill rerun retry duplicates delete insert

## explain
A job is **idempotent** if running it twice (or ten times) leaves the same final state as running it once. Retries, scheduler restarts and backfills all rerun jobs, so non-idempotent loads produce duplicates.

### Patterns
- **Overwrite a partition**: the job for `2024-06-01` replaces everything for that date (delete + insert in one transaction, or `INSERT OVERWRITE`).
- **Upsert / MERGE** on a natural or business key.
- **Deterministic keys**: derive IDs from content or business keys, not from the run time or auto-increment counters.
- **Never plain `INSERT` on a retry-able step** unless a unique constraint rejects duplicates.

### Backfill
Rerun the job for a range of past dates, with the same logic, parameterised by the logical date (`ds`), not "today".

## analogy
Setting a thermostat to 21° is idempotent; pressing "+1 degree" is not.

## realWorld
Airflow retries tasks and operators rerun on cluster failure; every production pipeline must tolerate this without double-counting revenue.

## takeaways
- Idempotent = same result however many times it runs.
- Prefer overwrite-by-partition or MERGE keyed on business keys.
- Parameterise by logical date to allow backfills.
- Test by running the job twice and comparing.

## example: Plain insert is not idempotent
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE sales (day DATE, amount INT)")
def load_append(day, amount):
    con.sql(f"INSERT INTO sales VALUES ('{day}', {amount})")
load_append("2024-06-01", 100)
load_append("2024-06-01", 100)       # retry!
print(con.sql("SELECT SUM(amount) FROM sales").fetchone())
```
The retry doubled the revenue.

## example: Overwrite the partition
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE sales (day DATE, amount INT)")
def load_overwrite(day, amount):
    con.sql("BEGIN")
    con.sql(f"DELETE FROM sales WHERE day = '{day}'")
    con.sql(f"INSERT INTO sales VALUES ('{day}', {amount})")
    con.sql("COMMIT")
load_overwrite("2024-06-01", 100)
load_overwrite("2024-06-01", 100)
print(con.sql("SELECT COUNT(*), SUM(amount) FROM sales").fetchone())
```
Delete and insert happen in one transaction, so the date is replaced, not added to.

## example: Upsert on a key
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE customers (id INT PRIMARY KEY, name VARCHAR)")
def upsert(i, name):
    con.sql(f"INSERT INTO customers VALUES ({i}, '{name}') ON CONFLICT (id) DO UPDATE SET name = excluded.name")
for _ in range(2):
    upsert(1, "Ann"); upsert(2, "Bo")
upsert(2, "Bob")
print(con.sql("SELECT * FROM customers ORDER BY id").fetchall())
```
Reruns do not duplicate rows, and later values overwrite earlier ones.

## challenge: easy
Using a Python dict `store` keyed by `order_id`, write `load(batch)` that upserts each `(order_id, amount)`. Load the same batch twice and set `total = sum(store.values())`.

### starter
```python
store = {}
batch = [(1, 10), (2, 20), (3, 30)]
def load(batch):
    ...
```

### hint
`store[order_id] = amount` for each tuple.

### solution
```python
store = {}
batch = [(1, 10), (2, 20), (3, 30)]
def load(batch):
    for oid, amount in batch:
        store[oid] = amount
load(batch)
load(batch)
total = sum(store.values())
```

### check
```python
print(total, len(store))
```

### explain
Keyed writes make the load idempotent: the second run changes nothing.

## challenge: medium
In DuckDB write `overwrite_day(day, rows)` that atomically replaces all rows of table `events(day DATE, n INT)` for that day. Call it twice for `"2024-06-02"` with `[1, 2, 3]` and set `result` to `con.sql("SELECT day::VARCHAR, COUNT(*), SUM(n) FROM events GROUP BY day").fetchall()`.

### starter
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE events (day DATE, n INT)")
def overwrite_day(day, rows):
    ...
```

### hint
BEGIN; DELETE WHERE day = ...; INSERT each row; COMMIT.

### solution
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE events (day DATE, n INT)")
def overwrite_day(day, rows):
    con.sql("BEGIN")
    con.sql(f"DELETE FROM events WHERE day = '{day}'")
    for n in rows:
        con.sql(f"INSERT INTO events VALUES ('{day}', {n})")
    con.sql("COMMIT")
overwrite_day("2024-06-02", [1, 2, 3])
overwrite_day("2024-06-02", [1, 2, 3])
result = con.sql("SELECT day::VARCHAR, COUNT(*), SUM(n) FROM events GROUP BY day").fetchall()
```

### check
```python
print(result)
```

### explain
Because the day is replaced, you can safely backfill any date range by calling the job for each date.

## quiz
### Which is idempotent?
- [ ] INSERT INTO t VALUES (...) on every run
- [x] DELETE the partition then INSERT, in one transaction
- [ ] Appending to a file
- [ ] Incrementing a counter
> Re-running replaces the same data.

### Why parameterise by logical date, not "now"?
- [ ] It is faster
- [x] Reruns and backfills must produce the same data for a given period
- [ ] SQL requires it
- [ ] Dates are secret
> Using `now()` makes results depend on when the job runs.

## mistake: Using auto-increment IDs as identity
Reruns generate new IDs and duplicates. Use business keys or content hashes.

## mistake: Delete and insert in separate transactions
A crash in between leaves the partition empty. Wrap both in one transaction.

## study
- Take one of your loads and run it twice; check counts.
- Write a backfill script that loops over dates calling the same function.

## resources
- [Airflow: best practices (idempotency)](https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html) — official
- [Fundamentals of Data Engineering (book)](https://www.oreilly.com/library/view/fundamentals-of-data/9781098108298/) — broad reference
