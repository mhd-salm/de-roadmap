id: p-lake-incremental
title: Project 4: Incremental lake loads
level: intermediate
summary: Load only new and changed rows with a watermark, handle late data and compact small files.
keywords: project lake parquet incremental watermark late data compaction small files partition upsert updated_at

## explain
**Goal:** a lake table that grows daily without reprocessing history.

### Build it
1. Land source extracts as **date-partitioned Parquet** (`dt=2024-05-01/part-0.parquet`).
2. Keep a **watermark** (the largest `updated_at` already loaded) in a small state file.
3. Each run reads only rows with `updated_at > watermark`, then **upserts** by key into the current table.
4. Handle **late data**: re-read a small lookback window (for example the last 3 days) so late arrivals are caught. Idempotent upserts make the overlap harmless.
5. **Compact** small files: merge many tiny files into files near a target size (128 to 512 MB in real life).
6. Add a **row-count reconciliation** between source and lake.

### Deliverables
`incremental.py`, a state file, a compaction job, a README that explains the lookback choice.

## analogy
A watermark is a bookmark: next time you start reading where you stopped, but you flip back a few pages in case something was inserted earlier.

## realWorld
Reprocessing a full year each night is slow and expensive. Incremental loads with a lookback are the standard compromise, and small-file compaction keeps queries fast.

## takeaways
- Track a watermark; read only newer rows.
- Use a lookback window plus idempotent upserts for late data.
- Compact small files regularly.
- Reconcile counts to prove nothing is lost.

## example: Watermark with lookback and upsert
```python
source = [
    {"id": 1, "v": "a", "updated": 1}, {"id": 2, "v": "b", "updated": 2},
    {"id": 2, "v": "b2", "updated": 5}, {"id": 3, "v": "c", "updated": 4},   # id 3 arrives late
]
table, watermark = {}, 0
def run(batch, lookback=2):
    global watermark
    fresh = [r for r in batch if r["updated"] > watermark - lookback]
    for r in sorted(fresh, key=lambda r: r["updated"]):
        if r["id"] not in table or table[r["id"]]["updated"] <= r["updated"]:
            table[r["id"]] = r
    watermark = max([watermark] + [r["updated"] for r in batch])
run(source[:2]); print(sorted((k, v["v"]) for k, v in table.items()), watermark)
run(source);     print(sorted((k, v["v"]) for k, v in table.items()), watermark)
```
The second run applies the update to id 2 and picks up the late id 3 without duplicating anything.

## example: Greedy compaction plan
```python
def plan_compaction(sizes_mb, target=128):
    groups, cur, total = [], [], 0
    for s in sizes_mb:
        if cur and total + s > target:
            groups.append(cur); cur, total = [], 0
        cur.append(s); total += s
    if cur: groups.append(cur)
    return groups
files = [5, 12, 30, 40, 50, 8, 90, 20, 3]
plan = plan_compaction(files)
print(len(files), "files ->", len(plan), "files", plan)
```
Nine small files become three bigger ones (87 MB, 58 MB and 113 MB). Fewer, larger files mean fewer open and list calls for engines like Spark and Athena.

## challenge: easy
Given `rows` with `updated` timestamps and `watermark = 10`, set `fresh` to the ids of rows with `updated` strictly greater than the watermark, in the original order.

### starter
```python
rows = [{"id": 1, "updated": 8}, {"id": 2, "updated": 12}, {"id": 3, "updated": 10}, {"id": 4, "updated": 15}]
watermark = 10
```

### hint
A list comprehension with `r["updated"] > watermark`.

### solution
```python
rows = [{"id": 1, "updated": 8}, {"id": 2, "updated": 12}, {"id": 3, "updated": 10}, {"id": 4, "updated": 15}]
watermark = 10
fresh = [r["id"] for r in rows if r["updated"] > watermark]
```

### check
```python
print(fresh)
```

### explain
Rows exactly at the watermark were already loaded, so strictly greater is correct (a lookback handles ties and late rows).

## challenge: medium
Write `upsert(table, batch)` where `table` maps id to row and rows carry `updated`; a batch row replaces an existing one only if its `updated` is greater or equal. Return the sorted list of ids that **changed or were added**. Set `r = upsert(table, batch)` and show the final `table` versions.

### starter
```python
table = {1: {"id": 1, "v": "a", "updated": 5}, 2: {"id": 2, "v": "b", "updated": 7}}
batch = [{"id": 1, "v": "old", "updated": 3}, {"id": 2, "v": "b2", "updated": 9}, {"id": 3, "v": "c", "updated": 1}]
```

### hint
Skip a batch row when an existing row has a larger `updated`.

### solution
```python
table = {1: {"id": 1, "v": "a", "updated": 5}, 2: {"id": 2, "v": "b", "updated": 7}}
batch = [{"id": 1, "v": "old", "updated": 3}, {"id": 2, "v": "b2", "updated": 9}, {"id": 3, "v": "c", "updated": 1}]
def upsert(table, batch):
    changed = []
    for r in batch:
        cur = table.get(r["id"])
        if cur is None or r["updated"] >= cur["updated"]:
            if cur != r:
                changed.append(r["id"])
            table[r["id"]] = r
    return sorted(changed)
r = upsert(table, batch)
```

### check
```python
print(r, {k: v["v"] for k, v in sorted(table.items())})
```

### explain
Ignoring older versions makes replays and out-of-order delivery safe.

## quiz
### Why use a lookback window with a watermark?
- [ ] To make runs slower
- [x] Late-arriving rows with older timestamps would otherwise be missed
- [ ] To avoid partitions
- [ ] To skip upserts
> The overlap is harmless because writes are idempotent.

### Why compact small files?
- [ ] To change the schema
- [x] Many tiny files slow listing, planning and reads
- [ ] To encrypt data
- [ ] To remove partitions
> Aim for hundreds of MB per file.

## mistake: Watermark on load time instead of event time
Rows that arrive late are never read. Use a source `updated_at` plus a lookback.

## mistake: Never compacting
Streaming or hourly writes create millions of tiny files and queries crawl. Schedule compaction.

## study
- [ ] Land at least 30 days of partitioned Parquet.
- [ ] Implement the watermark state and lookback.
- [ ] Upsert by key with a newer-wins rule.
- [ ] Write a compaction job and measure file counts before and after.
- [ ] Add a row-count reconciliation test.
- [ ] Document your lookback window choice.

## resources
- [Delta Lake and Iceberg docs](https://iceberg.apache.org/docs/latest/) — table formats that automate much of this
- [Apache Parquet](https://parquet.apache.org/docs/) — file format
