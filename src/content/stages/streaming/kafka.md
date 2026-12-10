id: kafka
title: Apache Kafka
level: tool
summary: Learn topics, partitions, offsets and consumer groups by building a mini append-only log broker.
keywords: kafka topic partition offset consumer group producer broker log retention key ordering rebalance replication

## explain
**Apache Kafka** is a distributed, durable, append-only **log**. Producers write events to **topics**; consumers read them at their own pace.

- A **topic** is split into **partitions**; each partition is an ordered, immutable sequence of records. Each record has an **offset** (its position).
- **Ordering is guaranteed only within a partition.** The producer picks the partition from the **key** (`hash(key) % partitions`), so all events for one key stay in order.
- Data is **retained** for a time or size (not deleted on read), so many consumers can read and you can **replay** by resetting offsets.
- A **consumer group** shares a topic's partitions: each partition is read by at most one consumer in the group, so parallelism is capped by the partition count. Different groups each get all data.
- Consumers **commit offsets** to say how far they got. Crash and restart resumes from the last commit.
- Partitions are **replicated** across brokers for fault tolerance (leader + followers).

In the browser there is no broker, so you build a `MiniKafka` to practise the semantics.

## analogy
A topic is a set of numbered, never-erased notebooks (partitions). Writers append to the end; each reader keeps their own bookmark (offset). Giving a notebook to only one reader per team (consumer group) avoids duplicated work.

## realWorld
Kafka carries clickstreams, CDC from databases (Debezium), logs and microservice events into lakes and stream processors.

## takeaways
- Partitions give parallelism; order holds only inside a partition.
- Same key goes to the same partition, preserving per-key order.
- Offsets are bookmarks; replay by rewinding.
- Max consumers in a group = number of partitions.

## example: A mini broker
```python
import zlib
from collections import defaultdict

class MiniKafka:
    def __init__(self, partitions=3):
        self.parts = [[] for _ in range(partitions)]
        self.offsets = defaultdict(lambda: defaultdict(int))     # group -> partition -> next offset
    def produce(self, key, value):
        p = zlib.crc32(key.encode()) % len(self.parts)             # stable hash
        self.parts[p].append((key, value))
        return p, len(self.parts[p]) - 1
    def poll(self, group, partition, max_records=10):
        start = self.offsets[group][partition]
        batch = self.parts[partition][start:start + max_records]
        self.offsets[group][partition] += len(batch)               # "commit"
        return batch

k = MiniKafka()
for i in range(3):
    print(k.produce("user-1", f"click-{i}"), k.produce("user-2", f"view-{i}"))
p1 = k.produce("user-1", "buy")[0]
print([v for _, v in k.poll("g1", p1)])
print([v for _, v in k.poll("g1", p1)])        # nothing new
print(len(k.poll("g2", p1)) > 0)               # another group gets all data
```
All `user-1` events land in one partition in order. Each group tracks its own offsets.

## example: Replay by rewinding
```python
log = ["e0", "e1", "e2", "e3", "e4"]
offset = 5                 # consumer already read everything
offset = 2                 # seek back: reprocess from e2
print(log[offset:])
```
Because reading does not delete, fixing a bug and reprocessing history is just resetting an offset.

## example: Partition assignment in a group
```python
def assign(partitions, consumers):
    plan = {c: [] for c in consumers}
    for i, p in enumerate(range(partitions)):
        plan[consumers[i % len(consumers)]].append(p)
    return plan
print(assign(6, ["c1", "c2"]))
print(assign(2, ["c1", "c2", "c3"]))
```
With 3 consumers and 2 partitions, one consumer is idle: you cannot scale past the partition count.

## challenge: easy
Compute `plan = assign(4, ["a", "b"])` using round-robin assignment (partition i goes to consumer i % n).

### hint
Loop over partitions and append to the right consumer.

### solution
```python
def assign(partitions, consumers):
    plan = {c: [] for c in consumers}
    for p in range(partitions):
        plan[consumers[p % len(consumers)]].append(p)
    return plan
plan = assign(4, ["a", "b"])
```

### check
```python
print(plan)
```

### explain
Real Kafka uses assignors like range, round-robin and cooperative-sticky, and rebalances when consumers join or leave.

## challenge: medium
Show that key-based partitioning preserves per-key order: given `events` (key, seq) in arrival order, build `partitions` (3 lists) using `zlib.crc32(key.encode()) % 3`, then set `ordered` to True if the `seq` values for each key within its partition are increasing.

### starter
```python
import zlib
events = [("a", 1), ("b", 1), ("a", 2), ("c", 1), ("b", 2), ("a", 3), ("c", 2)]
```

### hint
Append to `partitions[crc32 % 3]` in arrival order; check each key's seq list is sorted.

### solution
```python
import zlib
events = [("a", 1), ("b", 1), ("a", 2), ("c", 1), ("b", 2), ("a", 3), ("c", 2)]
partitions = [[] for _ in range(3)]
for key, seq in events:
    partitions[zlib.crc32(key.encode()) % 3].append((key, seq))
ordered = True
for part in partitions:
    by_key = {}
    for key, seq in part:
        by_key.setdefault(key, []).append(seq)
    ordered = ordered and all(v == sorted(v) for v in by_key.values())
```

### check
```python
print(ordered)
```

### explain
This is why you choose the key carefully: an order's events must share a key so they are processed in order.

## quiz
### Where is order guaranteed in Kafka?
- [ ] Across the whole topic
- [x] Within a single partition
- [ ] Across consumer groups
- [ ] Nowhere
> Use the same key to keep related events together.

### Four consumers in a group read a topic with two partitions. What happens?
- [ ] All four read in parallel
- [x] Two read, two sit idle
- [ ] Kafka adds partitions
- [ ] It fails
> A partition is read by at most one consumer per group.

## mistake: Too few partitions
You cannot add parallelism later without repartitioning keys. Plan for growth.

## mistake: Committing offsets before processing
A crash then loses events. Commit after the work (at-least-once) and make processing idempotent.

## study
- Run Kafka locally with Docker (KRaft mode) and use `kafka-console-producer/consumer`.
- Read about log compaction and when to use it.

## resources
- [Apache Kafka documentation](https://kafka.apache.org/documentation/) — official
- [Confluent Developer](https://developer.confluent.io/) — free courses
