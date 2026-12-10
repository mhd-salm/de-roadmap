id: quality
title: Data quality checks
level: intermediate
summary: Write checks for nulls, uniqueness, ranges and freshness, and decide when a failure should stop the pipeline.
keywords: data quality tests great expectations dbt tests freshness uniqueness null not null accepted values anomaly

## explain
Bad data that flows silently into dashboards is worse than a failed job. Add **automated checks** at stage boundaries.

### Common checks
- **Completeness**: required columns not null, row count above a minimum.
- **Uniqueness**: primary/business key has no duplicates.
- **Validity**: values in an accepted set or range (`status` in a list, `price >= 0`).
- **Referential integrity**: every `customer_id` exists in customers.
- **Freshness**: the newest record is recent enough.
- **Volume/anomaly**: today's rows are within a normal range of the last weeks.

### Severity
**Block** (fail the run) for things that break meaning (duplicate keys, nulls in keys). **Warn** (alert, continue) for softer anomalies. Tools: dbt tests, Great Expectations, Soda, Pandera.

## analogy
Quality checks are the inspection station on a factory line: you stop the line for a broken part but only log a scratch.

## realWorld
A dbt model with `unique` and `not_null` tests on its key catches the duplicate rows that would otherwise double a revenue figure.

## takeaways
- Test keys, nulls, ranges, relationships and freshness.
- Fail fast on structural problems; warn on statistical ones.
- Put checks at layer boundaries (raw → clean → mart).
- Alert the owner with the failing rows, not just "check failed".

## example: A tiny check framework
```python
import pandas as pd
df = pd.DataFrame({"id": [1, 2, 2, 4], "price": [10.0, -5.0, 7.0, None], "status": ["ok", "ok", "bad", "ok"]})

checks = {
    "id is unique": df["id"].is_unique,
    "price not null": df["price"].notna().all(),
    "price >= 0": (df["price"].dropna() >= 0).all(),
    "status accepted": df["status"].isin(["ok", "late"]).all(),
}
for name, passed in checks.items():
    print(("PASS" if passed else "FAIL"), name)
```
Each check is a boolean about the whole table.

## example: Show the failing rows
```python
import pandas as pd
df = pd.DataFrame({"id": [1, 2, 2, 4], "price": [10.0, -5.0, 7.0, None]})
dupes = df[df.duplicated("id", keep=False)]
negative = df[df["price"] < 0]
print(dupes.to_string(index=False))
print(negative.to_string(index=False))
```
Debuggable failures name the bad rows.

## example: Referential integrity with DuckDB
```python
import duckdb
orphans = duckdb.sql("""
    SELECT o.order_id, o.customer_id
    FROM read_csv('/data/orders.csv') o
    LEFT JOIN read_csv('/data/customers.csv') c USING (customer_id)
    WHERE c.customer_id IS NULL
""").fetchall()
print(orphans)
```
An anti-join finds child rows whose parent does not exist.

## challenge: easy
Create `report`, a dict mapping each check name to True/False, for `values = [3, 5, 7, None, 11]`: `"no nulls"` and `"all positive"` (ignoring nulls).

### starter
```python
values = [3, 5, 7, None, 11]
```

### hint
`all(v is not None for v in values)` and `all(v > 0 for v in values if v is not None)`.

### solution
```python
values = [3, 5, 7, None, 11]
report = {
    "no nulls": all(v is not None for v in values),
    "all positive": all(v > 0 for v in values if v is not None),
}
```

### check
```python
print(report)
```

### explain
Decide explicitly how nulls are handled in each rule; implicit behaviour causes false passes.

## challenge: medium
Use DuckDB on `/data/products.csv` to set `bad` to the list of product names whose `price <= 0` or `stock < 0`, sorted.

### hint
`SELECT name FROM read_csv(...) WHERE price <= 0 OR stock < 0 ORDER BY name`

### solution
```python
import duckdb
bad = [r[0] for r in duckdb.sql("SELECT name FROM read_csv('/data/products.csv') WHERE price <= 0 OR stock < 0 ORDER BY name").fetchall()]
```

### check
```python
print(bad)
```

### explain
An empty list means the validity rule passes. A real pipeline would raise when the list is non-empty.

## challenge: hard
Write `check(df)` that raises `ValueError` with the message `"duplicate ids: [..]"` listing duplicated ids sorted. Run it on the DataFrame `df` below, catch the error and store the message in `msg`.

### starter
```python
import pandas as pd
df = pd.DataFrame({"id": [3, 1, 3, 2, 1], "v": range(5)})
def check(df):
    ...
```

### hint
`df[df.duplicated("id")]["id"].unique()`

### solution
```python
import pandas as pd
df = pd.DataFrame({"id": [3, 1, 3, 2, 1], "v": range(5)})
def check(df):
    d = sorted(df[df.duplicated("id")]["id"].unique().tolist())
    if d:
        raise ValueError(f"duplicate ids: {d}")
try:
    check(df)
except ValueError as e:
    msg = str(e)
```

### check
```python
print(msg)
```

### explain
Raising makes the orchestrator mark the task failed and stop downstream tasks from using bad data.

## quiz
### Which check catches double-counted rows?
- [ ] Not null
- [x] Uniqueness on the business key
- [ ] Accepted values
- [ ] Freshness
> Duplicates break keys.

### When should a check block the pipeline?
- [ ] Never
- [x] When failing data would make downstream results wrong
- [ ] Always, for every anomaly
- [ ] Only on Fridays
> Block on integrity failures; warn on soft anomalies.

## mistake: Only checking at the end
Late checks make bugs hard to trace. Check at each layer boundary.

## mistake: Alert fatigue
Hundreds of noisy warnings train people to ignore them. Alert on actionable failures with an owner.

## study
- Add unique/not-null/relationship tests to a dbt-style model.
- Pick a table and write down five rules a domain expert would agree on.

## resources
- [Great Expectations docs](https://docs.greatexpectations.io/docs/) — data validation
- [dbt data tests](https://docs.getdbt.com/docs/build/data-tests) — official
