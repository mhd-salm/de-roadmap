id: py-sql
order: 19
title: Python + SQL: sqlite3, SQLAlchemy & Loading Data
level: advanced
icon: 🔗
prereqs: py-apis
keywords: sqlite3 dbapi cursor execute executemany parameters placeholder sql injection transaction commit rollback sqlalchemy engine connection text to_sql read_sql upsert on conflict psycopg bulk load
summary: Talk to databases from Python safely: parameterised queries, transactions, bulk inserts, upserts, SQLAlchemy and pandas I/O.

## explain
Pipelines constantly move data between Python and databases. The same ideas work for SQLite (built into Python), PostgreSQL (`psycopg`), and warehouses (their own drivers or SQLAlchemy dialects).

### DB-API: connection → cursor → execute
```python
import sqlite3
con = sqlite3.connect(":memory:")       # or a file path; for Postgres: psycopg.connect(dsn)
cur = con.execute("SELECT 1 + 1")
cur.fetchone()      # (2,)
con.commit()        # make changes permanent
con.close()
```
`fetchone()`, `fetchmany(n)` and `fetchall()` return rows as tuples.

### Parameters, never string formatting
```python
con.execute("SELECT * FROM customers WHERE country = ?", (country,))            # sqlite3
cur.execute("SELECT * FROM customers WHERE country = %s", (country,))           # psycopg
```
Placeholders (`?` for sqlite3, `%s` for psycopg) send values **separately** from the SQL text, so the database never interprets them as code. Building SQL with f-strings (`f"... WHERE name = '{name}'"`) allows **SQL injection** and breaks on names like `O'Brien`. Placeholders are for **values only**; table and column names cannot be parameters (validate them against an allow-list).

### Transactions
A batch of writes should succeed or fail **together**. With sqlite3, using the connection as a context manager (`with con:`) commits on success and rolls back on an exception. With psycopg 3, `with conn.transaction():` does the same.

### Bulk loading
- `executemany(sql, rows)` inserts many rows with one prepared statement.
- For big loads use the database's bulk path: Postgres `COPY` (`cursor.copy()` in psycopg 3), warehouse `COPY INTO` from files in object storage, or DuckDB reading Parquet directly.
- Insert in **batches** inside transactions; never commit row by row.

### Upserts (idempotent loads)
```sql
INSERT INTO customers (id, city) VALUES (?, ?)
ON CONFLICT (id) DO UPDATE SET city = excluded.city;
```
SQLite and PostgreSQL support `ON CONFLICT`; warehouses use `MERGE`. Upserts make a load safe to re-run.

### SQLAlchemy
SQLAlchemy gives one API for many databases: an **Engine** created from a URL (`sqlite:///shop.db`, `postgresql+psycopg://user:pass@host/db`), connections, `text()` queries with **named** parameters (`:country`), connection pooling, and an optional ORM.
```python
from sqlalchemy import create_engine, text
engine = create_engine("sqlite:///:memory:")
with engine.begin() as conn:             # transaction: commit on success, rollback on error
    conn.execute(text("CREATE TABLE t (x INTEGER)"))
    conn.execute(text("INSERT INTO t VALUES (:x)"), [{"x": 1}, {"x": 2}])
```

### pandas ↔ SQL
`pd.read_sql("SELECT ...", engine_or_connection, params=...)` and `df.to_sql("table", engine, if_exists="append", index=False, chunksize=10_000)`. `if_exists="replace"` drops and recreates the table (losing indexes and constraints), so prefer creating tables with proper DDL and appending.

## analogy
Placeholders are like filling in a paper form: the database's form has fixed boxes, and whatever you write in the "name" box is only ever treated as a name, never as an instruction to the clerk.

## realWorld
"Extract from Postgres, load into the warehouse" jobs use exactly these tools: a read query with parameters for the incremental window, batched fetching (`fetchmany`) to limit memory, bulk loading on the target, and an upsert or MERGE so re-runs do not duplicate rows, all inside transactions.

## takeaways
- Always use placeholders for values; never format SQL with user or data values.
- Group writes in a transaction (`with con:` / `engine.begin()`).
- Use `executemany`/`COPY`/bulk loaders and batches, not row-by-row commits.
- Upserts (`ON CONFLICT` / `MERGE`) make loads idempotent.
- SQLAlchemy engines + `text()` and pandas `read_sql`/`to_sql` cover most pipeline I/O.

