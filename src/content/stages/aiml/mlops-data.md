id: mlops-data
title: Data drift, monitoring & versioning
level: advanced
summary: Compute the Population Stability Index to detect drift, version datasets by content hash and set alert thresholds.
keywords: drift data drift concept drift psi population stability index monitoring mlflow dvc versioning retraining alert

## explain
After deployment a model faces data that changes.

- **Data drift**: the distribution of an input feature shifts (new customer segment, a sensor recalibrated, an upstream bug).
- **Concept drift**: the link between features and label changes (customers behave differently after a price change).
- **Population Stability Index (PSI)**: bucket the feature, compare the share in each bucket between a baseline (training) and live data:
  `PSI = sum((live_i - base_i) * ln(live_i / base_i))`. A common rule of thumb: below 0.1 stable, 0.1 to 0.25 moderate shift, above 0.25 major shift. Treat these as starting points and tune them per feature.
- **Pipeline monitoring**: null rates, new category values, range violations and freshness, as for any dataset.
- **Versioning**: record which dataset, code and parameters produced each model (MLflow, DVC, lakeFS, table-format snapshots). A **content hash** of the training data makes it verifiable.
- **Retraining triggers**: schedule, drift threshold, or a drop in a labelled quality metric once labels arrive.

## analogy
A thermostat tuned in summer drifts out of tune in winter. Monitoring is the thermometer that tells you the room no longer looks like the room you calibrated for.

## realWorld
A pricing model started producing odd quotes. The PSI of the `distance_km` feature jumped to 0.4 after an upstream change started sending metres instead of kilometres. The alert pointed at the feature, and the fix was a unit conversion, not retraining.

## takeaways
- Monitor input distributions, not only model accuracy (labels arrive late).
- PSI compares bucket shares between baseline and live data.
- Version data, code and parameters together.
- Alert on thresholds and investigate upstream changes first.

## example: PSI between two samples
```python
import math
def psi(base, live, edges):
    def shares(xs):
        counts = [0] * (len(edges) + 1)
        for x in xs:
            counts[sum(x > e for e in edges)] += 1
        return [max(c / len(xs), 1e-4) for c in counts]
    b, l = shares(base), shares(live)
    return round(sum((lv - bv) * math.log(lv / bv) for bv, lv in zip(b, l)), 3)
base = [10, 12, 14, 15, 16, 18, 20, 22, 25, 30]
same = [11, 13, 15, 15, 17, 19, 21, 23, 24, 29]
shifted = [30, 32, 35, 36, 38, 40, 42, 45, 50, 55]
edges = [15, 20, 25]
print(psi(base, same, edges), psi(base, shifted, edges))
```
The similar sample scores about 0.08 (below 0.1, so stable); the shifted one scores over 9, far above the 0.25 "major shift" rule of thumb. The small floor (1e-4) avoids dividing by zero for empty buckets.

## example: Dataset fingerprint
```python
import hashlib, json
def fingerprint(rows):
    canon = json.dumps(sorted(rows, key=lambda r: json.dumps(r, sort_keys=True)), sort_keys=True)
    return hashlib.sha256(canon.encode()).hexdigest()[:12]
a = [{"id": 1, "x": 2.0}, {"id": 2, "x": 3.0}]
b = [{"id": 2, "x": 3.0}, {"id": 1, "x": 2.0}]
c = [{"id": 1, "x": 2.0}, {"id": 2, "x": 3.5}]
print(fingerprint(a) == fingerprint(b), fingerprint(a) == fingerprint(c))
```
Row order does not change the fingerprint but a changed value does, so you can prove which data trained a model.

## example: Monitoring checks with thresholds
```python
def check_feature(name, live, null_max=0.05, lo=0, hi=100):
    nulls = sum(v is None for v in live) / len(live)
    vals = [v for v in live if v is not None]
    problems = []
    if nulls > null_max: problems.append(f"{name}: null rate {nulls:.0%}")
    if vals and (min(vals) < lo or max(vals) > hi): problems.append(f"{name}: out of range")
    return problems
print(check_feature("age", [30, None, 41, 150, None]))
print(check_feature("age", [30, 41, 25]))
```
Cheap rules catch most upstream breakages before a drift statistic does.

## challenge: easy
Compute `psi_value` between two bucket-share lists, `base = [0.5, 0.3, 0.2]` and `live = [0.4, 0.3, 0.3]`, rounded to 4 decimals.

### hint
`sum((l - b) * math.log(l / b))` over paired buckets.

### solution
```python
import math
base = [0.5, 0.3, 0.2]
live = [0.4, 0.3, 0.3]
psi_value = round(sum((l - b) * math.log(l / b) for b, l in zip(base, live)), 4)
```

### check
```python
print(psi_value)
```

### explain
About 0.0629: below 0.1, so "stable".

## challenge: medium
Write `status(psi)` returning `"stable"` below 0.1, `"moderate"` from 0.1 up to 0.25, otherwise `"major"`. Set `r = [status(x) for x in (0.02, 0.1, 0.18, 0.25, 0.6)]`.

### hint
Check the thresholds in order with `if / elif / else`.

### solution
```python
def status(psi):
    if psi < 0.1: return "stable"
    if psi < 0.25: return "moderate"
    return "major"
r = [status(x) for x in (0.02, 0.1, 0.18, 0.25, 0.6)]
```

### check
```python
print(r)
```

### explain
Boundaries matter: 0.1 is already "moderate", and 0.25 counts as "major" under this rule.

## quiz
### Why monitor input distributions instead of waiting for accuracy?
- [ ] Inputs are cheaper to store
- [x] True labels often arrive late, but inputs are available immediately
- [ ] Accuracy is meaningless
- [ ] Models never drift
> Input drift is an early warning.

### What does a PSI above 0.25 usually indicate?
- [ ] A healthy feature
- [x] A major distribution shift worth investigating
- [ ] A schema change only
- [ ] A bug in PSI
> Check upstream changes first.

## mistake: Retraining automatically on every drift alert
The drift might be an upstream bug, and retraining would bake it in. Investigate before retraining.

## mistake: Not recording which data trained a model
You cannot reproduce or audit it. Store a dataset version or hash with each model.

## study
- Compute PSI for one feature across two months of a dataset you have.
- Log a model run with dataset hash and parameters in MLflow.

## resources
- [MLflow documentation](https://mlflow.org/docs/latest/) — tracking and registry
- [DVC documentation](https://dvc.org/doc) — data version control
