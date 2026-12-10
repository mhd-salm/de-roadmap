id: semantics
title: Delivery semantics & exactly-once
level: advanced
summary: At-most-once, at-least-once and "effectively exactly-once": simulate crashes and fix duplicates with idempotent sinks.
keywords: at least once at most once exactly once delivery semantics dedupe idempotent sink transaction checkpoint offset commit

## explain
When a consumer crashes between "process" and "commit offset", you must choose what happens next:

| Semantics | Order of operations | On crash |
|---|---|---|
| **At-most-once** | commit offset, then process | event may be **lost** |
| **At-least-once** | process, then commit offset | event may be **processed twice** (duplicates) |
| **Exactly-once** | (as seen from the result) | each event affects the result once |

True exactly-once delivery over a network is impossible; systems achieve **effectively exactly-once** by combining **at-least-once delivery** with **idempotent or transactional writes**:
- **Idempotent sink**: writes keyed by a unique event ID or `(partition, offset)` are safe to repeat (upsert, `INSERT ... ON CONFLICT DO NOTHING`).
- **Transactions**: write the output and the consumed offsets atomically (Kafka transactions, Flink two-phase commit sinks, Spark structured streaming checkpoints + idempotent sinks).

## analogy
A cashier who rings up an item then loses count of the receipt might ring it twice after a break. Writing a unique receipt number on every sale lets you ignore a duplicate.

## realWorld
Payment events must not double-charge. The usual design is at-least-once consumption plus a unique payment ID enforced in the database.

## takeaways
- The order of "process" and "commit" decides loss vs duplicates.
- At-least-once + idempotent writes ≈ exactly-once results.
- Give every event a stable unique ID.
- Test by killing the consumer mid-batch.

## example: At-most-once loses data
```python
events = [1, 2, 3, 4, 5]
committed, processed = 0, []
def run(crash_at=None, commit_first=True):
    global committed
    for i in range(committed, len(events)):
        if commit_first:
            committed = i + 1
        if crash_at == i:
            return "crashed"
        processed.append(events[i])
        if not commit_first:
            committed = i + 1
    return "done"
print(run(crash_at=2, commit_first=True))     # crash while handling event index 2
print(run(commit_first=True))                 # restart from committed offset
print(processed)
```
Event `3` (index 2) was committed but never processed: lost.

## example: At-least-once duplicates
```python
events = [1, 2, 3, 4, 5]
state = {"committed": 0, "processed": []}
def run(crash_after_process_at=None):
    for i in range(state["committed"], len(events)):
        state["processed"].append(events[i])
        if crash_after_process_at == i:
            return "crashed"                  # before commit
        state["committed"] = i + 1
    return "done"
print(run(crash_after_process_at=2))
print(run())
print(state["processed"])
```
Event `3` was processed twice because the crash happened before the offset commit.

## example: An idempotent sink removes the duplicates
```python
events = [(1, "a"), (2, "b"), (3, "c"), (3, "c"), (4, "d")]   # (event_id, payload), with a redelivered 3
sink = {}
for event_id, payload in events:
    sink.setdefault(event_id, payload)      # ON CONFLICT DO NOTHING
print(len(events), len(sink), sorted(sink))
```
Duplicates are delivered but have no effect: the result is exactly-once.

## challenge: easy
Deduplicate `events` by `id`, keeping the first occurrence, preserving order. Set `unique`.

### starter
```python
events = [{"id": 1}, {"id": 2}, {"id": 1}, {"id": 3}, {"id": 2}]
```

### hint
Track seen ids in a set.

### solution
```python
events = [{"id": 1}, {"id": 2}, {"id": 1}, {"id": 3}, {"id": 2}]
seen, unique = set(), []
for e in events:
    if e["id"] not in seen:
        seen.add(e["id"])
        unique.append(e)
```

### check
```python
print([e["id"] for e in unique])
```

### explain
Stream processors keep this dedupe state with a time limit (TTL) so it does not grow forever.

## challenge: medium
Make a payments sink safe against redelivery: process `deliveries` (including repeats) so each `payment_id` is added to `balance` once. Set `balance`.

### starter
```python
deliveries = [("p1", 50), ("p2", 20), ("p1", 50), ("p3", 5), ("p2", 20)]
balance = 0
```

### hint
Keep a set of applied payment ids.

### solution
```python
deliveries = [("p1", 50), ("p2", 20), ("p1", 50), ("p3", 5), ("p2", 20)]
balance, applied = 0, set()
for pid, amount in deliveries:
    if pid in applied:
        continue
    applied.add(pid)
    balance += amount
```

### check
```python
print(balance)
```

### explain
Without the applied set the balance would be 145 instead of 75. Real systems store the applied IDs in the same transaction as the balance update.

## quiz
### Which order gives at-least-once?
- [ ] commit offset, then process
- [x] process, then commit offset
- [ ] never commit
- [ ] process twice
> A crash between steps causes reprocessing, not loss.

### How do systems get "exactly-once" results?
- [ ] The network never fails
- [x] At-least-once delivery plus idempotent or transactional writes
- [ ] By ignoring errors
- [ ] By using bigger servers
> The effect is applied once even if delivery repeats.

## mistake: Relying on "exactly-once" marketing
It usually holds only inside one system (e.g. Kafka to Kafka). The final write to an external database needs your own idempotency.

## mistake: Dedupe state without limits
Keeping every ID forever exhausts memory. Use a window or TTL matching the maximum redelivery delay.

## study
- Kill a consumer mid-batch in a local Kafka setup and see what is duplicated.
- Add a unique constraint on `event_id` to a sink table and use `ON CONFLICT DO NOTHING`.

## resources
- [Kafka: message delivery semantics](https://kafka.apache.org/documentation/#semantics) — official
- [Designing Data-Intensive Applications](https://dataintensive.net/) — chapter on stream processing
