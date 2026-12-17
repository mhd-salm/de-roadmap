id: ai-assisted-de
title: AI-assisted data engineering: prompting, reviewing and verifying generated code
level: intermediate
summary: Use AI coding assistants productively for SQL, Python and dbt, and learn to check what they write for correctness, cost and security. Includes a short map of the data work behind LLM and RAG pipelines.
keywords: ai assistant llm copilot generated code review prompt engineering sql python dbt hallucination sql injection idempotency join fan-out reconciliation security cost rag pipeline embeddings pii verification testing

## explain
AI assistants can draft SQL, pandas, dbt models, tests and documentation in seconds. They are a real productivity tool for data engineers. They are also confidently wrong in ways that are expensive in data work: a plausible query that double counts revenue, a script that is not safe to re-run, a "helper" function that does not exist. **Your value is no longer typing the first draft; it is specifying the task well and proving the result is right.**

### Where AI helps, and where it is weak
| Good at | Weak at |
|---|---|
| Boilerplate (DAG skeletons, CLI parsers, dataclasses, Dockerfiles) | Your real schema, keys and business definitions (unless you supply them) |
| First drafts of SQL/pandas, regexes, unit-test scaffolding | Subtle semantics: NULLs, duplicates, time zones, late data, join fan-out |
| Explaining unfamiliar code or an error message | Version-specific details: functions or options that do not exist in your version |
| Converting between dialects, refactoring, documenting | Cost and performance on **your** data volume |
| Brainstorming alternatives and edge cases to test | Security by default (injection, secrets, broad permissions) |

### Prompting for pipeline code
A vague prompt ("write an ETL for orders") gets generic code. A good prompt contains:
1. **Context**: the stack and versions (PostgreSQL 16, dbt 1.8, pandas 2.2, Airflow 2.9).
2. **Schema**: table definitions with types and keys, and 3 to 5 **synthetic sample rows**, including awkward ones (NULLs, duplicates).
3. **The task and the output shape**: columns, grain ("one row per customer per month"), ordering.
4. **Constraints**: idempotent, incremental, no `SELECT *`, parameterized queries, memory limit, must run in under N minutes.
5. **Ask for assumptions and tests**: "List your assumptions, then write pytest tests including edge cases."
6. **Iterate in small steps**: one function or model at a time; paste back errors and the failing test output.
**Never paste secrets, customer data or proprietary code into a tool your company has not approved.** Use synthetic samples and follow your organisation's policy.

### The review checklist: treat generated code as a pull request from a stranger
**1. Correctness**
- Does the grain match what you asked? Check **join fan-out** (a join on a non-unique key multiplies rows and revenue).
- NULL handling, empty input, duplicates, boundaries (`BETWEEN` includes both ends), time zones and naive datetimes.
- Are the functions and parameters real? Open the documentation for anything you do not recognise.
**2. Idempotency and failure behaviour**
- Run it twice: same result, no duplicates? Does a failure midway leave half-written data?
**3. Cost and performance**
- `SELECT *`, cross joins, loops over rows in Python instead of set-based SQL, full-table scans, reading everything into memory. Check `EXPLAIN` or the dry-run bytes.
**4. Security**
- SQL built with f-strings (injection), hard-coded credentials, `verify=False`, `eval`/`exec`/`pickle` on untrusted data, wildcard IAM permissions (`"Action": "*"`), logging personal data.
- **Dependencies**: assistants sometimes invent package names. Confirm each package exists, is the well-known one (watch for look-alike names) and is maintained.
**5. Maintainability**
- Names, comments that explain *why*, tests, type hints, fits your project's conventions (dbt `ref()`/`source()`, tests, incremental `unique_key`).

### Verify, do not just read
1. **Write the expected answer first**, from your own understanding, on a tiny dataset where you can compute the result by hand.
2. **Reconcile**: totals and row counts must match an independent source or a simpler query (`SUM` before and after a join).
3. **Test edge cases** the assistant did not mention; add every bug you find as a permanent test.
4. **Use machines to review machines**: linters (ruff, sqlfluff), type checker (mypy), security scanner (bandit), `dbt test`, data-quality checks, and a second look at the plan.
5. **Understand it before you merge it.** If you cannot explain a line, you cannot debug it at 3 a.m.

### Using AI to review and learn
Ask the assistant to **find bugs in your own code**, to propose edge-case tests, or to explain a query plan. Treat its answers as leads to verify, not verdicts.

