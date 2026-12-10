id: partition-repl
title: Partitioning & replication
level: advanced
summary: Use declarative partitioning to prune data and understand replication, replicas and failover trade-offs.
keywords: partition range list hash pruning replication streaming logical replica failover wal lag sharding

## explain
### Partitioning (inside one database)
A **partitioned table** is a logical table split into physical partitions by a **key**:
- **RANGE** (dates): `FROM ('2024-01-01') TO ('2024-02-01')`.
- **LIST** (regions) and **HASH** (spread evenly).
Benefits: **partition pruning** (queries filtering on the key touch only relevant partitions), cheap **retention** (drop an old partition instead of a huge `DELETE`), smaller indexes, parallel maintenance. The partition key must be part of any primary key/unique constraint.

### Replication (copies on other servers)
- **Physical (streaming) replication**: copy the write-ahead log (WAL) to **standby** servers: exact copy, used for failover and read scaling. **Asynchronous** (fast, can lose last transactions on failover) or **synchronous** (safe, slower).
- **Logical replication**: replicate chosen tables row by row (publications/subscriptions); basis of CDC and zero-downtime upgrades.
- **Replica lag**: reads from a replica may be slightly stale.

### Scaling out writes
**Sharding** splits data across servers by key; it is complex (cross-shard queries and transactions), so exhaust indexing, partitioning, replicas and bigger hardware first.

## analogy
Partitioning is a filing cabinet with one drawer per month. Replication is a photocopy of the whole cabinet in another building for when the first one burns down.

## realWorld
Time-series and event tables (logs, orders, metrics) are range-partitioned by month with automatic creation and old partitions dropped by retention policy.

## takeaways
- Partition by the column you filter on most, usually date.
- Pruning requires the filter on the partition key.
- Replicas give availability and read scaling, with lag.
- Shard only when everything else is exhausted.

## example: Range partitions and pruning
```sql
CREATE TEMP TABLE events (id int, created date, note text) PARTITION BY RANGE (created);
CREATE TEMP TABLE events_2024_01 PARTITION OF events FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');
CREATE TEMP TABLE events_2024_02 PARTITION OF events FOR VALUES FROM ('2024-02-01') TO ('2024-03-01');
INSERT INTO events SELECT g, DATE '2024-01-01' + (g % 55), 'x' FROM generate_series(1, 200) g;

SELECT tableoid::regclass::text AS partition, COUNT(*) FROM events GROUP BY 1 ORDER BY 1;
```
`tableoid` shows which partition each row is physically stored in.

## example: EXPLAIN shows pruning
```sql
CREATE TEMP TABLE ev (id int, created date) PARTITION BY RANGE (created);
CREATE TEMP TABLE ev_jan PARTITION OF ev FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');
CREATE TEMP TABLE ev_feb PARTITION OF ev FOR VALUES FROM ('2024-02-01') TO ('2024-03-01');
INSERT INTO ev SELECT g, DATE '2024-01-01' + (g % 55) FROM generate_series(1, 500) g;
ANALYZE ev;
EXPLAIN SELECT * FROM ev WHERE created >= '2024-02-10' AND created < '2024-02-20';
```
Only `ev_feb` appears in the plan; January is pruned without being read.

## example: Cheap retention
```sql
CREATE TEMP TABLE logs (ts date, msg text) PARTITION BY RANGE (ts);
CREATE TEMP TABLE logs_old PARTITION OF logs FOR VALUES FROM ('2023-01-01') TO ('2024-01-01');
CREATE TEMP TABLE logs_new PARTITION OF logs FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');
INSERT INTO logs VALUES ('2023-05-01', 'old'), ('2024-05-01', 'new');
DROP TABLE logs_old;
SELECT * FROM logs;
```
Dropping a partition removes a year of data instantly, with no long `DELETE` and no vacuum bloat.

## challenge: easy ordered
Create a LIST-partitioned temp table `orders_by_region(id int, region text)` with partitions for `'eu'` and `'us'`, insert (1,'eu'), (2,'us'), (3,'eu'), and return `region`, `COUNT(*) AS n` grouped by region, ordered by region.

### solution
```sql
CREATE TEMP TABLE orders_by_region (id int, region text) PARTITION BY LIST (region);
CREATE TEMP TABLE obr_eu PARTITION OF orders_by_region FOR VALUES IN ('eu');
CREATE TEMP TABLE obr_us PARTITION OF orders_by_region FOR VALUES IN ('us');
INSERT INTO orders_by_region VALUES (1, 'eu'), (2, 'us'), (3, 'eu');
SELECT region, COUNT(*) AS n FROM orders_by_region GROUP BY region ORDER BY region;
```

## challenge: medium ordered
Create a HASH-partitioned temp table with 2 partitions on `id` (`PARTITION BY HASH (id)`, remainders 0 and 1), insert ids 1..100, and return the **total row count** as `n` across the parent table.

### solution
```sql
CREATE TEMP TABLE h (id int) PARTITION BY HASH (id);
CREATE TEMP TABLE h0 PARTITION OF h FOR VALUES WITH (MODULUS 2, REMAINDER 0);
CREATE TEMP TABLE h1 PARTITION OF h FOR VALUES WITH (MODULUS 2, REMAINDER 1);
INSERT INTO h SELECT generate_series(1, 100);
SELECT COUNT(*) AS n FROM h;
```

## quiz
### What does partition pruning need?
- [ ] An index
- [x] A filter on the partition key in the query
- [ ] Replication
- [ ] A VACUUM
> Without a filter on the key, all partitions are scanned.

### What is the risk of asynchronous replication on failover?
- [ ] The standby becomes read-only forever
- [x] The last committed transactions may not have reached the standby
- [ ] Indexes are dropped
- [ ] Nothing
> That window is replication lag.

## mistake: Partitioning small tables
Overhead with no pruning benefit. Partition tables that are large and have a clear key.

## mistake: Too many partitions
Thousands of partitions slow planning. Prefer monthly over hourly unless truly needed.

## study
- Partition an events table by month and automate creating next month's partition.
- Read the PostgreSQL high-availability chapter and draw primary + standby + failover.

## resources
- [PostgreSQL: table partitioning](https://www.postgresql.org/docs/current/ddl-partitioning.html) — official
- [PostgreSQL: high availability and replication](https://www.postgresql.org/docs/current/high-availability.html) — official
