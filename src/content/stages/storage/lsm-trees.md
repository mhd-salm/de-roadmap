id: lsm-trees
title: LSM trees and storage engines
level: advanced
summary: Build a tiny log-structured store with a memtable, sorted files, tombstones, compaction and a Bloom filter to see why write-heavy databases work the way they do.
keywords: lsm tree memtable sstable wal compaction bloom filter tombstone rocksdb cassandra b-tree write amplification storage engine

## explain
Two families of storage engines:

- **B-tree** (Postgres, MySQL InnoDB): data lives in sorted pages updated **in place**. Reads are predictable (a few page reads); random writes touch many pages.
- **LSM tree** (Cassandra, RocksDB, LevelDB, HBase, ClickHouse parts, Kafka-style logs): writes are **appended** and batched.

### How an LSM works
1. A write goes to the **write-ahead log (WAL)** for durability and into an in-memory sorted **memtable**.
2. When the memtable is full it is flushed to disk as an immutable sorted file, an **SSTable**.
3. A read checks the memtable, then SSTables from **newest to oldest**; the first hit wins.
4. A delete writes a **tombstone** marker (the old value still sits in older files).
5. Background **compaction** merges SSTables, keeps only the newest version of each key and drops tombstones once safe, so reads do not slow down forever.
6. A **Bloom filter** per SSTable answers "this key is definitely not here" cheaply, so most files are skipped during reads.

### Trade-offs
- **Write amplification**: compaction rewrites data several times.
- **Read amplification**: a read may check several files.
- **Space amplification**: old versions linger until compaction.
LSM favours write-heavy workloads; B-trees favour read-heavy, point-lookup workloads.

## analogy
An LSM is a stack of sorted notebooks. You scribble new entries on a scratch pad (memtable), file it as a fresh sorted notebook when it is full, and occasionally merge notebooks to keep the stack short. To look something up you check the newest notebook first.

## realWorld
Cassandra, RocksDB (inside Kafka Streams, Flink state and many databases) and ClickHouse parts use these ideas. Knowing compaction and tombstones explains slow reads after many deletes and why disk usage spikes during compaction.

## takeaways
- LSM turns random writes into sequential appends plus background merging.
- Reads check newest to oldest; Bloom filters skip files.
- Deletes are tombstones until compaction.
- You pay for fast writes with write, read and space amplification.

## example: A mini LSM store
```python
class MiniLSM:
    def __init__(self, memtable_limit=3):
        self.mem, self.tables, self.limit = {}, [], memtable_limit   # tables: newest first
    def put(self, k, v):
        self.mem[k] = v
        if len(self.mem) >= self.limit:
            self.flush()
    def delete(self, k):
        self.put(k, None)                           # tombstone
    def flush(self):
        self.tables.insert(0, sorted(self.mem.items()))
        self.mem = {}
    def get(self, k):
        if k in self.mem:
            return self.mem[k]
        for t in self.tables:
            for key, v in t:
                if key == k:
                    return v
        return None
db = MiniLSM()
for k, v in [("a", 1), ("b", 2), ("c", 3), ("a", 10), ("d", 4)]:
    db.put(k, v)
db.delete("b")
print(db.get("a"), db.get("b"), db.get("d"), len(db.tables), db.mem)
```
The newest value for "a" wins (10) and "b" reads as deleted (None) because its tombstone sits in the newest file. The delete filled the memtable, so it flushed: two files, an empty memtable (`10 None 4 2 {}`).

## example: Compaction
```python
def compact(tables):
    """tables: newest first, each a sorted list of (key, value). Keep the newest version, drop tombstones."""
    merged = {}
    for t in reversed(tables):              # oldest first so newer values overwrite
        for k, v in t:
            merged[k] = v
    return sorted((k, v) for k, v in merged.items() if v is not None)
tables = [[("a", 10), ("b", None)], [("a", 1), ("b", 2), ("c", 3)]]
print(compact(tables))
print(sum(len(t) for t in tables), "entries ->", len(compact(tables)))
```
Five stored entries compact to two live keys, which is the space reclaimed.

