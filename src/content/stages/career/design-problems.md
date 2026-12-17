id: design-problems
title: Mid-level data system design: three worked problems
level: advanced
summary: Practise design answers on three realistic problems: choosing batch or streaming, handling duplicates and late events idempotently, and planning a safe backfill, with the numbers and SQL to back each decision.
keywords: system design mid level batch vs streaming idempotency backfill late data out of order duplicates watermark partition overwrite reconciliation cost failure modes capacity interview

## explain
The earlier system design lesson gave you the **structure** of an answer and the capacity arithmetic. At mid level, interviewers (and real projects) expect you to go further: choose between options with numbers, and say **what happens when things go wrong**. Here are three worked problems, each ending with the same four questions you should always ask.

### The four questions for every design
1. **Latency and correctness requirement**: how fresh must it be, and what is the cost of being wrong or late?
2. **Idempotency**: if this step runs twice (retry, replay, backfill), is the result the same?
3. **Failure modes**: what breaks (source down, bad schema, duplicate or late data, partial load) and how do you detect and recover?
4. **Cost and operations**: what runs 24/7, who is paged, what does it cost per month at 1× and 10× volume?

### Problem 1: "Build clickstream analytics": batch or streaming?
**Clarify:** 1,500 events/s average, 4,000/s peak; the product team wants a dashboard of "events in the last 5 minutes" *and* daily reports; fraud alerts are not in scope.
**Reasoning:**
- Two different latency needs. Daily reports are fine as **batch** (hourly micro-batches into the lake and a warehouse). The "last 5 minutes" tile needs **streaming or frequent micro-batch**.
- Always-on streaming costs money and engineering time: a cluster running 24/7 plus on-call. If 5-minute freshness is enough, **micro-batches every 5 minutes** (file landing in object storage + a small scheduled job) are often simpler and cheaper than a streaming framework.
- Decision rule: choose streaming only when the latency requirement is **seconds**, the consumer **acts** automatically on events (alerts, personalization), or event-time logic like sessionization must be continuous. Otherwise, start with batch and tighten the schedule.
**Design:** SDK → Kafka/Kinesis (buffering; replayable) → a consumer writes **partitioned Parquet to S3 every 5 minutes** → hourly job loads/transforms to the warehouse → daily aggregates feed BI. A small real-time store (or the warehouse's streaming ingest) serves the live tile if micro-batch latency is not enough.
**Failure modes:** consumer crash → resume from stored offsets; duplicate delivery → de-duplicate on `event_id`; schema change → schema registry or contract and a quarantine path; spike → queue absorbs it, autoscale consumers.

### Problem 2: "Sync orders from the app database into the warehouse": duplicates, ordering and late data
**Clarify:** a CDC stream (inserts, updates, deletes) from the orders database; the warehouse must show the **current** state and an audit history; occasional replays after outages.
**Reasoning:**
- CDC delivery is typically **at-least-once** and may be **out of order** across partitions. So the pipeline must be **idempotent** and decide "latest" by a **sequence/LSN or version number**, never by arrival time.
- Land raw change events untouched (**bronze**), then build the current-state table by keeping the highest-sequence event per key and applying deletes (**MERGE**, see the upsert lesson).
- **Late events** (arriving after you published a day's numbers): define a **watermark** (for example, accept events up to 2 days late), reprocess the affected partitions, and expose the "as of" time on dashboards. Beyond the watermark route events to a review table.
**Design:** CDC → Kafka → raw landing (append-only, partitioned by event date) → daily/hourly MERGE into current-state table → partition-overwrite for aggregates.
**Failure modes:** replay creates duplicates (solved by keyed MERGE / `ROW_NUMBER`), out-of-order updates (sequence ordering), missed deletes (soft-delete flags or tombstones), schema drift (contract + alert).

### Problem 3: "A bug corrupted two years of revenue numbers: backfill safely"
**Clarify:** one transformation had a wrong currency conversion for 730 daily partitions; consumers must not see half-fixed numbers; the warehouse must stay responsive.
**Reasoning:**
- Make the job **parameterised by partition** and **idempotent** (delete-and-insert or overwrite exactly one day inside a transaction). Then a failed partition can simply be re-run.
- Backfill **into a shadow table** (`revenue_v2`), **reconcile** against the old numbers (only the affected metric should change, by the expected amount), then **swap** (rename or repoint a view) atomically.
- Throttle: limited parallelism so production loads and dashboards are not starved; run off-peak; checkpoint progress in a table so a restart continues instead of repeating.
- Estimate duration and cost first: `partitions × minutes per partition ÷ parallelism × (1 + retry allowance)`.
**Failure modes:** mid-backfill crash (checkpoint + idempotent partitions), accidental double processing (idempotency), consumers reading mixed versions (shadow table + swap), a hidden second bug (reconciliation checks and a sample audit by finance).

### How to present it
State assumptions, give the **simple** design first, then add complexity only where a requirement forces it. Say what you would monitor (freshness, volume, duplicates, nulls, reconciliation) and what you would *not* build yet. "I would start with micro-batches and move to streaming if the 5-minute SLA is not enough" is a strong sentence.

## analogy
Design is like planning a **delivery network**: a daily truck run (batch) is cheap and reliable; a motorbike courier on call (streaming) is faster but costs more and needs a dispatcher. A good plan uses trucks wherever a day's delay is fine, couriers only where minutes matter, and has a procedure for the day a parcel is delivered twice or arrives late.

## realWorld
Teams regularly over-build streaming for requirements a 5-minute batch satisfies, then drown in on-call work. Others skip idempotency and spend a weekend deleting duplicates after an outage. Interviewers for mid-level roles probe exactly these judgement calls, and so do design reviews at work.

## takeaways
- Pick batch or streaming from the latency requirement and what consumes the data, not from fashion; micro-batch is often the middle path.
- CDC and queues deliver at least once and out of order: order by sequence, de-duplicate by key, and make writes idempotent.
- Use watermarks to define how late is too late, and reprocess affected partitions.
- Backfills: parameterise by partition, make each partition idempotent, write to a shadow table, reconcile, then swap.
- Always estimate cost and duration, and name the failure modes and how you detect them.

## example: Capacity and storage estimate for the clickstream
```sql
WITH a(avg_eps, peak_eps, bytes_per_event, compression, retention_days) AS (VALUES (1500, 4000, 600, 5.0, 90))
SELECT avg_eps * 86400 AS events_per_day,
       ROUND(avg_eps * 86400.0 * bytes_per_event / 1e9, 1) AS raw_gb_per_day,
       ROUND(avg_eps * 86400.0 * bytes_per_event / compression / 1e9, 1) AS compressed_gb_per_day,
       ROUND(avg_eps * 86400.0 * bytes_per_event / compression * retention_days / 1e12, 2) AS retained_tb,
       ROUND(peak_eps * bytes_per_event / 1e6, 2) AS peak_mb_per_s
FROM a;
```
About 130 million events a day, 78 GB raw, 15.6 GB compressed, and a 90-day lake of 1.4 TB: modest numbers that a simple design handles.

## example: Always-on streaming vs scheduled micro-batches (illustrative cost)
```sql
WITH p(stream_nodes, node_usd_per_hour, batch_nodes, batch_minutes_per_run, runs_per_day) AS (VALUES (3, 0.50, 3, 4, 288))
SELECT ROUND(stream_nodes * node_usd_per_hour * 24 * 30, 0) AS streaming_usd_month,
       ROUND(batch_nodes * node_usd_per_hour * (batch_minutes_per_run * runs_per_day / 60.0) * 30, 0) AS microbatch_usd_month
FROM p;
```
With these made-up numbers, always-on costs about $1,080 a month; 4-minute jobs every 5 minutes cost about $432, because the compute shuts down between runs. Real prices and start-up times differ, but the question "what runs 24/7?" is always worth asking.

## example: Latest state per key from duplicate, out-of-order events
```sql
CREATE TEMP TABLE order_events (order_id int, status text, seq int, received_at timestamp);
INSERT INTO order_events VALUES
  (1, 'created', 1, '2024-06-01 10:00'), (1, 'paid', 2, '2024-06-01 10:01'), (1, 'paid', 2, '2024-06-01 10:02'),
  (2, 'created', 1, '2024-06-01 10:00'), (2, 'shipped', 3, '2024-06-01 10:03'), (2, 'paid', 2, '2024-06-01 10:04');

SELECT order_id, status, seq
FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY seq DESC, received_at DESC) AS rn FROM order_events) t
WHERE rn = 1 ORDER BY order_id;
```
Order 2's `paid` event arrived *after* `shipped` but has a lower sequence, so `shipped` correctly wins. Ordering by `received_at` would give the wrong answer.

## example: Classify late events against a watermark
```sql
CREATE TEMP TABLE ev (event_id int, event_time timestamp, received_at timestamp);
INSERT INTO ev VALUES
  (1, '2024-06-01 10:00', '2024-06-01 10:00:30'),
  (2, '2024-06-01 11:00', '2024-06-02 09:00'),   -- 22 hours late
  (3, '2024-06-01 12:00', '2024-06-05 12:00');   -- 4 days late

SELECT event_id,
       received_at - event_time AS lateness,
       CASE WHEN received_at - event_time <= interval '1 minute' THEN 'on time'
            WHEN received_at - event_time <= interval '2 days'   THEN 'late: reprocess partition'
            ELSE 'too late: send to review table' END AS action
FROM ev ORDER BY event_id;
```
Making the watermark a explicit rule turns an argument ("is that event too late?") into a documented decision.

## example: Idempotent partition overwrite
```sql
CREATE TEMP TABLE fact_sales (day date, product_id int, qty int);
INSERT INTO fact_sales VALUES ('2024-02-13', 1, 5), ('2024-02-14', 1, 3), ('2024-02-14', 2, 1), ('2024-02-15', 2, 9);
CREATE TEMP TABLE stg_day AS SELECT DATE '2024-02-14' AS day, 1 AS product_id, 4 AS qty UNION ALL SELECT DATE '2024-02-14', 3, 2;

BEGIN;
DELETE FROM fact_sales WHERE day = (SELECT MIN(day) FROM stg_day);
INSERT INTO fact_sales SELECT day, product_id, qty FROM stg_day;
COMMIT;

SELECT day, COUNT(*) AS rows, SUM(qty) AS qty FROM fact_sales GROUP BY day ORDER BY day;
```
Run the BEGIN to COMMIT block as often as you like: the 14th always ends up with exactly the staging rows. This "delete the partition, insert the partition" pattern is how most batch jobs achieve idempotency.

## example: Reconcile a shadow table against the original
```sql
CREATE TEMP TABLE revenue_old (day date, usd numeric);
CREATE TEMP TABLE revenue_new (day date, usd numeric);
INSERT INTO revenue_old VALUES ('2024-03-01', 1000), ('2024-03-02', 1200), ('2024-03-03', 900);
INSERT INTO revenue_new VALUES ('2024-03-01', 1000), ('2024-03-02', 1260), ('2024-03-04', 50);

SELECT COALESCE(o.day, n.day) AS day, o.usd AS old_usd, n.usd AS new_usd,
       CASE WHEN o.day IS NULL THEN 'new day only'
            WHEN n.day IS NULL THEN 'missing in new'
            WHEN ABS(n.usd - o.usd) / NULLIF(o.usd, 0) > 0.01 THEN 'changed > 1%'
            ELSE 'ok' END AS verdict
FROM revenue_old o FULL OUTER JOIN revenue_new n ON n.day = o.day
ORDER BY 1;
```
A full outer join exposes days that exist on only one side as well as value changes. Run a query like this before swapping the shadow table in.

## challenge: easy ordered
Capacity: 1,500 events/s on average, 600 bytes per event, compression ratio 5, retention 90 days. Return `events_per_day`, `compressed_gb_per_day` (1 decimal; 1 GB = 1e9 bytes) and `retained_tb` (2 decimals; 1 TB = 1e12 bytes).

### hint
events/day = 1500 × 86400. Compressed bytes per day = events × 600 / 5. Retained = per-day × 90.

### solution
```sql
SELECT 1500 * 86400 AS events_per_day,
       ROUND(1500 * 86400.0 * 600 / 5 / 1e9, 1) AS compressed_gb_per_day,
       ROUND(1500 * 86400.0 * 600 / 5 * 90 / 1e12, 2) AS retained_tb;
```

### explain
129.6 million events a day is about 77.8 GB raw and 15.6 GB compressed; 90 days of that is about 1.4 TB.

## challenge: medium ordered
Backfill plan: **730** daily partitions, **12 minutes** each on one worker, **20** workers in parallel, with an allowance of **10%** extra time for retries. Return `elapsed_hours` (the wall-clock duration, 1 decimal) and `worker_hours` (total compute, 1 decimal).

### hint
Total worker-minutes = 730 × 12 × 1.1. Wall-clock = that ÷ 20 workers. Divide by 60 for hours.

### solution
```sql
SELECT ROUND(730 * 12 * 1.1 / 20 / 60, 1) AS elapsed_hours,
       ROUND(730 * 12 * 1.1 / 60, 1) AS worker_hours;
```

### explain
About 8 hours of wall-clock time on 20 workers, or 160.6 worker-hours in total. The second figure is what you are billed for; the first is what you put in the change-calendar request.

## challenge: hard ordered
The table `order_events` contains duplicate and out-of-order events. Return the **current status per order**: `order_id`, `status`, `seq`, taking the event with the highest `seq` for each order (ignore arrival time). Order by `order_id`.

### starter
```sql
CREATE TEMP TABLE order_events (order_id int, status text, seq int, received_at timestamp);
INSERT INTO order_events VALUES
  (1, 'created', 1, '2024-06-01 10:00'), (1, 'paid', 2, '2024-06-01 10:01'), (1, 'paid', 2, '2024-06-01 10:02'),
  (2, 'created', 1, '2024-06-01 10:00'), (2, 'shipped', 3, '2024-06-01 10:03'), (2, 'paid', 2, '2024-06-01 10:04'),
  (3, 'created', 1, '2024-06-01 10:05');

-- your query here
```

### hint
`ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY seq DESC, received_at DESC)` and keep `rn = 1`.

### solution
```sql
CREATE TEMP TABLE order_events (order_id int, status text, seq int, received_at timestamp);
INSERT INTO order_events VALUES
  (1, 'created', 1, '2024-06-01 10:00'), (1, 'paid', 2, '2024-06-01 10:01'), (1, 'paid', 2, '2024-06-01 10:02'),
  (2, 'created', 1, '2024-06-01 10:00'), (2, 'shipped', 3, '2024-06-01 10:03'), (2, 'paid', 2, '2024-06-01 10:04'),
  (3, 'created', 1, '2024-06-01 10:05');

SELECT order_id, status, seq
FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY seq DESC, received_at DESC) AS rn
  FROM order_events
) t
WHERE rn = 1
ORDER BY order_id;
```

### explain
The result is order 1 `paid`, order 2 `shipped` (even though `paid` arrived later), and order 3 `created`. The `received_at` tie-breaker only decides between exact duplicates.

## challenge: hard ordered
**Idempotent overwrite.** The setup creates `fact_sales` (three days) and `stg_day` (a corrected version of **2024-02-14**). In one transaction, replace that day's rows in `fact_sales` with the rows from `stg_day`. The statements must be safe to run twice.

### starter
```sql
CREATE TEMP TABLE fact_sales (day date, product_id int, qty int);
INSERT INTO fact_sales VALUES ('2024-02-13', 1, 5), ('2024-02-14', 1, 3), ('2024-02-14', 2, 1), ('2024-02-15', 2, 9);
CREATE TEMP TABLE stg_day AS
  SELECT DATE '2024-02-14' AS day, 1 AS product_id, 4 AS qty
  UNION ALL SELECT DATE '2024-02-14', 3, 2;

-- BEGIN; delete the day, insert the staging rows; COMMIT;
```

### hint
`DELETE FROM fact_sales WHERE day IN (SELECT DISTINCT day FROM stg_day);` then `INSERT INTO fact_sales SELECT day, product_id, qty FROM stg_day;`

### solution
```sql
CREATE TEMP TABLE fact_sales (day date, product_id int, qty int);
INSERT INTO fact_sales VALUES ('2024-02-13', 1, 5), ('2024-02-14', 1, 3), ('2024-02-14', 2, 1), ('2024-02-15', 2, 9);
CREATE TEMP TABLE stg_day AS
  SELECT DATE '2024-02-14' AS day, 1 AS product_id, 4 AS qty
  UNION ALL SELECT DATE '2024-02-14', 3, 2;

BEGIN;
DELETE FROM fact_sales WHERE day IN (SELECT DISTINCT day FROM stg_day);
INSERT INTO fact_sales SELECT day, product_id, qty FROM stg_day;
COMMIT;
```

### check
```sql
SELECT day, product_id, qty FROM fact_sales ORDER BY day, product_id;
```

### explain
The 13th and 15th are untouched, and the 14th now holds exactly the two staging rows. Because the delete targets the partition rather than specific keys, running the block again produces the same table.

## quiz
### A 5-minute freshness requirement and a small team. What is a sensible first design?
- [ ] A 24/7 Flink cluster with exactly-once sinks
- [x] Micro-batches every few minutes, tightening to streaming only if the SLA demands it
- [ ] A nightly batch
- [ ] Manual CSV uploads
> Pick the simplest design that meets the requirement; streaming adds cost and operational burden.

### Why order CDC events by sequence/LSN instead of arrival time?
- [ ] Arrival time is not recorded
- [x] Events can arrive out of order, so only the source sequence reflects the true order of changes
- [ ] Sequence numbers are smaller
- [ ] It is a database requirement
> Using arrival time can resurrect an old state.

### What makes a backfill of 730 daily partitions safe?
- [ ] Running all partitions at once
- [x] Idempotent, partition-by-partition jobs, throttled, written to a shadow table, reconciled, then swapped
- [ ] Deleting the production table first
- [ ] Running it during peak hours
> Each partition can be retried independently, and consumers never see a half-fixed table.

### What does a watermark decide?
- [ ] Which cloud region to use
- [x] How late an event may arrive and still be processed normally
- [ ] The partition size
- [ ] The compression codec
> Events beyond the watermark go to a separate path for review.

## mistake: Designing streaming first
Starting from the technology ("we should use Kafka and Flink") instead of the latency requirement leads to expensive, fragile systems. Start from requirements and add complexity when forced to.

## mistake: Forgetting that retries happen
Every orchestrator retries, every queue redelivers. A design that is not idempotent will eventually duplicate data. Say how each step handles being run twice.

## mistake: Backfilling straight into production tables
A failure halfway through leaves consumers with half old and half new numbers. Write to a shadow table, reconcile, then swap.

## study
- Take the three problems and write a one-page answer for each in your own words, including numbers, diagram and failure modes.
- Redo the capacity maths for 10× volume and note what changes in the design.
- Explain the problems aloud to a friend or record yourself; clarity matters in interviews.
- Do the Practice tasks.

## resources
- [Designing Data-Intensive Applications](https://dataintensive.net/) — the standard reference on these trade-offs
- [Fundamentals of Data Engineering (Reis & Housley)](https://www.oreilly.com/library/view/fundamentals-of-data/9781098108298/) — lifecycle and design thinking
- [The Dataflow Model paper](https://research.google/pubs/the-dataflow-model-a-practical-approach-to-balancing-correctness-latency-and-cost-in-massive-scale-unbounded-out-of-order-data-processing/) — event time, watermarks and late data
