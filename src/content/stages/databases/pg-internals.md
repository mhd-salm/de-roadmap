id: pg-internals
title: PostgreSQL internals: MVCC & WAL
level: advanced
summary: See row versions (xmin, ctid), how UPDATE creates new tuples, and why VACUUM and the WAL exist.
keywords: mvcc xmin xmax ctid vacuum dead tuples wal transaction isolation snapshot bloat autovacuum heap

## explain
### MVCC: multi-version concurrency control
PostgreSQL never overwrites a row in place. An `UPDATE` writes a **new row version** (tuple) and marks the old one as expired; a `DELETE` just marks the version as deleted. Each version records which transaction created it (**xmin**) and which removed it (**xmax**). A transaction sees a **snapshot**: only versions created by already-committed transactions and not yet deleted from its point of view.

Result: **readers never block writers and writers never block readers.**

### Consequences
- Old versions (**dead tuples**) pile up until **VACUUM** (run automatically by autovacuum) reclaims their space for reuse. Neglected tables suffer **bloat**.
- Each row has a physical address **ctid** (page, slot); an update changes it.
- Long-running transactions hold back vacuum from removing old versions.

### WAL: write-ahead log
Before changing data files, PostgreSQL writes the change to the **WAL** and flushes it on commit. After a crash it replays the WAL to recover committed work. The same log feeds **replication** and **point-in-time recovery**.

### Isolation levels
`READ COMMITTED` (default): each statement sees data committed before it started. `REPEATABLE READ`: the whole transaction uses one snapshot. `SERIALIZABLE`: as if transactions ran one at a time (may abort with serialisation errors; retry).

## analogy
A shared document where nobody erases text: edits are new lines with an author and time, old lines are struck through, and a cleaner (VACUUM) later removes struck-through lines nobody can still see.

## realWorld
"My table is 10x bigger than its data" is usually bloat from heavy updates plus a blocked autovacuum; "idle in transaction" sessions are a classic cause.

## takeaways
- UPDATE = insert new version + expire old one.
- xmin/xmax/ctid expose versions; snapshots decide visibility.
- VACUUM reclaims dead tuples; avoid long transactions.
- The WAL provides durability, recovery and replication.

## example: UPDATE creates a new row version
```sql
CREATE TEMP TABLE acct (id int PRIMARY KEY, balance int);
INSERT INTO acct VALUES (1, 100);
SELECT ctid::text AS location_before FROM acct;
UPDATE acct SET balance = 150 WHERE id = 1;
SELECT ctid::text AS location_after, balance FROM acct;
```
The row's physical location (`ctid`) changed: the update wrote a new tuple instead of overwriting the old one.

## example: xmin shows who created the version
```sql
CREATE TEMP TABLE t (id int, v text);
INSERT INTO t VALUES (1, 'a');
SELECT xmin::text AS created_by_before FROM t;
UPDATE t SET v = 'b';
SELECT xmin::text AS created_by_after FROM t;
SELECT (SELECT xmin::text FROM t) <> (SELECT '0') AS has_version_info;
```
After the update the visible version has a different `xmin`: it was created by the updating transaction.

## example: Snapshots in a transaction
```sql
CREATE TEMP TABLE c (n int);
INSERT INTO c VALUES (1);
COMMIT;   -- end the implicit transaction of this script
BEGIN;
INSERT INTO c VALUES (2);
SELECT COUNT(*) AS inside_transaction FROM c;
ROLLBACK;
SELECT COUNT(*) AS after_rollback FROM c;
```
The inserted row was visible inside its own transaction and vanished on rollback: its version was never committed, so no one else could see it.

## challenge: easy ordered
Create a temp table `k(id int, v int)` with one row (1, 10), update `v` to 20, and return `v` as the only column of the final result.

### solution
```sql
CREATE TEMP TABLE k (id int, v int);
INSERT INTO k VALUES (1, 10);
UPDATE k SET v = 20 WHERE id = 1;
SELECT v FROM k;
```

## challenge: medium ordered
Show that a rolled-back change leaves no trace: create temp table `r(n int)` with row 1, then `BEGIN; INSERT 2; DELETE n = 1; ROLLBACK;` and return `n` ordered.

### solution
```sql
CREATE TEMP TABLE r (n int);
INSERT INTO r VALUES (1);
COMMIT;
BEGIN;
INSERT INTO r VALUES (2);
DELETE FROM r WHERE n = 1;
ROLLBACK;
SELECT n FROM r ORDER BY n;
```

## quiz
### What does an UPDATE do in PostgreSQL?
- [ ] Overwrites the row in place
- [x] Writes a new row version and expires the old one
- [ ] Locks the table
- [ ] Moves the row to another table
> Old versions remain until VACUUM removes them.

### Why can long-running transactions cause bloat?
- [ ] They use too much CPU
- [x] They keep old row versions visible, so VACUUM cannot remove them
- [ ] They disable indexes
- [ ] They corrupt WAL
> Dead tuples are only removable when no snapshot needs them.

### What is the WAL for?
- [ ] Caching queries
- [x] Durability, crash recovery and replication
- [ ] Storing indexes
- [ ] Compressing tables
> Changes are logged before data files are modified.

## mistake: Leaving transactions open
Sessions that are "idle in transaction" block cleanup and hold locks. Always commit or roll back, and set timeouts.

## mistake: Disabling autovacuum
Short-term it saves I/O; long-term it creates bloat and transaction-ID wraparound risk. Tune it instead.

## study
- Run `SELECT ctid, xmin, xmax, * FROM tablename;` before and after updates.
- Read the PostgreSQL MVCC chapter and explain READ COMMITTED vs REPEATABLE READ.

## resources
- [PostgreSQL: concurrency control (MVCC)](https://www.postgresql.org/docs/current/mvcc.html) — official
- [PostgreSQL: write-ahead logging](https://www.postgresql.org/docs/current/wal-intro.html) — official
