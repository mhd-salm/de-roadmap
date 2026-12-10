id: cap-spec
title: Step 1: Spec and architecture
level: beginner
summary: Write the project spec as data: requirements, grain, SLAs and a layered architecture, then check it for completeness and estimate cost.
keywords: capstone spec requirements architecture grain sla freshness diagram cost estimate definition of done design doc

## explain
Pick a dataset you care about (public transport, weather, a game API, GitHub events) and write a one-page spec before any code.

### What the spec must answer
1. **Problem and consumers**: who uses the data, and which decisions does it support?
2. **Sources and volume**: what, how often, how big (rows per day, MB per day)?
3. **Freshness SLA**: how stale may the final table be (15 minutes, 24 hours)?
4. **Grain** of each table: "one row per order line per day" in a sentence, with its **primary key**.
5. **Layers**: raw (as received), clean (typed, deduplicated), marts (business-ready).
6. **Quality rules** and who gets alerted.
7. **Cost**: a monthly estimate for storage, compute and orchestration.
8. **Definition of done**: a checklist you can tick.

The code in this lesson turns the spec into a dictionary and **validates it**, so a missing section fails loudly, the same habit you apply to data.

The recommended capstone: a **batch ELT pipeline** (public API or CSV, to Parquet, to a star schema with dbt or SQL, with tests, scheduled and documented). Stretch goals: add a streaming path, an AI/RAG ingestion piece, or Terraform for the infrastructure.

## analogy
An architect's blueprint comes before the bricks. Changing a line on paper costs nothing; changing a wall costs weeks.

## realWorld
Hiring managers read your README first. A clear spec with trade-offs ("batch because the SLA is 24 hours; DuckDB because the data is 2 GB") shows judgement, which is what they hire for.

## takeaways
- Write the spec first: consumers, SLA, grain, layers, cost, done.
- State the grain and primary key of every table in one sentence.
- Choose tools to fit volume and SLA, then justify them.
- Validate the spec like you validate data.

## example: A spec as validated data
```python
REQUIRED = ["problem", "consumers", "sources", "sla_hours", "tables", "quality_rules", "monthly_cost_usd", "done"]
spec = {
    "problem": "Which bus routes are late, and when?",
    "consumers": ["city analysts"],
    "sources": [{"name": "transit_api", "rows_per_day": 200_000}],
    "sla_hours": 24,
    "tables": {"fct_arrivals": {"grain": "one row per vehicle arrival", "pk": ["arrival_id"]}},
    "quality_rules": ["arrival_id unique", "delay_seconds not null"],
    "monthly_cost_usd": 3,
    "done": ["tests pass in CI", "README with diagram"],
}
missing = [k for k in REQUIRED if k not in spec]
print("missing:", missing)
```
An empty `missing` list means every required section is present.

## example: Back-of-envelope volume and cost
```python
rows_per_day, bytes_per_row = 200_000, 150
raw_gb_month = rows_per_day * bytes_per_row * 30 / 1e9
parquet_gb_month = raw_gb_month * 0.25      # columnar compression, an illustrative ratio
storage_usd = parquet_gb_month * 0.023       # illustrative object-storage price per GB-month
print(round(raw_gb_month, 2), round(parquet_gb_month, 2), round(storage_usd, 4))
```
Roughly 0.9 GB of raw data a month is tiny, so a single-node engine like DuckDB is a sensible choice; the estimate backs the decision.

## example: The layered architecture as a dependency graph
```python
from graphlib import TopologicalSorter
graph = {
    "raw.arrivals": [],
    "clean.arrivals": ["raw.arrivals"],
    "dim_route": ["clean.arrivals"],
    "fct_arrivals": ["clean.arrivals", "dim_route"],
    "mart.route_delay_daily": ["fct_arrivals"],
}
print(list(TopologicalSorter(graph).static_order()))
```
The sorted order is the build order your orchestrator will follow in step 3.

## challenge: easy
Set `ok` to `True` if every table in `tables` has both a `grain` and a `pk`, otherwise `False`.

### starter
```python
tables = {
    "fct_sales": {"grain": "one row per sale line", "pk": ["sale_id", "line_no"]},
    "dim_store": {"grain": "one row per store"},
}
```

### hint
`all("grain" in t and "pk" in t for t in tables.values())`

### solution
```python
tables = {
    "fct_sales": {"grain": "one row per sale line", "pk": ["sale_id", "line_no"]},
    "dim_store": {"grain": "one row per store"},
}
ok = all("grain" in t and "pk" in t for t in tables.values())
```

### check
```python
print(ok)
```

### explain
`dim_store` has no key, so the spec is incomplete and the check correctly returns False.

## challenge: medium
Write `monthly_cost(rows_per_day, bytes_per_row, compression=0.25, price_gb=0.023)` returning storage cost in USD rounded to 4 decimals for 30 days of data. Set `r = [monthly_cost(1_000_000, 200), monthly_cost(10_000, 100)]`.

### hint
GB = rows * bytes * 30 / 1e9, then multiply by compression and price.

### solution
```python
def monthly_cost(rows_per_day, bytes_per_row, compression=0.25, price_gb=0.023):
    gb = rows_per_day * bytes_per_row * 30 / 1e9
    return round(gb * compression * price_gb, 4)
r = [monthly_cost(1_000_000, 200), monthly_cost(10_000, 100)]
```

### check
```python
print(r)
```

### explain
Storage is rarely the big cost; compute and data scanned usually dominate. The point is to estimate before building.

## quiz
### What belongs in a table's grain statement?
- [ ] The tool that loads it
- [x] What one row represents, in one sentence, plus its primary key
- [ ] The column names
- [ ] The owner's email
> Everything else depends on the grain.

### Why write a freshness SLA?
- [ ] To impress reviewers
- [x] It decides batch vs streaming and how you monitor
- [ ] It sets the storage format
- [ ] It names the BI tool
> A 24-hour SLA rarely needs streaming.

## mistake: Starting with tools
"I will use Kafka and Spark" before knowing volume or SLA leads to over-engineering. Write requirements first.

## mistake: No definition of done
Projects drift forever. Write the checklist (tests, CI, README, diagram, runbook) in the spec.

## study
- Write your own spec dictionary and run the validation on it.
- Draw the architecture diagram (Excalidraw or draw.io) and put it in the README.

## resources
- [Design docs at Google](https://www.industrialempathy.com/posts/design-docs-at-google/) — how to write them
- [DataTalksClub Data Engineering Zoomcamp](https://github.com/DataTalksClub/data-engineering-zoomcamp) — a full example project