## example: A Bloom filter
```python
import hashlib
class Bloom:
    def __init__(self, bits=64, hashes=3):
        self.bits, self.hashes, self.arr = bits, hashes, 0
    def _positions(self, key):
        for i in range(self.hashes):
            h = hashlib.sha256(f"{i}:{key}".encode()).digest()
            yield int.from_bytes(h[:4], "big") % self.bits
    def add(self, key):
        for p in self._positions(key):
            self.arr |= 1 << p
    def might_contain(self, key):
        return all(self.arr >> p & 1 for p in self._positions(key))
b = Bloom()
for k in ["apple", "banana", "cherry"]:
    b.add(k)
print([b.might_contain(k) for k in ("apple", "cherry")], b.might_contain("zebra"))
```
A "False" answer is always correct (skip this file). A "True" answer may be a false positive, so the file is then read to be sure. Real filters size the bit array for a target false-positive rate.

## challenge: easy
Write `latest(tables, key)` that looks through `tables` (newest first, each a list of `(key, value)`) and returns the first value found for the key, or `None` if absent. Set `r = [latest(tables, k) for k in ("a", "b", "z")]`.

### starter
```python
tables = [[("a", 9)], [("a", 1), ("b", 2)]]
```

### hint
Loop through the tables in order and return on the first match.

### solution
```python
tables = [[("a", 9)], [("a", 1), ("b", 2)]]
def latest(tables, key):
    for t in tables:
        for k, v in t:
            if k == key:
                return v
    return None
r = [latest(tables, k) for k in ("a", "b", "z")]
```

### check
```python
print(r)
```

### explain
Newest-first order is what makes updates and deletes work without rewriting old files.

## challenge: medium
Write `compact(tables)` as in the example (newest first in, sorted live key/value pairs out, tombstone `None` removes the key). Set `r = compact(sample)`.

### starter
```python
sample = [[("b", None), ("c", 30)], [("a", 1), ("b", 2), ("c", 3), ("d", 4)]]
```

### hint
Apply the oldest table first so newer ones overwrite it, then drop the keys whose final value is `None`.

### solution
```python
sample = [[("b", None), ("c", 30)], [("a", 1), ("b", 2), ("c", 3), ("d", 4)]]
def compact(tables):
    merged = {}
    for t in reversed(tables):
        for k, v in t:
            merged[k] = v
    return sorted((k, v) for k, v in merged.items() if v is not None)
r = compact(sample)
```

### check
```python
print(r)
```

### explain
The tombstone for "b" cancels the older value, and then the tombstone itself disappears.

## quiz
### Why are LSM writes fast?
- [ ] They skip durability
- [x] They are appended to a log and memory, then flushed sequentially in batches
- [ ] They avoid sorting
- [ ] They write to RAM only
> Sequential I/O is much cheaper than random in-place updates.

### What does a Bloom filter tell you?
- [ ] The exact value of a key
- [x] That a key is definitely absent, or possibly present
- [ ] How many keys exist
- [ ] Which file is newest
> It avoids reading files that cannot contain the key.

### Why can reads get slow after many deletes?
- [ ] Deletes remove indexes
- [x] Tombstones and old versions accumulate until compaction
- [ ] The WAL fills
- [ ] Bloom filters stop working
> Scans must step over tombstones.

## mistake: Treating deletes as immediate space reclaim
In an LSM the space returns only after compaction. Plan for it.

## mistake: Picking LSM for read-heavy point lookups without testing
B-trees can win there. Benchmark with your workload.

## study
- Extend the mini store with a WAL list and replay it after a "crash".
- Read how RocksDB describes leveled and tiered compaction.

## resources
- [RocksDB wiki](https://github.com/facebook/rocksdb/wiki) — compaction and Bloom filters
- [Designing Data-Intensive Applications](https://dataintensive.net/) — chapter 3
