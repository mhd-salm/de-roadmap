id: p-quality-contracts
title: Project 6: Data quality and contracts framework
level: advanced
summary: Build a small library that validates rows against a contract, reports every violation with severity and checks freshness and volume.
keywords: project data quality contract validation schema constraints severity report freshness volume great expectations framework

## explain
**Goal:** a reusable validator you can point at any table, like a mini Great Expectations or dbt tests.

### Build it
1. **Contract format**: a dict or YAML with columns, types, nullability, allowed values, ranges, unique keys.
2. **Validator**: `validate(rows, contract)` returns **all** violations, not just the first, each with column, rule, row number or key, and value.
3. **Severity**: `error` blocks the pipeline, `warn` only reports.
4. **Dataset-level checks**: row count within range, freshness (newest timestamp within SLA), duplicate keys.
5. **Report**: a summary (pass/fail per rule, counts, examples) as text or JSON, plus an exit code for CI.
6. Add **tests** with a good dataset and a deliberately bad one.

### Deliverables
A package with `contract.yaml`, `validate.py`, tests, and a sample report committed to the README.

## analogy
A contract is a delivery checklist signed by the supplier and the shop: when a delivery breaks the checklist, it is rejected at the door with a written reason.

## realWorld
Producer teams change a column type and break twenty dashboards. A contract validated in CI and at ingestion stops it before it ships.

## takeaways
- Report all violations with context, not only the first.
- Separate blocking errors from warnings.
- Check the dataset as a whole: volume, freshness, uniqueness.
- Return a non-zero exit code so CI can gate on it.

## example: A tiny validator
```python
contract = {
    "columns": {
        "id": {"type": int, "nullable": False, "unique": True},
        "email": {"type": str, "nullable": False, "contains": "@"},
        "age": {"type": int, "nullable": True, "min": 0, "max": 120},
    }
}
def validate(rows, contract):
    out, seen = [], {}
    for i, row in enumerate(rows):
        for col, rule in contract["columns"].items():
            v = row.get(col)
            if v is None:
                if not rule.get("nullable", True): out.append((i, col, "null"))
                continue
            if not isinstance(v, rule["type"]): out.append((i, col, "type")); continue
            if "contains" in rule and rule["contains"] not in v: out.append((i, col, "format"))
            if "min" in rule and v < rule["min"]: out.append((i, col, "min"))
            if "max" in rule and v > rule["max"]: out.append((i, col, "max"))
            if rule.get("unique"):
                if (col, v) in seen: out.append((i, col, "duplicate"))
                seen[(col, v)] = i
    return out
rows = [{"id": 1, "email": "a@x.com", "age": 30}, {"id": 1, "email": "bad", "age": 200}, {"id": 3, "email": None, "age": None}]
print(validate(rows, contract))
```
Every violation is listed with its row, column and rule: a duplicate id, a bad email, an impossible age and a null email.

## example: Dataset-level checks and a report
```python
def dataset_checks(rows, min_rows, newest_hour, now_hour, sla_hours):
    return {
        "row_count": ("error", len(rows) >= min_rows),
        "freshness": ("error", now_hour - newest_hour <= sla_hours),
        "has_rows": ("warn", len(rows) > 0),
    }
res = dataset_checks([1, 2, 3], min_rows=5, newest_hour=20, now_hour=30, sla_hours=6)
failed_errors = [k for k, (sev, ok) in res.items() if sev == "error" and not ok]
print(res)
print("EXIT", 1 if failed_errors else 0, failed_errors)
```
Both blocking checks fail here, so the exit code is 1 and CI stops the pipeline.

## challenge: easy
Write `unique_violations(rows, col)` returning the sorted list of values of `col` that appear more than once. Set `r = unique_violations(rows, "id")`.

### starter
```python
rows = [{"id": 1}, {"id": 2}, {"id": 2}, {"id": 3}, {"id": 3}, {"id": 3}]
```

### hint
Use `Counter` and keep counts greater than 1.

### solution
```python
from collections import Counter
rows = [{"id": 1}, {"id": 2}, {"id": 2}, {"id": 3}, {"id": 3}, {"id": 3}]
def unique_violations(rows, col):
    c = Counter(r[col] for r in rows)
    return sorted(v for v, n in c.items() if n > 1)
r = unique_violations(rows, "id")
```

### check
```python
print(r)
```

### explain
This is dbt's `unique` test: it lists the offending values.

## challenge: medium
Write `summarize(results)` where `results` is a list of `(rule, severity, passed)`; return `{"errors": n, "warnings": n, "exit": 0 or 1}`, counting only **failed** rules, with exit 1 if any failed error exists. Set `r = summarize(sample)`.

### starter
```python
sample = [("unique id", "error", True), ("email format", "warn", False), ("min rows", "error", True), ("age range", "warn", False)]
```

### hint
Filter failed ones, then count by severity.

### solution
```python
sample = [("unique id", "error", True), ("email format", "warn", False), ("min rows", "error", True), ("age range", "warn", False)]
def summarize(results):
    failed = [(rule, sev) for rule, sev, ok in results if not ok]
    errors = sum(1 for _, sev in failed if sev == "error")
    warnings = sum(1 for _, sev in failed if sev == "warn")
    return {"errors": errors, "warnings": warnings, "exit": 1 if errors else 0}
r = summarize(sample)
```

### check
```python
print(r)
```

### explain
Warnings are reported but do not block, which keeps teams from muting the whole system.

## quiz
### Why report all violations instead of stopping at the first?
- [ ] It is faster
- [x] The fixer sees the full scope of the problem at once
- [ ] The framework requires it
- [ ] Rows are independent
> One pass, one complete report.

### What is the point of severity levels?
- [ ] Prettier reports
- [x] Only blocking problems stop the pipeline; others are tracked
- [ ] Faster tests
- [ ] Skipping tests
> Too many blocking rules get disabled.

## mistake: Failing on the first bad row
Producers fix one issue, rerun, and find the next. Collect everything.

## mistake: Everything is an error
Teams learn to ignore the alerts. Reserve errors for what must stop the line.

## study
- [ ] Define a contract for a real table (types, nullability, ranges, keys).
- [ ] Write the validator and return all violations.
- [ ] Add freshness and volume checks.
- [ ] Produce a JSON report and a CI exit code.
- [ ] Write tests with a good and a bad dataset.
- [ ] Compare your design to Great Expectations or Soda.

## resources
- [Great Expectations](https://docs.greatexpectations.io/) — open-source validation
- [Soda Core](https://docs.soda.io/soda-core/overview-main.html) — data quality checks
