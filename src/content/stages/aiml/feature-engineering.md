id: feature-engineering
title: Feature engineering & feature stores
level: intermediate
summary: Build window features and join them point-in-time correct so training data matches what was known at prediction time.
keywords: feature store feast point in time join asof training serving skew window aggregation online offline pandas merge_asof

## explain
**Features** are the computed inputs a model uses: "orders in the last 7 days", "average basket size". A **feature store** (Feast, Tecton, Databricks/Vertex feature stores) gives you:
- one **definition** per feature, reused for training and serving,
- an **offline store** (warehouse or lake) to build training sets,
- an **online store** (Redis, DynamoDB) for low-latency lookups,
- **point-in-time joins**.

### Point-in-time correctness
To train on an event at time `t` you may only use feature values with timestamp `<= t`. Joining the latest value regardless of time leaks the future. `pandas.merge_asof` and SQL `ASOF JOIN` do this correctly: for each label row, take the most recent feature row at or before it.

### Training/serving skew
If training computes a feature in SQL and serving recomputes it in a service with a slightly different rule, the model sees different inputs in production. One shared definition avoids skew.

## analogy
Reconstructing what a doctor knew on March 3rd means using only the lab results back then, not the ones that came back in April.

## realWorld
A fraud model trained with each transaction joined to the customer's current "chargeback count" looked superb: today's count includes the chargeback caused by that very transaction. Rebuilding the training set with point-in-time joins lowered offline accuracy and raised real accuracy.

## takeaways
- Define each feature once for training and serving.
- Join features as of the label timestamp, never "latest".
- Offline store for training, online store for serving.
- Check training/serving skew explicitly.

## example: Rolling 7-day count feature
```python
import pandas as pd
orders = pd.DataFrame({
    "user": ["a", "a", "a", "b"],
    "ts": pd.to_datetime(["2024-05-01", "2024-05-03", "2024-05-12", "2024-05-02"]),
}).sort_values("ts")
orders["n"] = 1
feat = (orders.set_index("ts").groupby("user")["n"].rolling("7D").sum().reset_index())
print(feat)
```
The rolling window ends at each row's own timestamp, so every value uses only past and current data.

## example: Point-in-time join with merge_asof
```python
import pandas as pd
labels = pd.DataFrame({"user": ["a", "a"], "ts": pd.to_datetime(["2024-05-05", "2024-05-20"]), "churned": [0, 1]})
feats = pd.DataFrame({"user": ["a", "a", "a"],
                      "ts": pd.to_datetime(["2024-05-01", "2024-05-10", "2024-05-25"]),
                      "orders_30d": [2, 5, 9]})
out = pd.merge_asof(labels.sort_values("ts"), feats.sort_values("ts"), on="ts", by="user")
print(out)
```
The 5 May label gets the value from 1 May (2), the 20 May label gets 10 May (5). The 25 May value (9) is never used because it is in their future.

## example: Spot training/serving skew
```python
def train_feature(rows):
    return sum(rows) / len(rows)
def serve_feature(rows):
    return sum(rows) / max(len(rows), 1) if rows else 0
sample = [[2, 4], [5]]
print([train_feature(r) for r in sample], [serve_feature(r) for r in sample])
print(train_feature([2, 4]) == serve_feature([2, 4]))
```
Test both code paths on the same inputs, including edge cases like empty lists, which only one of them handles.

## challenge: easy
Using `merge_asof`, join each label to the latest feature at or before it. Set `joined` = the list of `score` values in label order.

### starter
```python
import pandas as pd
labels = pd.DataFrame({"ts": pd.to_datetime(["2024-01-05", "2024-01-15"])})
feats = pd.DataFrame({"ts": pd.to_datetime(["2024-01-01", "2024-01-10", "2024-01-20"]), "score": [1, 2, 3]})
```

### hint
`pd.merge_asof(labels, feats, on="ts")`; both frames must be sorted by `ts`.

### solution
```python
import pandas as pd
labels = pd.DataFrame({"ts": pd.to_datetime(["2024-01-05", "2024-01-15"])})
feats = pd.DataFrame({"ts": pd.to_datetime(["2024-01-01", "2024-01-10", "2024-01-20"]), "score": [1, 2, 3]})
joined = pd.merge_asof(labels, feats, on="ts")["score"].tolist()
```

### check
```python
print(joined)
```

### explain
The 20 January feature is ignored because no label occurs after it.

## challenge: medium
Write `leaky_vs_correct(labels, feats)` in plain Python that returns `(leaky, correct)`: for each label time the **latest overall** feature value, and the latest value with `t <= label_time`. Set `r` for the sample data.

### starter
```python
labels = [5, 15]
feats = [(1, "a"), (10, "b"), (20, "c")]   # (time, value)
```

### hint
For correct, filter `t <= label` then take the max by time.

### solution
```python
labels = [5, 15]
feats = [(1, "a"), (10, "b"), (20, "c")]
def leaky_vs_correct(labels, feats):
    latest = max(feats)[1]
    leaky = [latest for _ in labels]
    correct = [max(f for f in feats if f[0] <= L)[1] for L in labels]
    return leaky, correct
r = leaky_vs_correct(labels, feats)
```

### check
```python
print(r)
```

### explain
The leaky version uses "c" for both labels even though it did not exist yet.

## quiz
### What does a point-in-time join guarantee?
- [ ] The fastest join
- [x] Each training row only sees feature values known at its timestamp
- [ ] No nulls
- [ ] Unique keys
> It prevents using future information.

### What is training/serving skew?
- [ ] Imbalanced classes
- [x] Features computed differently in training and in production
- [ ] A slow query
- [ ] A bad split
> Shared definitions remove it.

## mistake: Joining the latest feature value to historic labels
This leaks the future. Use an as-of join on the label timestamp.

## mistake: Re-implementing features in the serving code
Two implementations drift apart. Compute once and serve from the feature store.

## study
- Rewrite one feature as a window over time and join it as-of to labels.
- Read the Feast "point-in-time join" explanation.

## resources
- [Feast documentation](https://docs.feast.dev/) — open-source feature store
- [pandas merge_asof](https://pandas.pydata.org/docs/reference/api/pandas.merge_asof.html) — official
