id: cloud-streams
title: Cloud streaming services: Kinesis, Pub/Sub, Event Hubs
level: tool
summary: Size shards and throughput units and compare managed streaming services with Kafka.
keywords: kinesis pub/sub event hubs msk dataflow firehose shard throughput unit partition key managed streaming eventbridge

## explain
Each cloud offers managed streaming so you do not run brokers yourself.

| Concern | AWS | Google Cloud | Azure |
|---|---|---|---|
| Event log (Kafka-like) | **Kinesis Data Streams**, MSK (managed Kafka) | **Pub/Sub** (also Managed Kafka) | **Event Hubs** (Kafka-compatible API) |
| Load to storage | Kinesis Data **Firehose** | Pub/Sub → BigQuery/GCS subscriptions | Event Hubs Capture |
| Processing | Managed Flink, Lambda, Glue streaming | **Dataflow** (Apache Beam), Dataproc | Stream Analytics, Fabric, Databricks |

### Capacity concepts
- **Kinesis shard**: about 1 MB/s or 1,000 records/s of writes and 2 MB/s of reads (check current limits); you choose shards (or on-demand mode). Records with the same **partition key** land in one shard, preserving order.
- **Event Hubs**: partitions and **throughput units**/processing units for capacity.
- **Pub/Sub** scales automatically; pricing by data volume; ordering needs **ordering keys**; subscriptions can be pull or push.
- Retention: Kinesis 24 h default up to 365 days; Pub/Sub keeps unacknowledged messages for 7 days by default (topic retention can extend to 31 days); Event Hubs by tier.
- All provide **at-least-once** delivery: make consumers idempotent.

Managed Kafka (MSK, Confluent Cloud) keeps the Kafka API; native services integrate more tightly with the cloud but lock you in more.

## analogy
Renting a conveyor belt system from the cloud: you choose capacity (shards) or let them scale it, and pay for what flows.

## realWorld
Clickstream events flow into Kinesis/Pub/Sub, a Flink or Dataflow job aggregates them, and results land in a warehouse and a serving store.

## takeaways
- Managed streams trade control for convenience.
- Size by throughput (MB/s and records/s), per shard/partition.
- Partition keys determine order and balance.
- Delivery is at-least-once: dedupe downstream.

## example: Shard sizing
```python
import math
def shards_needed(events_per_sec, bytes_per_event, shard_mb_s=1.0, shard_rec_s=1000, headroom=1.5):
    by_bytes = events_per_sec * bytes_per_event / 1e6 / shard_mb_s
    by_records = events_per_sec / shard_rec_s
    return math.ceil(max(by_bytes, by_records) * headroom)
print(shards_needed(5000, 400), shards_needed(800, 2000))
```
Whichever limit is hit first (bytes or records) sets the shard count; headroom covers spikes and skew.

## example: Partition key balance
```python
from collections import Counter
import zlib
keys = [f"user{i % 50}" for i in range(5000)]
shards = 4
load = Counter(zlib.crc32(k.encode()) % shards for k in keys)
print(sorted(load.items()))
hot = Counter(zlib.crc32(("hot" if i % 10 < 7 else f"u{i}").encode()) % shards for i in range(5000))
print(sorted(hot.items()))
```
Many distinct keys balance well; one hot key (70% of traffic) overloads a single shard.

## example: Idempotent consumption
```python
seen = set()
processed = []
def handle(msg):
    if msg["id"] in seen:
        return
    seen.add(msg["id"])
    processed.append(msg["value"])
for m in [{"id": 1, "value": "a"}, {"id": 2, "value": "b"}, {"id": 1, "value": "a"}]:
    handle(m)
print(processed)
```
A redelivered message must not be processed twice.

## challenge: easy
Compute `shards` for 3,000 events/s of 500 bytes with 1 MB/s per shard (bytes limit only, no headroom, rounded up).

### hint
`ceil(3000 * 500 / 1e6)`

### solution
```python
import math
shards = math.ceil(3000 * 500 / 1e6)
```

### check
```python
print(shards)
```

### explain
1.5 MB/s needs two shards at 1 MB/s each.

## challenge: medium
Write `shards_needed(eps, size)` using both limits (1 MB/s and 1,000 records/s per shard, rounded up, no headroom). Set `r = [shards_needed(500, 4000), shards_needed(4000, 100)]`.

### hint
Take the maximum of the two requirements.

### solution
```python
import math
def shards_needed(eps, size):
    return math.ceil(max(eps * size / 1e6, eps / 1000))
r = [shards_needed(500, 4000), shards_needed(4000, 100)]
```

### check
```python
print(r)
```

### explain
Large records hit the byte limit; many small records hit the record limit.

## quiz
### What decides which shard a record goes to?
- [ ] Time of arrival
- [x] Its partition key
- [ ] Record size
- [ ] Consumer
> Same key, same shard, preserving order.

### What delivery guarantee do managed streams provide?
- [ ] Exactly-once end to end
- [x] At-least-once
- [ ] At-most-once only
- [ ] None
> Consumers must handle duplicates.

## mistake: A single hot partition key
One shard saturates while others idle. Choose a well-distributed key or salt it.

## mistake: Forgetting retention
Consumers that fall behind lose data when retention expires. Set it above worst-case downtime.

## study
- Send test records to a stream in a free-tier sandbox and read them with a consumer.
- Compare pricing of Kinesis on-demand, Pub/Sub and Event Hubs for your volume.

## resources
- [Amazon Kinesis Data Streams](https://docs.aws.amazon.com/streams/latest/dev/introduction.html) — official
- [Google Pub/Sub](https://cloud.google.com/pubsub/docs/overview) — official