## example: sqlite3 basics
```python
import sqlite3
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE products (product_id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT, price REAL)")
con.executemany("INSERT INTO products VALUES (?, ?, ?, ?)", [
    (1, "Wireless Mouse", "Electronics", 24.99),
    (2, "Mechanical Keyboard", "Electronics", 89.50),
    (5, "Desk Lamp", "Home", 32.00),
])
con.commit()
for row in con.execute("SELECT category, COUNT(*), ROUND(AVG(price), 2) FROM products GROUP BY category ORDER BY category"):
    print(row)
print(con.execute("SELECT name FROM products WHERE price > ?", (30,)).fetchall())
```
`executemany` runs one statement for many rows. The `?` placeholder carries the value `30` safely.

## example: Why string formatting is dangerous
```python
import sqlite3
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE users (name TEXT, is_admin INTEGER)")
con.executemany("INSERT INTO users VALUES (?, ?)", [("alice", 1), ("bob", 0)])

user_input = "nobody' OR '1'='1"
unsafe_sql = f"SELECT name FROM users WHERE name = '{user_input}'"
print("unsafe query:", unsafe_sql)
print("unsafe result:", con.execute(unsafe_sql).fetchall())
print("safe result:", con.execute("SELECT name FROM users WHERE name = ?", (user_input,)).fetchall())

print(con.execute("SELECT ? AS name", ("O'Brien",)).fetchone())
```
The formatted query returns **every** user because the input rewrote the WHERE clause. With a placeholder, the input is just a strange name that matches nobody, and names with apostrophes work too.

## example: Transactions roll back on errors
```python
import sqlite3
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance REAL CHECK (balance >= 0))")
con.executemany("INSERT INTO accounts VALUES (?, ?)", [(1, 100.0), (2, 50.0)])
con.commit()

def transfer(amount):
    try:
        with con:
            con.execute("UPDATE accounts SET balance = balance + ? WHERE id = 2", (amount,))
            con.execute("UPDATE accounts SET balance = balance - ? WHERE id = 1", (amount,))
        print(f"transfer {amount}: committed")
    except sqlite3.IntegrityError as e:
        print(f"transfer {amount}: rolled back ({e})")

transfer(30)
transfer(500)
print(con.execute("SELECT * FROM accounts ORDER BY id").fetchall())
```
The second transfer would make account 1 negative, so the CHECK constraint is violated and **both** updates are undone, including the credit to account 2 that had already run.

## example: Idempotent upsert with ON CONFLICT
```python
import sqlite3
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE customers (customer_id INTEGER PRIMARY KEY, city TEXT, updated_at TEXT)")

def load(rows):
    with con:
        con.executemany("""
            INSERT INTO customers (customer_id, city, updated_at) VALUES (?, ?, ?)
            ON CONFLICT (customer_id) DO UPDATE SET city = excluded.city, updated_at = excluded.updated_at
            WHERE excluded.updated_at > customers.updated_at
        """, rows)

batch1 = [(1, "New York", "2024-01-01"), (2, "London", "2024-01-01")]
batch2 = [(1, "Boston", "2024-02-01"), (3, "Madrid", "2024-02-01"), (2, "Leeds", "2023-12-01")]
load(batch1)
load(batch2)
load(batch2)
print(con.execute("SELECT * FROM customers ORDER BY customer_id").fetchall())
```
Loading `batch2` twice changes nothing the second time: the load is **idempotent**. The `WHERE` clause also ignores the stale London → Leeds update dated before the current row.

## example: SQLAlchemy engine and text()
```python
from sqlalchemy import create_engine, text
engine = create_engine("sqlite:///:memory:")
with engine.begin() as conn:
    conn.execute(text("CREATE TABLE orders (order_id INTEGER PRIMARY KEY, status TEXT)"))
    conn.execute(text("INSERT INTO orders VALUES (:id, :status)"),
                 [{"id": 1, "status": "delivered"}, {"id": 2, "status": "pending"}, {"id": 3, "status": "delivered"}])

with engine.connect() as conn:
    result = conn.execute(text("SELECT status, COUNT(*) AS n FROM orders WHERE status = :s GROUP BY status"), {"s": "delivered"})
    print(result.mappings().all())
print(engine.dialect.name)
```
`engine.begin()` opens a transaction that commits when the block ends without errors. `text()` uses named `:params`. Changing the URL to `postgresql+psycopg://...` would run the same code on Postgres.

