id: table-formats
title: Table formats (Delta, Iceberg, Hudi)
level: advanced
summary: Understand transaction logs over immutable files: ACID commits, snapshots and time travel, built from scratch.
keywords: delta iceberg hudi transaction log acid snapshot time travel manifest commit optimistic concurrency

## explain
Parquet files in object storage are immutable and have no transactions. **Table formats** add a **metadata/transaction layer** on top:

- A table is a **log of commits**; each commit lists data files **added** and **removed**.
- The current table = replay the log (files added minus files removed).
- **Atomic commits**: a commit becomes visible only when its log entry is written, so readers never see half-written data.
- **Time travel**: read the table as of an older version by replaying fewer commits.
- **Optimistic concurrency**: two writers try to commit version N+1; one wins, the other retries or fails.
- Also: schema evolution, `MERGE`/`UPDATE`/`DELETE` (by rewriting files), compaction, partition evolution (Iceberg).

**Delta Lake** (JSON log in `_delta_log/`), **Apache Iceberg** (metadata files + manifests + snapshots) and **Apache Hudi** differ in design details but share this idea.

You will build a mini transaction log with atomic versions and time travel.

## analogy
A bank ledger: balances are never overwritten; every transaction is appended, and any past balance can be reconstructed by replaying entries up to a date.

## realWorld
Databricks (Delta), Snowflake/Athena/Trino/Spark (Iceberg) and many lakehouse tools use these to get warehouse-like reliability on cheap object storage.

## takeaways
- Data files stay immutable; the log defines which files make up the table.
- Commits are atomic: write files first, then the log entry.
- Snapshots enable time travel and consistent reads.
- Concurrent writers use optimistic concurrency with retries.

## example: A mini transaction log
```python
class MiniTable:
    def __init__(self):
        self.log = []                    # list of {"add": [...], "remove": [...]}
    def commit(self, add=(), remove=()):
        self.log.append({"add": list(add), "remove": list(remove)})
        return len(self.log) - 1         # version number
    def files(self, version=None):
        live = []
        for entry in self.log[: None if version is None else version + 1]:
            live = [f for f in live if f not in entry["remove"]] + entry["add"]
        return live

t = MiniTable()
t.commit(add=["f1.parquet", "f2.parquet"])
t.commit(add=["f3.parquet"])
t.commit(add=["f4.parquet"], remove=["f1.parquet", "f2.parquet"])   # compaction
print(t.files())
print(t.files(version=1))
```
Compaction removed two small files and added one big one, yet version 1 still shows the old files (time travel).

## example: Optimistic concurrency
```python
class Table:
    def __init__(self):
        self.version = 0
    def commit(self, based_on):
        if based_on != self.version:
            raise RuntimeError(f"conflict: table is at v{self.version}, you read v{based_on}")
        self.version += 1
        return self.version

t = Table()
a = t.version; b = t.version          # two writers read v0
print(t.commit(a))
try:
    t.commit(b)
except RuntimeError as e:
    print(e)
```
The second writer must re-read, re-check for conflicts and retry.

## example: Updates rewrite files
```python
files = {"f1": [("a", 1), ("b", 2)], "f2": [("c", 3)]}
def update_row(files, key, new_value):
    new_files = {}
    for name, rows in files.items():
        if any(k == key for k, _ in rows):
            new_files[name + "'"] = [(k, new_value if k == key else v) for k, v in rows]   # rewrite
        else:
            new_files[name] = rows                                                        # untouched
    return new_files
print(update_row(files, "b", 99))
```
A row-level update is implemented as rewriting the affected file(s), then committing the swap in the log.

## challenge: easy
Using the `MiniTable` class (define it yourself), commit two adds and set `current` to the list of live files.

### starter
```python
class MiniTable:
    def __init__(self):
        self.log = []
    def commit(self, add=(), remove=()):
        self.log.append({"add": list(add), "remove": list(remove)})
        return len(self.log) - 1
    def files(self, version=None):
        live = []
        for entry in self.log[: None if version is None else version + 1]:
            live = [f for f in live if f not in entry["remove"]] + entry["add"]
        return live

t = MiniTable()
# commit "a.parquet", then "b.parquet", then set current
```

### hint
`t.commit(add=["a.parquet"])` then `t.commit(add=["b.parquet"])`; `current = t.files()`.

### solution
```python
class MiniTable:
    def __init__(self):
        self.log = []
    def commit(self, add=(), remove=()):
        self.log.append({"add": list(add), "remove": list(remove)})
        return len(self.log) - 1
    def files(self, version=None):
        live = []
        for entry in self.log[: None if version is None else version + 1]:
            live = [f for f in live if f not in entry["remove"]] + entry["add"]
        return live

t = MiniTable()
t.commit(add=["a.parquet"])
t.commit(add=["b.parquet"])
current = t.files()
```

### check
```python
print(current)
```

### explain
The table is nothing but the replayed log.

## challenge: medium
Write `files_as_of(log, version)` that returns the sorted live files after replaying commits `0..version`. Use the `log` provided. Set `old = files_as_of(log, 1)` and `now = files_as_of(log, 3)`.

### starter
```python
log = [
    {"add": ["a"], "remove": []},
    {"add": ["b"], "remove": []},
    {"add": ["c"], "remove": ["a"]},
    {"add": ["d"], "remove": ["b", "c"]},
]
def files_as_of(log, version):
    ...
```

### hint
Keep a set; for each entry remove then add.

### solution
```python
log = [
    {"add": ["a"], "remove": []},
    {"add": ["b"], "remove": []},
    {"add": ["c"], "remove": ["a"]},
    {"add": ["d"], "remove": ["b", "c"]},
]
def files_as_of(log, version):
    live = set()
    for e in log[: version + 1]:
        live -= set(e["remove"])
        live |= set(e["add"])
    return sorted(live)
old = files_as_of(log, 1)
now = files_as_of(log, 3)
```

### check
```python
print(old, now)
```

### explain
This is how `VERSION AS OF` / `TIMESTAMP AS OF` queries work in Delta and Iceberg.

## quiz
### What makes a commit atomic in a table format?
- [ ] Object storage supports transactions
- [x] The commit is a single log entry that becomes visible only once written
- [ ] Files are encrypted
- [ ] Locks on every file
> Readers use the log, so they see all of a commit or none.

### How is a row UPDATE done on immutable Parquet?
- [ ] In-place edit
- [x] Rewrite affected files and commit the swap (or use delete files/deletion vectors)
- [ ] It cannot be done
- [ ] Append to the Parquet file
> Files are immutable; the log chooses which ones count.

## mistake: Never compacting
Frequent small writes create thousands of small files. Run compaction (OPTIMIZE / rewrite_data_files) regularly.

## mistake: Never vacuuming
Old files kept for time travel cost storage. Set retention and run VACUUM / expire snapshots, but not shorter than your longest reader.

## study
- Read the Delta protocol overview and find the equivalents of `add` and `remove`.
- Try Iceberg or Delta in a local DuckDB/Spark setup and use time travel.

## resources
- [Delta Lake documentation](https://docs.delta.io/latest/index.html) — official
- [Apache Iceberg docs](https://iceberg.apache.org/docs/latest/) — official
