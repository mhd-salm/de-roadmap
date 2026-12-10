id: cdc
title: Change Data Capture (CDC)
level: advanced
summary: Apply a stream of insert/update/delete events to rebuild a table, including ordering and deletes.
keywords: cdc change data capture debezium binlog wal log based events upsert tombstone ordering lsn

## explain
**CDC** captures row-level changes (insert, update, delete) from a source database and delivers them downstream, instead of repeatedly copying whole tables.

### Methods
- **Log-based** (best): read the database's write-ahead log / binlog (Debezium for PostgreSQL, MySQL, etc.). Low impact, captures deletes, preserves order.
- **Timestamp/`updated_at` polling**: simple, but misses deletes and relies on correct timestamps.
- **Triggers**: write changes to an audit table; adds load to the source.

### An event
```json
{"op": "u", "key": 42, "before": {...}, "after": {...}, "lsn": 1007, "ts": "..."}
```
`op` is `c`/`u`/`d` (or r for snapshot read). The **LSN** (log position) gives total order per source.

### Applying events
Process in order per key; upsert on insert/update, delete on `d`. Make it idempotent: ignore events older than what you have (compare LSN). Handle the **initial snapshot** and **schema changes**.

## analogy
Instead of photocopying the whole ledger every night, you receive a list of the pen strokes made since yesterday and replay them on your copy.

## realWorld
Debezium → Kafka → warehouse/lake is the standard pattern for replicating production databases into analytics, with SCD2 history built from the events.

## takeaways
- Log-based CDC captures inserts, updates and deletes with order.
- Apply events by key, in order, idempotently.
- Deletes must be modeled (soft delete or tombstone).
- Plan for snapshots, schema changes and replays.

## example: Applying events
```python
events = [
    {"lsn": 1, "op": "c", "key": 1, "after": {"name": "Ann"}},
    {"lsn": 2, "op": "c", "key": 2, "after": {"name": "Bo"}},
    {"lsn": 3, "op": "u", "key": 1, "after": {"name": "Anna"}},
    {"lsn": 4, "op": "d", "key": 2, "after": None},
]
table = {}
for e in sorted(events, key=lambda e: e["lsn"]):
    if e["op"] == "d":
        table.pop(e["key"], None)
    else:
        table[e["key"]] = e["after"]
print(table)
```
Replaying the log reproduces the source table state.

## example: Idempotent apply with LSN
```python
state, applied = {}, {}
def apply(e):
    if applied.get(e["key"], 0) >= e["lsn"]:
        return False          # stale or duplicate event
    applied[e["key"]] = e["lsn"]
    if e["op"] == "d":
        state.pop(e["key"], None)
    else:
        state[e["key"]] = e["after"]
    return True

e = {"lsn": 5, "op": "u", "key": 1, "after": {"v": "x"}}
print(apply(e), apply(e), apply({"lsn": 4, "op": "u", "key": 1, "after": {"v": "old"}}))
print(state)
```
At-least-once delivery means duplicates and reordering happen; remembering the last LSN per key makes applying safe.

## example: Building SCD2 history from events
```python
events = [(1, "Ann", "2024-01-01"), (1, "Anna", "2024-03-01"), (1, "Anna K", "2024-06-01")]
rows = []
for key, name, ts in events:
    if rows and rows[-1]["key"] == key:
        rows[-1]["valid_to"] = ts
    rows.append({"key": key, "name": name, "valid_from": ts, "valid_to": None})
for r in rows:
    print(r)
```
Each update closes the previous version and opens a new one: the history table analysts use for "as it was then".

## challenge: easy
Apply the events to `table` (a dict key → value) in LSN order, with `op` of `"c"`, `"u"` or `"d"`.

### starter
```python
events = [
    {"lsn": 3, "op": "d", "key": "b"},
    {"lsn": 1, "op": "c", "key": "a", "value": 10},
    {"lsn": 2, "op": "c", "key": "b", "value": 20},
    {"lsn": 4, "op": "u", "key": "a", "value": 11},
]
table = {}
```

### hint
Sort by `lsn`; delete on `d`, otherwise set the value.

### solution
```python
events = [
    {"lsn": 3, "op": "d", "key": "b"},
    {"lsn": 1, "op": "c", "key": "a", "value": 10},
    {"lsn": 2, "op": "c", "key": "b", "value": 20},
    {"lsn": 4, "op": "u", "key": "a", "value": 11},
]
table = {}
for e in sorted(events, key=lambda e: e["lsn"]):
    if e["op"] == "d":
        table.pop(e["key"], None)
    else:
        table[e["key"]] = e["value"]
```

### check
```python
print(table)
```

### explain
Sorting by LSN matters: applied in arrival order, the delete would come before the create and `b` would survive.

## challenge: medium
Compute the **latest state per key** from `events` in one pass without sorting: keep only the highest LSN event per key, then drop keys whose last event is a delete. Set `latest` (dict key → value).

### starter
```python
events = [
    {"lsn": 2, "op": "u", "key": 1, "value": "b"},
    {"lsn": 1, "op": "c", "key": 1, "value": "a"},
    {"lsn": 3, "op": "c", "key": 2, "value": "x"},
    {"lsn": 4, "op": "d", "key": 2},
]
```

### hint
`best[key] = e` when `e["lsn"]` is larger than the stored one.

### solution
```python
events = [
    {"lsn": 2, "op": "u", "key": 1, "value": "b"},
    {"lsn": 1, "op": "c", "key": 1, "value": "a"},
    {"lsn": 3, "op": "c", "key": 2, "value": "x"},
    {"lsn": 4, "op": "d", "key": 2},
]
best = {}
for e in events:
    if e["key"] not in best or e["lsn"] > best[e["key"]]["lsn"]:
        best[e["key"]] = e
latest = {k: e["value"] for k, e in best.items() if e["op"] != "d"}
```

### check
```python
print(latest)
```

### explain
This is the "dedupe to the latest record" step (often `ROW_NUMBER() ... ORDER BY lsn DESC`) used when loading CDC into a warehouse.

## quiz
### Which CDC method can capture deletes reliably?
- [ ] Polling `updated_at`
- [x] Log-based CDC
- [ ] Full table copy every hour
- [ ] Sorting by id
> The transaction log records deletes; timestamp polling cannot see rows that no longer exist.

### Why track the LSN per key?
- [ ] For compression
- [x] To ignore duplicate or stale events and keep applying idempotent
- [ ] To encrypt events
- [ ] To rename keys
> At-least-once delivery means duplicates and reordering happen.

## mistake: Ignoring deletes
Rows deleted in the source live forever in the warehouse. Model deletes (soft-delete flags or tombstones).

## mistake: Forgetting the initial snapshot
CDC gives changes from a point in the log. You must load a consistent snapshot first, then continue from the matching log position.

## study
- Read how Debezium represents `before`/`after` events.
- Build a CDC apply step in SQL using `MERGE` (see the SQL page) on a staging table of events.

## resources
- [Debezium documentation](https://debezium.io/documentation/) — official
- [PostgreSQL logical decoding](https://www.postgresql.org/docs/current/logicaldecoding.html) — official
