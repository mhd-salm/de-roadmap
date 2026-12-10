id: system-design
title: Data system design & capacity estimation
level: advanced
summary: Practise the back-of-the-envelope maths of data system design: throughput, storage growth, partitions and cost.
keywords: system design capacity estimation throughput storage growth partitions retention replication back of envelope architecture interview

## explain
Data system design interviews ask: "design a pipeline for X". A good answer follows a structure:

1. **Clarify requirements**: sources, volume, latency (batch hourly vs streaming seconds), consumers, correctness (exactly-once?), retention, compliance, budget.
2. **Estimate scale**: events per second, bytes per event, daily and yearly storage, peak vs average.
3. **Sketch the architecture**: ingest (Kafka/Kinesis, CDC, batch) → process (Spark/Flink/dbt) → store (lake, warehouse, serving store) → serve (BI, API) → orchestrate/monitor.
4. **Go deep** on the risky parts: partitioning keys, schema evolution, late data, idempotency, backfills, failure handling, quality checks, security.
5. **State trade-offs** and alternatives; discuss cost, operations and evolution.

Capacity estimation uses simple arithmetic: events/day = rate × 86,400; storage = events × bytes × replication × retention; Kafka partitions = peak MB/s ÷ per-partition throughput (with headroom). Round, state assumptions, and sanity-check.

SQL can do this arithmetic so you can build a reusable estimator.

## analogy
Designing a data system is planning a water network: estimate how much water flows (capacity) before choosing pipe sizes (technology).

## realWorld
Before choosing between a warehouse load and a streaming pipeline, an estimate may show 200 events/second: well within what a simple batch + micro-batch design handles.

## takeaways
- Clarify requirements and constraints first.
- Estimate with explicit assumptions and round numbers.
- Choose technology for the numbers and latency, not fashion.
- Discuss failure modes and trade-offs.

## example: Daily and yearly volume
```sql
WITH a AS (SELECT 2000::bigint AS events_per_sec, 500::bigint AS bytes_per_event)
SELECT events_per_sec * 86400 AS events_per_day,
       ROUND(events_per_sec * 86400 * bytes_per_event / 1e9, 1) AS gb_per_day,
       ROUND(events_per_sec * 86400 * bytes_per_event * 365 / 1e12, 2) AS tb_per_year
FROM a;
```
2,000 events/s of 500 B each is about 86 GB a day and 31 TB a year before compression and replication.

## example: Kafka partitions and storage
```sql
WITH a AS (SELECT 2000::bigint AS eps, 500::bigint AS bytes, 3 AS replication, 7 AS retention_days, 10 AS mb_per_partition_per_sec)
SELECT CEIL(eps * bytes * 2 / 1e6 / mb_per_partition_per_sec) AS partitions_with_2x_peak,
       ROUND(eps * bytes * 86400 * retention_days * replication / 1e9, 0) AS gb_on_brokers
FROM a;
```
Provision for 2x peak, then multiply stored bytes by replication and retention to size the brokers.

## example: Compression and format effect on cost
```sql
SELECT fmt, ROUND(86.4 * ratio, 1) AS gb_per_day_stored, ROUND(86.4 * ratio * 30 * 0.023, 2) AS usd_per_month_s3
FROM (VALUES ('json', 1.0), ('csv', 0.6), ('parquet+zstd', 0.15)) AS f(fmt, ratio) ORDER BY ratio DESC;
```
Storing the same data as compressed Parquet cuts storage cost by about 85% in this illustration (S3 price used: 0.023 USD per GB-month; check current prices).

## challenge: easy ordered
Compute `events_per_day` for 500 events per second.

### solution
```sql
SELECT 500 * 86400 AS events_per_day;
```

## challenge: medium ordered
For 1,000 events/s of 1 KB (1000 bytes) each, retention 30 days and replication 3, return `tb_stored` (rounded to 2 decimals) = events x bytes x seconds x retention x replication / 1e12.

### solution
```sql
SELECT ROUND(1000.0 * 1000 * 86400 * 30 * 3 / 1e12, 2) AS tb_stored;
```

## quiz
### What comes first in a design answer?
- [ ] Choosing technologies
- [x] Clarifying requirements and constraints
- [ ] Drawing boxes
- [ ] Cost
> Without requirements you cannot judge any design.

### Why state assumptions in estimates?
- [ ] To fill time
- [x] The reviewer can check and adjust your reasoning
- [ ] Estimates need no basis
- [ ] They are mandatory in SQL
> Transparent reasoning matters more than exact numbers.

## mistake: Over-engineering
Streaming and Kubernetes for 10 events a second. Match the design to the scale.

## mistake: Ignoring failure and backfill
A design without recovery and replay is incomplete.

## study
- Practise three designs: clickstream analytics, CDC to warehouse, real-time fraud alerts.
- Time yourself: 5 minutes requirements, 10 estimate and sketch, 15 deep dive.

## resources
- [Designing Data-Intensive Applications](https://dataintensive.net/) — the standard text
- [Fundamentals of Data Engineering](https://www.oreilly.com/library/view/fundamentals-of-data/9781098108298/) — lifecycle and architecture
