id: distributed
title: Distributed processing & shuffles
level: intermediate
summary: Simulate map, shuffle and reduce across partitions, and see why shuffles and skew dominate cost.
keywords: distributed mapreduce partition shuffle skew reduce group by hash partition cluster parallel

## explain
When data does not fit on one machine, we split it into **partitions** and process them in parallel on many workers.

### Narrow vs wide
- **Narrow** operations (filter, map) work on each partition independently: cheap.
- **Wide** operations (group by, join, distinct, sort) need rows with the same key on the same worker, so data must move across the network: a **shuffle**. Shuffles are the expensive part (network, disk, serialisation).

### How a group-by works
1. **Map/partial aggregate** in each partition.
2. **Shuffle**: send each key to the worker owning `hash(key) % n`.
3. **Reduce**: combine the partial results per key.

### Skew
If one key holds most of the rows (`customer = null`, a viral product), one worker gets most of the work while the others wait. Fixes: salting the key, filtering/handling hot keys separately, broadcast joins, or adaptive execution.

You will simulate this and measure skew.

## analogy
Counting votes: each polling station counts locally (map), then ballots-by-candidate counts are sent to one counting hall per candidate (shuffle), which sums them (reduce). One enormous station slows the whole count (skew).

## realWorld
Spark UI's "stage" boundaries are shuffles. Most Spark tuning is reducing shuffled data and balancing partitions.

## takeaways
- Narrow ops are local; wide ops shuffle data.
- Partial aggregation before the shuffle reduces data moved.
- Skewed keys cause stragglers; detect and mitigate them.
- Fewer, better-sized partitions beat many tiny ones.

## example: Map, shuffle, reduce
```python
from collections import defaultdict, Counter
partitions = [["a", "b", "a"], ["b", "c", "a"], ["a", "a", "c"]]

# map + local (partial) aggregation
partials = [Counter(p) for p in partitions]
print(partials)

# shuffle: route each key to a reducer by hash
N = 2
reducers = defaultdict(Counter)
for part in partials:
    for key, n in part.items():
        reducers[hash(key) % N][key] += n

# reduce: merge. (hash of str varies per run, so print merged result only)
final = Counter()
for r in reducers.values():
    final.update(r)
print(dict(sorted(final.items())))
```
Partial aggregation means each partition sends one count per key instead of one record per row.

## example: Measuring skew
```python
from collections import Counter
keys = ["hot"] * 90 + ["x", "y", "z", "w", "v", "u", "t", "s", "r", "q"]
N = 4
assign = lambda k: sum(map(ord, k)) % N      # stable stand-in for a hash
load = Counter(assign(k) for k in keys)
print(sorted(load.items()))
print("max/mean =", round(max(load.values()) / (len(keys) / N), 2))
```
One worker handles about 90% of the rows; the job runs at its speed no matter how many workers exist.

## example: Salting a hot key
```python
from collections import Counter
import random
random.seed(1)
keys = ["hot"] * 90 + ["x"] * 10
salted = [f"{k}#{random.randrange(4)}" if k == "hot" else k for k in keys]
partial = Counter(salted)
print(sorted(partial.items()))
# second stage: strip the salt and combine
final = Counter()
for k, n in partial.items():
    final[k.split("#")[0]] += n
print(dict(final))
```
Splitting the hot key into 4 sub-keys spreads its work across workers, then a cheap second aggregation merges them.

## challenge: easy
Count words across `partitions` using partial aggregation per partition and then merging. Set `totals` to a dict.

### starter
```python
partitions = [["x", "y", "x"], ["y", "y", "z"], ["x"]]
```

### hint
`Counter` per partition, then `sum(partials, Counter())`.

### solution
```python
from collections import Counter
partitions = [["x", "y", "x"], ["y", "y", "z"], ["x"]]
partials = [Counter(p) for p in partitions]
totals = dict(sum(partials, Counter()))
```

### check
```python
print(sorted(totals.items()))
```

### explain
Aggregations that are associative and commutative (sum, count, min, max) can be done in partial pieces; this is why they are cheap in distributed systems, while exact median is not.

## challenge: medium
Compute the **skew ratio** (largest partition size divided by average size, rounded to 2 decimals) for partition sizes `sizes`. Set `ratio`.

### starter
```python
sizes = [100, 120, 90, 1000, 110]
```

### hint
`max(sizes) / (sum(sizes) / len(sizes))`

### solution
```python
sizes = [100, 120, 90, 1000, 110]
ratio = round(max(sizes) / (sum(sizes) / len(sizes)), 2)
```

### check
```python
print(ratio)
```

### explain
A ratio near 1 is balanced; a ratio of 3.52 like this means one task takes about three and a half times the average and sets the job duration.

## quiz
### Which operation forces a shuffle?
- [ ] filter
- [ ] map
- [x] group by key / join
- [ ] select columns
> Rows with the same key must meet on one worker.

### What is data skew?
- [ ] Corrupted data
- [x] Uneven distribution of rows across keys/partitions
- [ ] Slow disks
- [ ] Too many columns
> One huge partition slows the whole stage.

## mistake: Too many tiny partitions
Scheduling overhead dominates. Aim for partitions of roughly 100-200 MB.

## mistake: Using exact distinct counts everywhere
Exact `COUNT(DISTINCT)` needs a full shuffle. Approximate (HyperLogLog) functions are far cheaper when estimates are enough.

## study
- Run a Spark or DuckDB job and look at its plan, finding the shuffle (exchange).
- Check how skewed your largest join key is: `SELECT key, COUNT(*) ... ORDER BY 2 DESC LIMIT 10`.

## resources
- [MapReduce paper (Google)](https://research.google/pubs/mapreduce-simplified-data-processing-on-large-clusters/) — the origin
- [Spark: RDD programming guide](https://spark.apache.org/docs/latest/rdd-programming-guide.html) — narrow/wide