### Data work behind LLM and RAG products (a short map)
Many data engineers now support LLM features. The data work is familiar, with new twists:
- **Ingestion and freshness**: extract documents, keep the index in sync, delete removed sources. See the *RAG ingestion pipelines* lesson.
- **Chunking, metadata and embeddings**: stable ids from content hashes, one embedding model per index. See *Embeddings and vector search*.
- **Quality and safety**: de-duplicate, strip or mask personal data **before** embedding or sending to a model, respect access control by filtering on source permissions.
- **Evaluation**: a labelled question set and metrics such as recall@k, run after every change.
- **Cost and observability**: tokens in and out, embedding calls and cache hit rates are cost drivers; log prompts, model versions and outputs as versioned data so results are reproducible and auditable. See *MLOps for data engineers*.
- **Treat model output as untrusted input**: validate structured output against a schema (pydantic) before writing it anywhere.

## analogy
An AI assistant is **a very fast, very eager junior colleague who has read everything but never worked on your system**. You would not merge their pull request unread, you would give them clear context, and you would check the numbers against something you trust, however confident they sound.

## realWorld
An engineer asked an assistant for a revenue-by-country query. It joined orders to a customer dimension that had two rows per customer (a type 2 history). The query ran, looked right and overstated revenue by 8%. A reconciliation check (`SUM(amount)` before versus after the join) caught it in a minute. The same engineer now includes the dimension's grain in every prompt and keeps a standard set of reconciliation checks in the repo.

## takeaways
- AI speeds up drafts; **you** own correctness, security and cost.
- Good prompts give versions, schemas, sample rows, constraints and ask for assumptions and tests.
- Review for fan-out, NULLs, idempotency, cost, injection, secrets and invented functions or packages.
- Verify against hand-computed expectations and independent totals, and add tests for every bug found.
- LLM/RAG work is data engineering: ingestion, chunking, de-duplication, PII handling, evaluation, cost tracking.

## example: Join fan-out, caught by a reconciliation check
```python
import pandas as pd

orders = pd.DataFrame({"order_id": [1, 2, 3], "customer_id": [10, 10, 11], "amount": [100.0, 50.0, 70.0]})
customers = pd.DataFrame({            # a history table: customer 10 has two versions
    "customer_id": [10, 10, 11],
    "country": ["UK", "UK", "FR"],
    "valid_from": ["2023-01-01", "2024-01-01", "2023-06-01"],
})

merged = orders.merge(customers, on="customer_id")          # plausible-looking, generated code
print("orders total  :", orders["amount"].sum())
print("merged total  :", merged["amount"].sum())
print("reconciles?   :", orders["amount"].sum() == merged["amount"].sum())

try:
    orders.merge(customers, on="customer_id", validate="many_to_one")
except pd.errors.MergeError:
    print("validate='many_to_one' stopped the silent duplication")
```
The total jumps from 220 to 370. The fix is to join to **one row per customer** (the current version, or the version valid on the order date) and keep `validate="many_to_one"` as a guard.

## example: SQL injection from an f-string
```python
import sqlite3

conn = sqlite3.connect(":memory:")
conn.execute("CREATE TABLE users (name TEXT, plan TEXT)")
conn.executemany("INSERT INTO users VALUES (?, ?)", [("ana", "free"), ("bo", "pro"), ("cy", "team")])

def find_unsafe(name):
    return conn.execute(f"SELECT name, plan FROM users WHERE name = '{name}'").fetchall()

def find_safe(name):
    return conn.execute("SELECT name, plan FROM users WHERE name = ?", (name,)).fetchall()

attack = "x' OR '1'='1"
print("unsafe:", find_unsafe(attack))
print("safe  :", find_safe(attack))
```
Assistants often produce f-string SQL because it is short. The unsafe version returns every row for a crafted input; the parameterized version treats it as a plain name and matches nothing. (For identifiers such as table names, validate against an allow-list; parameters cannot be used for them.)

## example: Check that a function really exists
```python
import importlib.util
import pandas as pd

print("DataFrame.to_parquet:", hasattr(pd.DataFrame, "to_parquet"))
print("DataFrame.to_parquet_fast:", hasattr(pd.DataFrame, "to_parquet_fast"))   # an invented method
print("module 'pandas' installed:", importlib.util.find_spec("pandas") is not None)
print("module 'pandsa' installed:", importlib.util.find_spec("pandsa") is not None)   # a look-alike name
```
A one-line check catches invented methods. For packages, also verify the name on the official index and read its page: look-alike names are a known way to distribute malicious code.