## example: pandas read_sql and to_sql
```python
import pandas as pd
from sqlalchemy import create_engine
engine = create_engine("sqlite:///:memory:")
for name in ["orders", "order_items", "customers"]:
    pd.read_csv(f"/data/{name}.csv").to_sql(name, engine, index=False, if_exists="append", chunksize=1000)

report = pd.read_sql("""
    SELECT c.country, COUNT(DISTINCT o.order_id) AS orders, ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
    FROM orders o
    JOIN customers c ON c.customer_id = o.customer_id
    JOIN order_items oi ON oi.order_id = o.order_id
    WHERE o.status <> :excluded
    GROUP BY c.country
    ORDER BY revenue DESC
    LIMIT 5
""", engine, params={"excluded": "cancelled"})
report
```
`to_sql` creates the tables and inserts the rows in chunks; `read_sql` runs a query with a named parameter and returns a DataFrame.

## challenge: easy
Create an in-memory SQLite database, create a table `products (name TEXT, price REAL)`, insert the rows in `rows` with `executemany` and a `?` placeholder query, then set `expensive` to the list of names with price above 100, ordered by price descending (from `fetchall`, as a list of 1-item tuples).

### starter
```python
import sqlite3
rows = [("Mouse", 24.99), ("Monitor", 279.99), ("Chair", 199.0), ("Pen", 8.99), ("Desk", 449.0)]
```

### hint
`con.executemany("INSERT INTO products VALUES (?, ?)", rows)`, then `con.execute("SELECT name FROM products WHERE price > ? ORDER BY price DESC", (100,)).fetchall()`.

### solution
```python
import sqlite3
rows = [("Mouse", 24.99), ("Monitor", 279.99), ("Chair", 199.0), ("Pen", 8.99), ("Desk", 449.0)]
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE products (name TEXT, price REAL)")
con.executemany("INSERT INTO products VALUES (?, ?)", rows)
expensive = con.execute("SELECT name FROM products WHERE price > ? ORDER BY price DESC", (100,)).fetchall()
```

### check
```python
print(expensive)
```

### explain
Even the number 100 goes through a placeholder; it is a good habit for every value.

## challenge: medium
Write `find_customers(con, country)` that returns the list of `(customer_id, first_name)` tuples for customers in `country`, ordered by `customer_id`, using a **placeholder** (it must also work for a country name containing an apostrophe).

### starter
```python
import sqlite3, csv
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE customers (customer_id INTEGER, first_name TEXT, country TEXT)")
with open("/data/customers.csv", newline="", encoding="utf-8") as f:
    con.executemany("INSERT INTO customers VALUES (?, ?, ?)",
                    [(int(r["customer_id"]), r["first_name"], r["country"]) for r in csv.DictReader(f)])
con.execute("INSERT INTO customers VALUES (99, 'Sean', 'Côte d''Ivoire')")

def find_customers(con, country):
    ...
```

### hint
`return con.execute("SELECT customer_id, first_name FROM customers WHERE country = ? ORDER BY customer_id", (country,)).fetchall()`

### solution
```python
import sqlite3, csv
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE customers (customer_id INTEGER, first_name TEXT, country TEXT)")
with open("/data/customers.csv", newline="", encoding="utf-8") as f:
    con.executemany("INSERT INTO customers VALUES (?, ?, ?)",
                    [(int(r["customer_id"]), r["first_name"], r["country"]) for r in csv.DictReader(f)])
con.execute("INSERT INTO customers VALUES (99, 'Sean', 'Côte d''Ivoire')")

def find_customers(con, country):
    return con.execute("SELECT customer_id, first_name FROM customers WHERE country = ? ORDER BY customer_id", (country,)).fetchall()
```

### check
```python
print(find_customers(con, "USA"))
print(find_customers(con, "Côte d'Ivoire"))
print(find_customers(con, "x' OR '1'='1"))
```

### explain
The last check tries an injection; with a placeholder it simply matches no country.

## challenge: hard
Write `upsert_stock(con, rows)` that inserts `(product_id, stock)` rows into the existing `stock` table, updating `stock` when the `product_id` already exists, all inside **one transaction** (`with con:`). Running it twice with the same rows must give the same table.

