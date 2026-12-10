id: ingestion-tools
title: Ingestion tools: schema inference & normalisation
level: tool
summary: Build the heart of tools like dlt, Airbyte and Fivetran: infer a schema from JSON, flatten nested data and evolve tables.
keywords: ingestion dlt airbyte fivetran meltano connector schema inference normalise flatten nested json evolution

## explain
Hand-writing extraction code for every source does not scale. **Ingestion tools** provide connectors and handle the repetitive parts:

- **Managed ELT** (Fivetran, Airbyte Cloud, Stitch): hundreds of prebuilt connectors, scheduling, schema handling, loading into your warehouse.
- **Open-source / code-first** (Airbyte OSS, Meltano, **dlt**): you run or extend connectors yourself; dlt is a Python library: yield dicts, and it infers the schema, creates tables, normalises nested JSON into child tables and evolves schemas automatically.
- **Streaming ingestion**: Kafka Connect, Debezium, cloud-native services.

What they all do: **extract** (auth, pagination, rate limits, incremental state), **normalise** (types, flatten nested objects and arrays), **load** (create/alter tables, merge/append/replace), and track **state**.

Decide with: connector availability, volume and cost (per-row pricing can explode), control and customisation, compliance, and team skills.

You will implement the core mechanics: schema inference, flattening and schema evolution.

## analogy
A universal power adapter: whatever the shape of the source plug, the tool presents a standard connection to your warehouse.

## realWorld
A team loads Stripe, HubSpot and an internal API into BigQuery with Airbyte, and writes one custom dlt pipeline for an unsupported partner API.

## takeaways
- Use tools for commodity connectors; write code for unique sources.
- Core job: extract, normalise (types and nesting), load, track state.
- Schema evolution handling prevents silent breakages.
- Watch the cost model of managed tools.

## example: Infer types from records
```python
records = [{"id": 1, "name": "Ann", "score": 3.5}, {"id": 2, "name": "Bo", "score": 4}, {"id": 3, "name": None, "extra": True}]
def infer(records):
    schema = {}
    for r in records:
        for k, v in r.items():
            t = {bool: "bool", int: "bigint", float: "double", str: "text"}.get(type(v))
            if t is None:
                continue
            if k in schema and schema[k] != t:
                t = "double" if {schema[k], t} == {"bigint", "double"} else "text"
            schema[k] = t
    return schema
print(infer(records))
```
Mixed int and float widen to `double`; unseen columns appear automatically (schema evolution).

## example: Flatten nested JSON into parent and child tables
```python
orders = [{"id": 1, "customer": {"name": "Ann", "city": "Paris"}, "items": [{"sku": "A", "qty": 2}, {"sku": "B", "qty": 1}]}]
parents, children = [], []
for o in orders:
    parents.append({"id": o["id"], "customer__name": o["customer"]["name"], "customer__city": o["customer"]["city"]})
    for i, item in enumerate(o["items"]):
        children.append({"_parent_id": o["id"], "_idx": i, **item})
print(parents)
print(children)
```
Nested objects become prefixed columns; arrays become a child table linked by the parent key: exactly what dlt and Airbyte normalisation do.

## example: Generating the ALTER for new columns
```python
existing = {"id": "bigint", "name": "text"}
incoming = {"id": "bigint", "name": "text", "score": "double", "vip": "bool"}
alters = [f"ALTER TABLE t ADD COLUMN {c} {t}" for c, t in incoming.items() if c not in existing]
print(alters)
```
New fields are added instead of failing the load: convenient, but confirm that columns appearing unexpectedly are intended (see data contracts).

## challenge: easy
Write `flatten(d, prefix="")` that flattens nested dicts with `__` as the separator. Set `flat = flatten({"a": 1, "b": {"c": 2, "d": {"e": 3}}})`.

### starter
```python
def flatten(d, prefix=""):
    ...
```

### hint
Recurse when a value is a dict; otherwise store with the prefixed key.

### solution
```python
def flatten(d, prefix=""):
    out = {}
    for k, v in d.items():
        key = f"{prefix}{k}"
        if isinstance(v, dict):
            out.update(flatten(v, key + "__"))
        else:
            out[key] = v
    return out
flat = flatten({"a": 1, "b": {"c": 2, "d": {"e": 3}}})
```

### check
```python
print(flat)
```

### explain
This is the normalisation step that makes nested JSON queryable with plain SQL.

## challenge: medium
Compute `new_cols`: the sorted list of keys appearing in `batch` that are not in `known` (schema evolution detection).

### starter
```python
known = {"id", "name"}
batch = [{"id": 1, "name": "a", "tier": "gold"}, {"id": 2, "country": "FR"}]
```

### hint
Union of all keys minus known.

### solution
```python
known = {"id", "name"}
batch = [{"id": 1, "name": "a", "tier": "gold"}, {"id": 2, "country": "FR"}]
new_cols = sorted({k for r in batch for k in r} - known)
```

### check
```python
print(new_cols)
```

### explain
Alerting on new columns catches upstream changes early.

## quiz
### What does normalisation do to nested arrays?
- [ ] Drops them
- [x] Moves them into child tables linked to the parent
- [ ] Joins them into one string always
- [ ] Encrypts them
> Relational tables cannot store arrays of objects directly.

### When should you write your own connector?
- [ ] Always
- [x] When no maintained connector exists or it cannot meet your needs
- [ ] Never
- [ ] Only for SQL
> Maintaining connectors is costly; reuse where possible.

## mistake: Per-row pricing surprises
Full refreshes of large tables become expensive. Use incremental sync and estimate cost.

## mistake: Auto-evolving schemas without review
A producer typo creates junk columns. Alert and review new fields.

## study
- Build a small `dlt` pipeline locally from a public API into DuckDB.
- Compare the Fivetran and Airbyte pricing models for your volume.

## resources
- [dlt documentation](https://dlthub.com/docs/intro) — Python ingestion library
- [Airbyte documentation](https://docs.airbyte.com/) — connectors and concepts