## example: Is the generated load safe to run twice?
```python
import sqlite3

def load_naive(conn, rows):                     # typical first draft: plain INSERT
    conn.executemany("INSERT INTO sales VALUES (?, ?)", rows)

def load_idempotent(conn, rows):
    conn.executemany(
        "INSERT INTO sales (sale_id, amount) VALUES (?, ?) "
        "ON CONFLICT(sale_id) DO UPDATE SET amount = excluded.amount", rows)

rows = [(1, 10.0), (2, 20.0)]
for name, loader in [("naive", load_naive), ("idempotent", load_idempotent)]:
    conn = sqlite3.connect(":memory:")
    conn.execute("CREATE TABLE sales (sale_id INTEGER PRIMARY KEY, amount REAL)")
    loader(conn, rows)
    try:
        loader(conn, rows)                       # simulate a retry
        outcome = "ran twice"
    except sqlite3.IntegrityError:
        outcome = "error on second run"
    print(name, "->", outcome, "| rows:", conn.execute("SELECT COUNT(*) FROM sales").fetchone()[0])
```
"Run it twice" is the cheapest test of a pipeline step. The naive version errors (or, without a primary key, silently duplicates).

## example: Boundaries: BETWEEN is inclusive on both ends
```python
from datetime import date, timedelta

today = date(2024, 6, 8)
days = [date(2024, 6, d) for d in range(1, 9)]

between = [d for d in days if today - timedelta(days=7) <= d <= today]       # what "last 7 days" often becomes
half_open = [d for d in days if today - timedelta(days=7) < d <= today]      # exactly 7 days
print(len(between), "days with both ends included")
print(len(half_open), "days with a half-open interval")
```
Off-by-one windows are very common in generated code. State the interval precisely in your prompt ("the 7 days ending today, today included") and test the boundary.

## example: A tiny code-smell scanner
```python
import re

RULES = {
    "select_star": r"select\s+\*",
    "fstring_sql": r"""f["'][^"'\n]*\b(select|insert|update|delete)\b""",
    "eval_exec": r"\b(eval|exec)\(",
    "hardcoded_secret": r"""(password|secret|api_key|token)\s*=\s*["'][^"']+["']""",
    "verify_false": r"verify\s*=\s*False",
    "bare_except": r"except\s*:",
}

def red_flags(code):
    return sorted(name for name, pat in RULES.items() if re.search(pat, code, re.IGNORECASE))

generated = '''
import requests
api_key = "sk-live-123"
def get(user):
    r = requests.get(URL, verify=False)
    try:
        return db.execute(f"SELECT * FROM users WHERE id = {user}")
    except:
        pass
'''
print(red_flags(generated))
print(red_flags("def add(a, b):\n    return a + b\n"))
```
A toy, but it shows the idea: automate the cheap checks and spend your attention on logic. Real tools: `ruff`, `bandit`, `sqlfluff`, `mypy`, `dbt test`.

## example: A reusable prompt template
```python
def build_prompt(task, dialect, schema, sample_rows, constraints):
    lines = [f"You are helping with a {dialect} data pipeline.",
             f"Task: {task}", "", "Schema:", schema.strip(), "", "Sample rows:"]
    lines += [f"  {r}" for r in sample_rows]
    lines += ["", "Constraints:"] + [f"- {c}" for c in constraints]
    lines += ["", "First list your assumptions, then give the code, then pytest tests covering NULLs, duplicates and empty input."]
    return "\n".join(lines)

print(build_prompt(
    task="Monthly revenue per country, one row per country and month",
    dialect="PostgreSQL 16",
    schema="orders(order_id int PK, customer_id int, order_date date, amount numeric)\ncustomers(customer_id int PK, country text)",
    sample_rows=[(1, 10, "2024-01-05", 100.0), (2, 10, "2024-02-01", None)],
    constraints=["no SELECT *", "idempotent (safe to re-run)", "exclude cancelled orders", "parameterized dates"],
))
```
The structure matters more than the exact words: context, schema, examples (with an awkward NULL row), constraints and a request for assumptions and tests.

## example: Estimating the embedding cost of a document set
```python
docs = 40_000
avg_chars_per_doc = 12_000
chars_per_token = 4                      # rough rule of thumb for English text
price_per_million_tokens = 0.10          # illustrative: use your provider's real price

tokens = docs * avg_chars_per_doc / chars_per_token
print(f"{tokens / 1e6:,.0f} million tokens")
print(f"${tokens / 1e6 * price_per_million_tokens:,.2f} for one full embedding pass (illustrative price)")
print("re-embedding only the 5% that changed:", f"${tokens * 0.05 / 1e6 * price_per_million_tokens:,.2f}")
```
This is why content-hash upserts matter: re-embedding only changed chunks turns a repeated cost into a small one. Always use your provider's current prices and real tokenizer counts.

