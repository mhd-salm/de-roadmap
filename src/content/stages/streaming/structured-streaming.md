id: structured-streaming
title: Spark Structured Streaming
level: tool
summary: Understand micro-batches, triggers, checkpoints and stateful aggregation by simulating an unbounded table.
keywords: structured streaming spark micro batch trigger checkpoint output mode append update complete watermark foreachBatch delta

## explain
**Structured Streaming** treats a stream as an **unbounded table** that grows as data arrives. You write the same DataFrame/SQL code as batch; Spark runs it **incrementally** in **micro-batches**: every trigger it reads new data from the source, updates results, writes output, and records progress in a **checkpoint** directory.

```python
stream = (spark.readStream.format("kafka") ...load()
  .withWatermark("event_time", "10 minutes")
  .groupBy(window("event_time", "5 minutes"), "country").count())
stream.writeStream.outputMode("update").option("checkpointLocation", "/chk/orders") \
      .format("delta").start("/tables/orders_5min")
```

- **Triggers**: process as fast as possible, fixed interval, or `availableNow` (process everything then stop: batch-like, popular for scheduled jobs).
- **Output modes**: **append** (only finalised rows), **update** (changed rows), **complete** (entire result table).
- **Checkpoint**: stores source offsets and state; restart resumes where it left off, giving exactly-once with idempotent/transactional sinks such as Delta.
- **Watermarks** bound state for windows and late data.
- `foreachBatch` lets you run arbitrary batch logic (e.g. MERGE into a table) per micro-batch.

Spark cannot run here, so you will simulate micro-batches over an arriving stream with checkpointed offsets.

## analogy
A conveyor belt checked every few seconds: each check you take the new items, update your tally, and write down the last item number you handled so you can resume after a break.

## realWorld
Ingest Kafka events into a bronze Delta table continuously, then aggregate with the same engine for dashboards.

## takeaways
- Streams are unbounded tables processed in micro-batches.
- Checkpoints record offsets and state for recovery.
- Choose output mode and trigger deliberately.
- `availableNow` gives incremental batch behaviour.

## example: Micro-batches with a checkpoint
```python
source = list(range(1, 11))          # events 1..10 arrive over time
checkpoint = {"offset": 0}
total = {"sum": 0}

def run_batch(max_new=4):
    new = source[checkpoint["offset"]: checkpoint["offset"] + max_new]
    if not new:
        return None
    total["sum"] += sum(new)                         # update state
    checkpoint["offset"] += len(new)                 # commit progress after output
    return new

while True:
    batch = run_batch()
    if batch is None:
        break
    print("batch", batch, "running sum", total["sum"])
```
Each trigger reads only data not yet processed; the checkpoint holds the offset.

## example: Output modes
```python
counts = {}
batches = [["a", "b", "a"], ["b", "c"], ["a"]]
for i, batch in enumerate(batches, 1):
    changed = set()
    for k in batch:
        counts[k] = counts.get(k, 0) + 1
        changed.add(k)
    print(f"batch {i}  update={ {k: counts[k] for k in sorted(changed)} }  complete={dict(sorted(counts.items()))}")
```
**Update** emits only changed keys; **complete** emits the whole result table every time.

## example: Restart from the checkpoint
```python
source = list(range(1, 9))
ckpt = {"offset": 0}
processed = []
def run(limit, crash_after=None):
    n = 0
    while ckpt["offset"] < len(source) and n < limit:
        item = source[ckpt["offset"]]
        processed.append(item)
        if crash_after == item:
            return "crashed"
        ckpt["offset"] += 1
        n += 1
    return "stopped"
print(run(10, crash_after=4))     # crash while handling 4 (offset not yet committed)
print(run(10))
print(processed)
```
After the crash, 4 is processed again (at-least-once). With an idempotent sink the duplicate is harmless, which is why sinks like Delta (with transactional commits) matter.

## challenge: easy
Process `source` in micro-batches of 3 and set `batches` to the list of batches.

### starter
```python
source = list(range(1, 9))
```

### hint
Slice with step 3.

### solution
```python
source = list(range(1, 9))
batches = [source[i:i + 3] for i in range(0, len(source), 3)]
```

### check
```python
print(batches)
```

### explain
Each micro-batch is a small batch job over newly arrived data.

## challenge: medium
Maintain a running count per key across `batches` and set `final` to the complete result dict (sorted by key).

### starter
```python
batches = [["x", "y"], ["x"], ["z", "x", "y"]]
```

### hint
Update a dict batch by batch.

### solution
```python
batches = [["x", "y"], ["x"], ["z", "x", "y"]]
counts = {}
for b in batches:
    for k in b:
        counts[k] = counts.get(k, 0) + 1
final = dict(sorted(counts.items()))
```

### check
```python
print(final)
```

### explain
The state carries across batches, which is what the checkpoint persists.

## quiz
### What does the checkpoint store?
- [ ] The output table
- [x] Source offsets (and state) so the query can resume
- [ ] The job code
- [ ] Logs only
> Recovery restarts from the saved progress.

### Which trigger runs all available data then stops?
- [ ] ProcessingTime
- [x] availableNow
- [ ] continuous
- [ ] once forever
> Handy for scheduled incremental jobs.

## mistake: Sharing a checkpoint location between queries
It corrupts state. Use one checkpoint directory per query.

## mistake: No watermark on windowed aggregations
State grows without bound. Set a watermark.

## study
- Run a local PySpark streaming word count from a folder source.
- Try `trigger(availableNow=True)` into a Delta table.

## resources
- [Structured Streaming programming guide](https://spark.apache.org/docs/latest/streaming/index.html) — official
- [Delta Lake streaming](https://docs.delta.io/latest/delta-streaming.html) — official
