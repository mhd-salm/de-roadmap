id: flink
title: Apache Flink: state & checkpoints
level: tool
summary: Model keyed state, event-time processing and checkpoint-based recovery with a small stateful stream processor.
keywords: flink keyed state checkpoint savepoint exactly once event time watermark window stateful stream processing

## explain
**Apache Flink** is a stateful, low-latency stream processor with true event-time semantics.

- **Keyed streams**: `keyBy(key)` partitions the stream so all events of a key reach the same task, which keeps **state** for that key (counters, windows, ML features).
- **State backends** store state locally (RocksDB for large state) and snapshot it.
- **Checkpoints**: periodically Flink snapshots all operator state plus the source offsets (a consistent distributed snapshot). On failure it restores the last checkpoint and replays from those offsets, so state is not lost or double-counted: **exactly-once state consistency**. With transactional or idempotent sinks (two-phase commit) you get exactly-once output.
- **Savepoints**: manual, portable checkpoints for upgrades and migration.
- **Event time + watermarks + windows** as in the Streaming concepts lesson; **Flink SQL** provides the same on tables.

Flink needs a JVM cluster, so you will build a small stateful processor with checkpoints and a simulated crash to see the exactly-once idea.

## analogy
A checkpoint is a save point in a video game: after a crash you reload the save and replay the inputs from that moment, and the world ends up exactly as it would have.

## realWorld
Fraud detection counts transactions per card over the last 10 minutes (keyed state), emits alerts, and keeps running through machine failures.

## takeaways
- Keyed state lives next to the computation.
- Checkpoints snapshot state plus input offsets together.
- Recovery = restore snapshot, replay from offsets.
- Exactly-once output also needs an idempotent or transactional sink.

## example: Keyed running counts
```python
events = [("alice", 5), ("bob", 3), ("alice", 7), ("bob", 1), ("alice", 2)]
state = {}
outputs = []
for key, amount in events:
    state[key] = state.get(key, 0) + amount        # keyed state
    outputs.append((key, state[key]))
print(outputs)
```
Each event updates only its key's state and emits the new total.

## example: Checkpoint and recover
```python
import copy
events = [("a", 1), ("b", 2), ("a", 3), ("b", 4), ("a", 5), ("b", 6)]

def run(events, start=0, state=None, crash_at=None, checkpoint_every=2):
    state = state or {}
    ckpt = (start, copy.deepcopy(state))
    for i in range(start, len(events)):
        if crash_at == i:
            return state, ckpt, True
        k, v = events[i]
        state[k] = state.get(k, 0) + v
        if (i + 1) % checkpoint_every == 0:
            ckpt = (i + 1, copy.deepcopy(state))           # snapshot: offset + state
    return state, ckpt, False

state, ckpt, crashed = run(events, crash_at=5)
print("crashed:", crashed, "checkpoint offset:", ckpt[0])
state, ckpt, crashed = run(events, start=ckpt[0], state=ckpt[1])    # restore + replay
print(state)
```
After the crash the job restored the snapshot at offset 4 and replayed from there: totals are exactly those of an uninterrupted run (`a=9, b=12`).

## example: Without a checkpoint you double count
```python
events = [("a", 1), ("a", 3), ("a", 5)]
state = {"a": 4}                # state already includes events 0 and 1 when the crash happened
offset_replayed_from = 0        # no checkpoint: replay everything
for k, v in events[offset_replayed_from:]:
    state[k] += v
print(state)
```
State and offsets must be restored from the same snapshot; otherwise events are applied twice (here `a` becomes 13 instead of 9).

## challenge: easy
Compute `state`: the sum per key of `events` using a dict.

### starter
```python
events = [("x", 2), ("y", 5), ("x", 3), ("y", 1), ("z", 9)]
```

### hint
`state[k] = state.get(k, 0) + v`

### solution
```python
events = [("x", 2), ("y", 5), ("x", 3), ("y", 1), ("z", 9)]
state = {}
for k, v in events:
    state[k] = state.get(k, 0) + v
```

### check
```python
print(sorted(state.items()))
```

### explain
This is keyed state: an independent accumulator per key.

## challenge: medium
Simulate recovery: process `events`, crash after index 3 (events 0-3 processed), with the last checkpoint taken after event index 1 (offset 2, state `{"a": 3}`). Restore and replay to the end. Set `final`.

### starter
```python
events = [("a", 1), ("a", 2), ("a", 3), ("a", 4), ("a", 5)]
offset, state = 2, {"a": 3}      # last checkpoint: after 2 events
```

### hint
Replay `events[offset:]` onto the restored `state`.

### solution
```python
events = [("a", 1), ("a", 2), ("a", 3), ("a", 4), ("a", 5)]
offset, state = 2, {"a": 3}
for k, v in events[offset:]:
    state[k] = state.get(k, 0) + v
final = state
```

### check
```python
print(final)
```

### explain
Total is 15, exactly the uninterrupted result.

## quiz
### What does a Flink checkpoint contain?
- [ ] Only the output
- [x] Operator state and the source offsets, snapshotted consistently
- [ ] The Docker image
- [ ] The job code
> Both are needed for exactly-once recovery.

### How do you get exactly-once output to an external system?
- [ ] It is automatic always
- [x] Use an idempotent or transactional (two-phase commit) sink
- [ ] Disable checkpoints
- [ ] Use bigger state
> State consistency alone does not cover external writes.

## mistake: Unbounded state
Keys that never expire grow state forever. Use state TTLs and windows.

## mistake: Skipping savepoints before upgrades
Changing a job without a savepoint loses state. Take one before deploying.

## study
- Run the Flink Docker quickstart and write a keyed count job.
- Read about incremental checkpoints with RocksDB.

## resources
- [Flink: stateful stream processing](https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/stateful-stream-processing/) — official
- [Flink SQL docs](https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/table/overview/) — official