## challenge: easy
Write `find_red_flags(code)` returning a **sorted list** of rule names found in a code string (case-insensitive): `select_star` (`SELECT *`), `fstring_sql` (an f-string containing select/insert/update/delete), `hardcoded_secret` (`password`, `secret`, `api_key` or `token` assigned a string literal), `bare_except` (`except:`) and `verify_false` (`verify=False`).

### starter
```python
import re

def find_red_flags(code):
    ...
```

### hint
A dict of rule name to regex, then `sorted(name for name, pat in RULES.items() if re.search(pat, code, re.IGNORECASE))`.

### solution
```python
import re

RULES = {
    "select_star": r"select\s+\*",
    "fstring_sql": r"""f["'][^"'\n]*\b(select|insert|update|delete)\b""",
    "hardcoded_secret": r"""(password|secret|api_key|token)\s*=\s*["'][^"']+["']""",
    "bare_except": r"except\s*:",
    "verify_false": r"verify\s*=\s*False",
}

def find_red_flags(code):
    return sorted(name for name, pat in RULES.items() if re.search(pat, code, re.IGNORECASE))
```

### check
```python
print(find_red_flags("df = pd.read_sql('SELECT * FROM t', conn)"))
print(find_red_flags('q = f"DELETE FROM t WHERE id = {i}"'))
print(find_red_flags('PASSWORD = "hunter2"\nrequests.get(u, verify=False)'))
print(find_red_flags("try:\n    run()\nexcept:\n    pass"))
print(find_red_flags('cur.execute("SELECT id FROM t WHERE id = %s", (i,))'))
```

### explain
Cheap automated checks catch the most common risky patterns, leaving your attention for logic. The last example is the safe pattern (a parameter placeholder), so it returns an empty list.

## challenge: medium
An assistant wrote a revenue-by-country report that joins `orders` to a `customers` table that sometimes contains **duplicate rows per customer**. Write `revenue_by_country(orders, customers)` returning a dict `{country: revenue}` (sorted by country) that **de-duplicates customers** (keep the last row per `customer_id`), merges with `validate="many_to_one"`, and **raises `ValueError` if the total after the merge differs from the total of `orders`**.

### starter
```python
import pandas as pd

def revenue_by_country(orders, customers):
    ...
```

### hint
`customers.drop_duplicates("customer_id", keep="last")`, then `orders.merge(..., on="customer_id", how="left", validate="many_to_one")`, compare `sum` of amounts before and after (use `round(..., 2)`), then `groupby("country")["amount"].sum()`. Orders whose customer is unknown get country `"unknown"`.

### solution
```python
import pandas as pd

def revenue_by_country(orders, customers):
    dim = customers.drop_duplicates("customer_id", keep="last")
    merged = orders.merge(dim[["customer_id", "country"]], on="customer_id", how="left", validate="many_to_one")
    merged["country"] = merged["country"].fillna("unknown")
    if round(merged["amount"].sum(), 2) != round(orders["amount"].sum(), 2):
        raise ValueError("revenue changed during the join")
    totals = merged.groupby("country")["amount"].sum()
    return {k: round(float(v), 2) for k, v in sorted(totals.items())}
```

### check
```python
orders = pd.DataFrame({"order_id": [1, 2, 3, 4], "customer_id": [10, 10, 11, 99], "amount": [100.0, 50.0, 70.0, 5.5]})
customers = pd.DataFrame({"customer_id": [10, 10, 11], "country": ["UK", "UK", "FR"]})
print(revenue_by_country(orders, customers))
print(orders["amount"].sum())
before = orders.copy()
revenue_by_country(orders, customers)
print("input unchanged:", orders.equals(before))
```

### explain
Without the de-duplication the UK total would be counted twice (300 instead of 150). `validate="many_to_one"` documents and enforces the expected shape of the join, and the final reconciliation guards against any other way of losing or duplicating money. Unknown customers stay in the report under `unknown` instead of disappearing.

## challenge: hard
Write `load_orders(conn, rows)` and `find_orders(conn, customer)` for a SQLite connection. `load_orders` creates table `orders(order_id INTEGER PRIMARY KEY, customer TEXT, amount REAL)` if needed and **upserts** the rows with `ON CONFLICT(order_id) DO UPDATE` using **parameters only**; it returns the number of rows in the table afterwards. `find_orders` returns the list of `order_id`s (sorted) for a customer using a **parameter placeholder**, so an input like `"x' OR '1'='1"` matches nothing.

### starter
```python
import sqlite3

def load_orders(conn, rows):
    ...

def find_orders(conn, customer):
    ...
```

