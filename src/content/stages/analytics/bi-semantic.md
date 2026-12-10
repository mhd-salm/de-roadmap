id: bi-semantic
title: BI, semantic layers & reverse ETL
level: intermediate
summary: Define each metric once, avoid fan-out double counting, and sync warehouse results back to business tools idempotently.
keywords: bi dashboard semantic layer metrics looker dbt metricflow cube reverse etl census hightouch fan out grain

## explain
**BI tools** (Looker, Power BI, Tableau, Metabase, Superset) query modeled tables. Two problems repeat everywhere:

1. **Metric drift**: every dashboard re-implements "revenue" slightly differently. A **semantic layer** (dbt Semantic Layer/MetricFlow, LookML, Cube) stores each metric definition once: name, expression, filters, allowed dimensions. Tools generate the SQL.
2. **Fan-out**: joining a one-to-many table before summing duplicates the "one" side. Revenue gets multiplied by the number of line items. Aggregate to the right **grain** first, then join.

**Reverse ETL** (Census, Hightouch, or your own job) pushes warehouse tables into CRMs, ad platforms and support tools. It must be **idempotent**: sync by a stable key with upserts, and send only changed rows.

Also set freshness expectations: a dashboard should show "last updated" and the pipeline should alert when the table is stale.

## analogy
A semantic layer is a company dictionary: one agreed meaning for each word, so every team who says "revenue" means the same thing.

## realWorld
Finance reports 1.20M revenue and sales reports 1.31M. The difference is refunds: one dashboard includes them. Moving the definition into the semantic layer makes both dashboards read the same expression.

## takeaways
- Define each metric once, close to the data.
- Mind the grain; aggregate before joining one-to-many.
- Reverse ETL = upsert by key, send only changes.
- Show freshness on every dashboard.

## example: A tiny semantic layer
```python
METRICS = {
    "revenue": {"expr": "SUM(amount)", "filter": "status = 'paid'"},
    "orders": {"expr": "COUNT(DISTINCT order_id)", "filter": "status = 'paid'"},
}
def build_sql(metric, by):
    m = METRICS[metric]
    return f"SELECT {by}, {m['expr']} AS {metric} FROM orders WHERE {m['filter']} GROUP BY {by}"
print(build_sql("revenue", "country"))
print(build_sql("orders", "country"))
```
Every consumer asks for `revenue by country` and gets the same filter and expression.

## example: Fan-out double counting
```python
import duckdb
con = duckdb.connect()
con.sql("""
CREATE TABLE orders AS SELECT * FROM (VALUES (1, 100.0), (2, 50.0)) t(order_id, total);
CREATE TABLE items  AS SELECT * FROM (VALUES (1,'a'),(1,'b'),(1,'c'),(2,'d')) t(order_id, sku);
""")
wrong = con.sql("SELECT SUM(o.total) FROM orders o JOIN items i USING (order_id)").fetchone()[0]
right = con.sql("SELECT SUM(total) FROM orders").fetchone()[0]
print(wrong, right)
```
Joining to items repeats order 1 three times, so the wrong total is 350 instead of 150.

## example: Idempotent reverse-ETL sync
```python
def sync(target, source):
    """Upsert rows by key; return only the rows that changed."""
    changed = []
    for key, row in source.items():
        if target.get(key) != row:
            target[key] = row
            changed.append(key)
    return changed
crm = {"u1": {"plan": "free"}, "u2": {"plan": "pro"}}
warehouse = {"u1": {"plan": "pro"}, "u2": {"plan": "pro"}, "u3": {"plan": "free"}}
print(sync(crm, warehouse))
print(sync(crm, warehouse))
```
The second run sends nothing, so a retry never duplicates work or customer emails.

## challenge: easy
Add a metric `aov` (average order value) to `METRICS` with expression `AVG(amount)` and filter `status = 'paid'`, then set `sql` to `build_sql("aov", "country")`.

### starter
```python
METRICS = {"revenue": {"expr": "SUM(amount)", "filter": "status = 'paid'"}}
def build_sql(metric, by):
    m = METRICS[metric]
    return f"SELECT {by}, {m['expr']} AS {metric} FROM orders WHERE {m['filter']} GROUP BY {by}"
```

### hint
Add another key to the dictionary before calling `build_sql`.

### solution
```python
METRICS = {"revenue": {"expr": "SUM(amount)", "filter": "status = 'paid'"}}
def build_sql(metric, by):
    m = METRICS[metric]
    return f"SELECT {by}, {m['expr']} AS {metric} FROM orders WHERE {m['filter']} GROUP BY {by}"
METRICS["aov"] = {"expr": "AVG(amount)", "filter": "status = 'paid'"}
sql = build_sql("aov", "country")
```

### check
```python
print(sql)
```

### explain
Adding a metric is a data change, not a new SQL file for each dashboard.

## challenge: medium
With the tables below, compute `per_order` = a list of `(order_id, total, n_items)` rows ordered by order_id, **without** double counting totals (aggregate items first, then join).

### starter
```python
import duckdb
con = duckdb.connect()
con.sql("""
CREATE TABLE orders AS SELECT * FROM (VALUES (1, 100.0), (2, 50.0), (3, 20.0)) t(order_id, total);
CREATE TABLE items  AS SELECT * FROM (VALUES (1,'a'),(1,'b'),(2,'c')) t(order_id, sku);
""")
```

### hint
Group `items` by order_id in a subquery, then LEFT JOIN it, using `COALESCE(n, 0)`.

### solution
```python
import duckdb
con = duckdb.connect()
con.sql("""
CREATE TABLE orders AS SELECT * FROM (VALUES (1, 100.0), (2, 50.0), (3, 20.0)) t(order_id, total);
CREATE TABLE items  AS SELECT * FROM (VALUES (1,'a'),(1,'b'),(2,'c')) t(order_id, sku);
""")
per_order = con.sql("""
SELECT o.order_id, o.total, COALESCE(i.n, 0) AS n_items
FROM orders o LEFT JOIN (SELECT order_id, COUNT(*) AS n FROM items GROUP BY 1) i USING (order_id)
ORDER BY o.order_id
""").fetchall()
```

### check
```python
print(per_order)
```

### explain
Aggregating to order grain first means each order appears once, so totals stay correct.

## quiz
### What problem does a semantic layer solve?
- [ ] Slow queries
- [x] Different dashboards defining the same metric differently
- [ ] Missing data
- [ ] Storage cost
> One definition, reused everywhere.

### Why must reverse ETL be idempotent?
- [ ] To go faster
- [x] Retries and reruns must not create duplicates or resend messages
- [ ] Because CRMs require it
- [ ] To avoid keys
> Sync by stable key with upserts.

## mistake: Summing after a one-to-many join
Totals multiply by the number of child rows. Aggregate at the right grain first.

## mistake: Dashboards with no freshness signal
Users cannot tell stale from correct. Show last-updated and alert on staleness.

## study
- Find two dashboards that should agree and write down where their definitions differ.
- Define three metrics in a dbt `semantic_models` YAML or a Cube schema.

## resources
- [dbt Semantic Layer](https://docs.getdbt.com/docs/use-dbt-semantic-layer/dbt-sl) — official
- [Cube documentation](https://cube.dev/docs) — official
