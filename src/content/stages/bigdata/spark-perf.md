id: spark-perf
title: Spark performance tuning
level: advanced
summary: Model broadcast vs shuffle joins, partition sizing and salting with simple cost calculations.
keywords: spark tuning broadcast join shuffle partitions skew salting aqe cache repartition coalesce spill small files

## explain
Most Spark slowness comes from a few causes. Learn to spot them in the **Spark UI** (stages, tasks, shuffle read/write, spill, task time distribution).

1. **Shuffles**: reduce data before wide operations (filter and select early; aggregate before joining).
2. **Join strategy**: a **broadcast join** sends a small table to every executor so the big table is **not shuffled**. Spark broadcasts automatically below `spark.sql.autoBroadcastJoinThreshold` (default 10 MB), or you can hint it. Otherwise a **sort-merge join** shuffles both sides.
3. **Partitions**: target roughly 100-200 MB per partition. Too few = underused cores and memory pressure/spill; too many = scheduling overhead. `repartition(n)` shuffles; `coalesce(n)` only reduces without a full shuffle.
4. **Skew**: one huge key makes one straggler task. Fix with **adaptive query execution (AQE)** skew-join handling, **salting**, or isolating hot keys.
5. **File layout**: avoid thousands of tiny files; use Parquet with pushdown.
6. **Caching**: `cache()` only helps when a DataFrame is reused several times and fits.
7. **Avoid Python UDFs**; use built-in functions or pandas UDFs.

Here you model the costs with plain Python to build intuition.

## analogy
A broadcast join is photocopying the small phone book for every clerk; a shuffle join is making every clerk send their records across the building to be matched.

## realWorld
Changing a join of a 2 TB fact with a 5 MB dimension to a broadcast join often turns a 40-minute job into 5.

## takeaways
- Broadcast small tables; avoid shuffling the big one.
- Size partitions at about 100-200 MB.
- Detect skew from task time distribution; salt or use AQE.
- Fix file layout and use built-ins before adding hardware.

## example: Shuffle vs broadcast cost
```python
def join_cost(big_mb, small_mb, executors, broadcast):
    if broadcast:
        return small_mb * executors                 # copy small table to each executor
    return big_mb + small_mb                         # shuffle both sides across the network

big, small, ex = 500_000, 8, 50                      # 500 GB fact, 8 MB dimension
print(join_cost(big, small, ex, broadcast=False))
print(join_cost(big, small, ex, broadcast=True))
```
Moving 400 MB beats moving 500 GB by three orders of magnitude.

## example: Choosing the partition count
```python
import math
def partitions(data_gb, target_mb=128, cores=64):
    n = math.ceil(data_gb * 1024 / target_mb)
    return max(n, cores)           # at least one task per core
for gb in (1, 50, 1000):
    print(gb, partitions(gb))
```
50 GB at 128 MB per partition is 400 partitions; 1 GB would give only 8 tasks, so it is rounded up to use all cores.

## example: Salting a skewed join key
```python
import random
random.seed(7)
rows = [("hot", i) for i in range(1000)] + [(f"k{i}", i) for i in range(50)]
SALTS = 8
salted = [(f"{k}#{random.randrange(SALTS)}" if k == "hot" else k, v) for k, v in rows]
from collections import Counter
before = Counter(k for k, _ in rows).most_common(1)[0][1]
after = Counter(k for k, _ in salted).most_common(1)[0][1]
print(before, after)
```
The biggest key group drops from 1,000 rows to roughly 125 to 135, so work spreads across tasks. The small side must be replicated once per salt value.

## challenge: easy
Compute `n` = number of partitions for 20 GB at 128 MB each (rounded up).

### hint
`math.ceil(20 * 1024 / 128)`

### solution
```python
import math
n = math.ceil(20 * 1024 / 128)
```

### check
```python
print(n)
```

### explain
160 partitions of 128 MB is a sensible starting point for 20 GB.

## challenge: medium
Given per-task durations `times` (seconds) for a stage, compute `skew` = max / median rounded to 2 decimals, and `wasted` = how many seconds the stage waits after the median task finished (max minus median).

### starter
```python
import statistics
times = [30, 28, 35, 31, 29, 33, 240, 27]
```

### hint
`statistics.median(times)`

### solution
```python
import statistics
times = [30, 28, 35, 31, 29, 33, 240, 27]
med = statistics.median(times)
skew = round(max(times) / med, 2)
wasted = max(times) - med
```

### check
```python
print(skew, wasted)
```

### explain
One 240-second straggler makes an otherwise 30-second stage take four minutes.

## quiz
### When does a broadcast join help most?
- [ ] Both tables are huge
- [x] One side is small enough to copy to every executor
- [ ] Never
- [ ] Only for left joins
> It avoids shuffling the large table.

### repartition vs coalesce?
- [ ] They are identical
- [x] repartition does a full shuffle to any count; coalesce only reduces partitions without a full shuffle
- [ ] coalesce increases partitions
- [ ] repartition never shuffles
> Use coalesce to reduce output files cheaply.

## mistake: Caching everything
Caches fill memory and cause spills. Cache only reused, reasonably small data.

## mistake: Tuning blindly
Read the Spark UI to find the slow stage first.

## study
- Run a join in local PySpark and compare `explain()` with and without `broadcast()`.
- Find a skewed key in your data with `groupBy(key).count().orderBy(desc("count"))`.

## resources
- [Spark performance tuning guide](https://spark.apache.org/docs/latest/sql-performance-tuning.html) — official
- [Spark web UI guide](https://spark.apache.org/docs/latest/web-ui.html) — official