### hint
`conn.executemany("INSERT INTO orders (order_id, customer, amount) VALUES (?, ?, ?) ON CONFLICT(order_id) DO UPDATE SET customer = excluded.customer, amount = excluded.amount", rows)`, then `SELECT COUNT(*)`. For the query use `WHERE customer = ?` with a tuple.

### solution
```python
import sqlite3

def load_orders(conn, rows):
    conn.execute("CREATE TABLE IF NOT EXISTS orders (order_id INTEGER PRIMARY KEY, customer TEXT, amount REAL)")
    conn.executemany(
        "INSERT INTO orders (order_id, customer, amount) VALUES (?, ?, ?) "
        "ON CONFLICT(order_id) DO UPDATE SET customer = excluded.customer, amount = excluded.amount",
        rows,
    )
    conn.commit()
    return conn.execute("SELECT COUNT(*) FROM orders").fetchone()[0]

def find_orders(conn, customer):
    cur = conn.execute("SELECT order_id FROM orders WHERE customer = ? ORDER BY order_id", (customer,))
    return [r[0] for r in cur.fetchall()]
```

### check
```python
conn = sqlite3.connect(":memory:")
rows = [(1, "ana", 10.0), (2, "bo", 20.0), (3, "ana", 5.0)]
print(load_orders(conn, rows))
print(load_orders(conn, rows))                                  # re-run: same count
print(load_orders(conn, [(2, "bo", 25.0), (4, "cy", 1.0)]))     # one update, one insert
print(conn.execute("SELECT amount FROM orders WHERE order_id = 2").fetchone()[0])
print(find_orders(conn, "ana"))
print(find_orders(conn, "x' OR '1'='1"))
print(conn.execute("SELECT COUNT(*) FROM orders").fetchone()[0])
```

### explain
Running the load twice leaves three rows (idempotent), the changed order is updated in place, and the injection attempt is treated as an ordinary name, so it returns nothing. Both fixes are habits to check for in any generated database code.

## quiz
### An assistant's query runs without errors and returns plausible numbers. What should you do next?
- [ ] Merge it, it ran fine
- [x] Verify it against a hand-computed result and an independent total, and check edge cases
- [ ] Ask the assistant if it is correct and trust the answer
- [ ] Add more columns
> Plausible is not correct. Data bugs are usually silent.

### Which prompt detail improves generated pipeline code most?
- [ ] A longer, more polite request
- [x] Versions, schema with keys, sample rows including awkward cases, constraints and a request for assumptions and tests
- [ ] The word "senior"
- [ ] Your database password
> Context and constraints replace guesswork; never share secrets.

### Why is `f"SELECT ... WHERE name = '{name}'"` dangerous?
- [ ] It is slower
- [x] Untrusted input can change the query (SQL injection); use parameter placeholders
- [ ] f-strings are deprecated
- [ ] It breaks type hints
> Parameters keep data separate from the SQL text.

### What is a quick test of a generated load step's safety?
- [ ] Count the lines
- [x] Run it twice and check that the table is unchanged the second time
- [ ] Run it in production once
- [ ] Rename the function
> Idempotency is what makes retries and backfills safe.

## mistake: Trusting confident output
Generated explanations sound authoritative even when the code is wrong. The tone carries no information about correctness; tests and reconciliation do.

## mistake: Pasting sensitive data into an unapproved tool
Customer rows, credentials and proprietary code can end up stored or reused. Use synthetic samples and your company's approved tools and settings.

## mistake: Skipping the dependency check
Installing a package suggested by an assistant without verifying that it exists and is the intended one risks installing a look-alike. Check the official index page, maintainers and release history.

## study
- Take three queries or functions an assistant writes for you this week and run the full checklist on each: grain, NULLs, fan-out, idempotency, cost, security.
- Write down a standard set of reconciliation queries (row counts, sums, uniqueness) and reuse them.
- Build a prompt template for your team with stack versions, schema, sample rows and constraints.
- Read the RAG ingestion and embeddings lessons in this stage, then sketch the cost and PII controls for a document index at work.
- Do the Practice tasks.

## resources
- [OWASP: SQL Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html) — the reference on parameterized queries
- [OWASP Top 10 for LLM Applications](https://owasp.org/www-project-top-10-for-large-language-model-applications/) — security risks around LLM features
- [bandit](https://bandit.readthedocs.io/) and [ruff](https://docs.astral.sh/ruff/) — automated security and lint checks for Python
- [sqlfluff](https://docs.sqlfluff.com/) — SQL linter
- [dbt: tests](https://docs.getdbt.com/docs/build/data-tests) — encode your expectations as checks