### starter
```python
import sqlite3
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE stock (product_id INTEGER PRIMARY KEY, stock INTEGER NOT NULL)")
con.executemany("INSERT INTO stock VALUES (?, ?)", [(1, 150), (2, 60), (3, 0)])
con.commit()

def upsert_stock(con, rows):
    ...
```

### hint
`INSERT INTO stock (product_id, stock) VALUES (?, ?) ON CONFLICT (product_id) DO UPDATE SET stock = excluded.stock` with `executemany`, inside `with con:`.

### solution
```python
import sqlite3
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE stock (product_id INTEGER PRIMARY KEY, stock INTEGER NOT NULL)")
con.executemany("INSERT INTO stock VALUES (?, ?)", [(1, 150), (2, 60), (3, 0)])
con.commit()

def upsert_stock(con, rows):
    with con:
        con.executemany(
            "INSERT INTO stock (product_id, stock) VALUES (?, ?) "
            "ON CONFLICT (product_id) DO UPDATE SET stock = excluded.stock",
            rows,
        )
```

### check
```python
upsert_stock(con, [(2, 55), (3, 40), (4, 25)])
upsert_stock(con, [(2, 55), (3, 40), (4, 25)])
print(con.execute("SELECT * FROM stock ORDER BY product_id").fetchall())
try:
    upsert_stock(con, [(5, 10), (6, None)])
except sqlite3.IntegrityError:
    print("bad batch rolled back:", con.execute("SELECT COUNT(*) FROM stock WHERE product_id = 5").fetchone()[0] == 0)
```

### explain
The checker also sends a batch whose second row violates `NOT NULL`: because the whole batch runs in one transaction, product 5 is not left half-loaded.

## quiz
### Which is the safe way to filter by a user-provided name in sqlite3?
- [ ] `con.execute(f"SELECT * FROM t WHERE name = '{name}'")`
- [x] `con.execute("SELECT * FROM t WHERE name = ?", (name,))`
- [ ] `con.execute("SELECT * FROM t WHERE name = " + name)`
- [ ] `con.execute("SELECT * FROM t WHERE name = %s" % name)`
> Placeholders send the value separately from the SQL text.

### What does `with con:` do for a sqlite3 connection?
- [ ] Closes the connection at the end
- [x] Commits if the block succeeds, rolls back if it raises
- [ ] Opens a new database
- [ ] Runs the block in parallel
> It manages the transaction (it does not close the connection).

### Why use an upsert (`ON CONFLICT` / `MERGE`) when loading?
- [ ] It is faster than INSERT
- [x] Re-running the load does not create duplicates
- [ ] It skips constraints
- [ ] It deletes old data
> Idempotent loads are safe to retry and backfill.

### What can placeholders NOT be used for?
- [ ] Numbers
- [ ] Strings
- [x] Table and column names
- [ ] Dates
> Identifiers must be validated against an allow-list; placeholders are for values only.

## mistake: Committing row by row
`for row in rows: insert(row); con.commit()` is extremely slow and leaves half-loaded tables when it fails. Batch rows and commit once per batch.

## mistake: to_sql(if_exists="replace") in production
It drops and recreates the table, losing indexes, constraints, grants and any rows other jobs added. Create tables with DDL and append or upsert.

## mistake: Fetching huge results with fetchall()
`fetchall()` on 50 million rows exhausts memory. Use `fetchmany(n)` in a loop, server-side cursors, or `pd.read_sql(..., chunksize=...)`.

## study
- Load all sample CSVs into SQLite with Python, then answer three SQL lesson questions from Python.
- Write an idempotent loader with `ON CONFLICT` and prove that running it twice changes nothing.
- On your computer, connect to a local Postgres with psycopg 3 and try `cursor.copy()` for a bulk load.

## resources
- [sqlite3 — DB-API 2.0 interface](https://docs.python.org/3/library/sqlite3.html) — official
- [SQLAlchemy Unified Tutorial](https://docs.sqlalchemy.org/en/20/tutorial/index.html) — official
- [psycopg 3 documentation](https://www.psycopg.org/psycopg3/docs/) — PostgreSQL driver
- [SQLite UPSERT](https://www.sqlite.org/lang_upsert.html) — ON CONFLICT syntax
