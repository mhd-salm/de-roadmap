id: dbt
title: dbt: models, refs and tests
level: intermediate
summary: Build a mini-dbt: SQL models with ref(), a dependency graph, and run order, with Jinja and DuckDB.
keywords: dbt model ref jinja dag materialization view table incremental test source analytics engineering

## explain
**dbt** (data build tool) does the **T** in ELT. You write each transformation as a `SELECT` in its own file (a **model**). dbt:
- turns each model into a table or view in your warehouse (**materialization**: `view`, `table`, `incremental`, `ephemeral`);
- uses `{{ ref('other_model') }}` to reference models, which both resolves the real table name and **builds the dependency graph (DAG)**;
- runs models in dependency order;
- runs **tests** (`unique`, `not_null`, `accepted_values`, `relationships`) and builds documentation and lineage.

Projects are organised in layers: **staging** (clean/rename raw), **intermediate**, **marts** (final business tables). dbt is just SQL + Jinja + Git, so reviews and CI apply.

You will build a miniature version: Jinja renders `ref()`, a graph decides order, and DuckDB executes.

## analogy
dbt is a build system (like `make`) for SQL tables: declare what depends on what, and it rebuilds in the right order.

## realWorld
Analytics teams keep hundreds of models in a dbt repo; a pull request triggers `dbt build` in CI against a dev schema before merge.

## takeaways
- A model is a SELECT in a file; `ref()` links models and defines order.
- Materialize as view, table or incremental depending on size and cost.
- Tests and docs live next to the SQL.
- Layer models: staging → intermediate → marts.

## example: ref() with Jinja
```python
from jinja2 import Template
sql = "SELECT * FROM {{ ref('stg_orders') }} WHERE status = 'delivered'"
def ref(name):
    return f"analytics.{name}"
print(Template(sql).render(ref=ref))
```
dbt does this rendering for you, mapping model names to the right schema for each environment.

## example: Finding dependencies and run order
```python
import re, graphlib
models = {
    "stg_orders": "SELECT * FROM raw.orders",
    "stg_customers": "SELECT * FROM raw.customers",
    "orders_enriched": "SELECT * FROM {{ ref('stg_orders') }} o JOIN {{ ref('stg_customers') }} c USING (customer_id)",
    "daily_revenue": "SELECT day, SUM(total) FROM {{ ref('orders_enriched') }} GROUP BY day",
}
deps = {m: set(re.findall(r"ref\('([^']+)'\)", sql)) for m, sql in models.items()}
print(deps)
print(list(graphlib.TopologicalSorter(deps).static_order()))
```
`graphlib` orders models so every dependency runs first.

## example: Run the models in DuckDB
```python
import re, graphlib, duckdb
from jinja2 import Template
models = {
    "stg_orders": "SELECT order_id, customer_id, lower(status) AS status FROM read_csv('/data/orders.csv')",
    "delivered": "SELECT customer_id, COUNT(*) AS n FROM {{ ref('stg_orders') }} WHERE status = 'delivered' GROUP BY customer_id",
}
deps = {m: set(re.findall(r"ref\('([^']+)'\)", s)) for m, s in models.items()}
con = duckdb.connect()
for name in graphlib.TopologicalSorter(deps).static_order():
    sql = Template(models[name]).render(ref=lambda n: n)
    con.sql(f"CREATE TABLE {name} AS {sql}")
    print("built", name)
print(con.sql("SELECT * FROM delivered ORDER BY customer_id LIMIT 3").fetchall())
```
This is the heart of dbt: render, order, execute.

## challenge: easy
Given `sql`, extract the model names used in `ref()` calls into a sorted list `refs`.

### starter
```python
import re
sql = "select * from {{ ref('a') }} join {{ ref('b') }} using (id) join {{ ref('a') }} using (k)"
```

### hint
`sorted(set(re.findall(r"ref\('([^']+)'\)", sql)))`

### solution
```python
import re
sql = "select * from {{ ref('a') }} join {{ ref('b') }} using (id) join {{ ref('a') }} using (k)"
refs = sorted(set(re.findall(r"ref\('([^']+)'\)", sql)))
```

### check
```python
print(refs)
```

### explain
This is how dbt builds its dependency graph without executing anything.

## challenge: medium
Given the `deps` dict (model → set of upstream models), set `order` to a valid run order using `graphlib`, and `cyc` to True/False for whether adding `"a": {"c"}` creates a cycle (catch `graphlib.CycleError`).

### starter
```python
import graphlib
deps = {"c": {"b"}, "b": {"a"}, "a": set()}
```

### hint
`list(TopologicalSorter(deps).static_order())`; then try again on a modified copy and catch `CycleError`.

### solution
```python
import graphlib
deps = {"c": {"b"}, "b": {"a"}, "a": set()}
order = list(graphlib.TopologicalSorter(deps).static_order())
bad = dict(deps); bad["a"] = {"c"}
try:
    list(graphlib.TopologicalSorter(bad).static_order())
    cyc = False
except graphlib.CycleError:
    cyc = True
```

### check
```python
print(order, cyc)
```

### explain
dbt refuses to run a project with a circular `ref()` chain for exactly this reason.

## challenge: hard
Write a not-null **test** as SQL like dbt does: set `failing` to the number of rows in `/data/orders.csv` where `customer_id IS NULL` using DuckDB (a dbt test passes when this query returns 0 rows).

### hint
`SELECT COUNT(*) FROM read_csv(...) WHERE customer_id IS NULL`

### solution
```python
import duckdb
failing = duckdb.sql("SELECT COUNT(*) FROM read_csv('/data/orders.csv') WHERE customer_id IS NULL").fetchone()[0]
```

### check
```python
print(failing)
```

### explain
dbt tests are queries that select the *bad* rows; zero rows means pass.

## quiz
### What does `ref('x')` provide?
- [ ] A comment
- [x] The table name of model x and a dependency edge in the DAG
- [ ] A Python import
- [ ] A permission
> It resolves names and builds the lineage graph.

### Which materialization suits a huge append-only fact table?
- [ ] view
- [ ] ephemeral
- [x] incremental
- [ ] none
> Incremental processes only new rows each run.

## mistake: Hard-coding table names
Skipping `ref()` breaks lineage and environment switching. Always reference models with `ref` and raw tables with `source`.

## mistake: Everything as a table
Rebuilding large tables each run is slow and costly. Use views for light models and incremental for large ones.

## study
- Install dbt Core with the DuckDB adapter and build a three-model project on the sample CSVs.
- Add `unique` and `not_null` tests to your key columns.

## resources
- [dbt documentation](https://docs.getdbt.com/) — official
- [dbt Learn](https://learn.getdbt.com/) — free courses
