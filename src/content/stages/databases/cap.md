id: cap
title: CAP, consistency & quorums
level: advanced
summary: Understand the CAP trade-off and compute quorum conditions (R + W > N) for replicated databases.
keywords: cap theorem consistency availability partition tolerance quorum replication eventual consistency pacelc raft

## explain
When a network **partition** splits replicas of a database, a system must choose:
- **Consistency (C)**: every read sees the latest write (or an error).
- **Availability (A)**: every request gets a (possibly stale) answer.
**CAP**: during a partition you can have C or A, not both. Partitions *will* happen on real networks, so the real choice is **CP vs AP**. **PACELC** adds: even without partitions there is a trade-off between **latency** and consistency.

- **CP-leaning**: single-primary relational databases, etcd/ZooKeeper (Raft/Paxos), Spanner: refuse or delay operations rather than return stale data.
- **AP-leaning**: Cassandra/DynamoDB (tunable), many caches: stay available, reconcile later (**eventual consistency**).

### Quorums
With **N** replicas, writes wait for **W** acknowledgements and reads query **R** replicas. If **R + W > N** every read set overlaps every write set, so a read sees the latest write (strong consistency for that key). Examples with N=3: W=2, R=2 → consistent; W=1, R=1 → fast but may read stale data.

For data engineers: know what consistency your sources give (a replica may lag, CDC from a replica can miss data), and design pipelines for **at-least-once and eventual** semantics.

## analogy
Two bank branches lose their phone line. They can refuse withdrawals until reconnected (consistent, unavailable) or keep serving with the last known balance (available, maybe inconsistent).

## realWorld
Reading from a PostgreSQL read replica right after a write may return old data (replication lag); critical reads go to the primary.

## takeaways
- Under a partition choose consistency or availability.
- R + W > N gives overlapping quorums.
- Eventual consistency needs conflict handling.
- Know your sources' guarantees when designing pipelines.

## example: Which (R, W) combinations are strongly consistent?
```sql
SELECT n, r, w, (r + w > n) AS strongly_consistent
FROM (VALUES (3)) AS ns(n)
CROSS JOIN generate_series(1, 3) AS r
CROSS JOIN generate_series(1, 3) AS w
ORDER BY r, w;
```
For N=3, combinations such as (2,2), (1,3) and (3,1) overlap; (1,1) can read stale data.

## example: Fault tolerance of a quorum
```sql
SELECT n, (n / 2 + 1) AS majority, n - (n / 2 + 1) AS failures_tolerated
FROM generate_series(1, 7) AS n ORDER BY n;
```
A majority quorum needs ⌊N/2⌋+1 nodes, so 3 nodes tolerate 1 failure and 5 tolerate 2. Even sizes add cost without extra tolerance (4 tolerates only 1).

## example: Last-write-wins loses data
```sql
CREATE TEMP TABLE writes (replica text, ts int, val text);
INSERT INTO writes VALUES ('A', 100, 'cart: [book]'), ('B', 101, 'cart: [pen]');
SELECT val AS lww_winner FROM writes ORDER BY ts DESC LIMIT 1;
```
Two concurrent updates to a shopping cart: last-write-wins keeps only one, losing the book. AP systems need merges (CRDTs) or application-level conflict resolution.

## challenge: easy ordered
Return `majority` for N = 5 as a single column: floor(5/2)+1.

### solution
```sql
SELECT (5 / 2 + 1) AS majority;
```

## challenge: medium ordered
For N = 5 list every `(r, w)` pair (1..5 each) that is strongly consistent (r + w > 5) with the **lowest total r + w**; return `r`, `w` ordered by r.

### solution
```sql
SELECT r, w FROM generate_series(1, 5) r, generate_series(1, 5) w
WHERE r + w = 6 ORDER BY r;
```

## quiz
### What does CAP say?
- [ ] You can have all three always
- [x] During a network partition you must choose between consistency and availability
- [ ] Consistency is impossible
- [ ] Partitions never happen
> Partition tolerance is not optional in distributed systems.

### Condition for strong consistency with quorums?
- [ ] R = W
- [x] R + W > N
- [ ] R < W
- [ ] N is even
> Read and write sets must overlap.

## mistake: Reading from replicas for read-after-write needs
Replication lag returns stale data. Route those reads to the primary.

## mistake: Assuming "eventual" means "soon"
Define and monitor the staleness bound you can accept.

## study
- Check the consistency options of DynamoDB or Cassandra and map them to R and W.
- Measure replica lag on a PostgreSQL replica with `pg_stat_replication`.

## resources
- [CAP twelve years later (Brewer)](https://www.infoq.com/articles/cap-twelve-years-later-how-the-rules-have-changed/) — clarifications
- [Designing Data-Intensive Applications](https://dataintensive.net/) — replication and consistency chapters
