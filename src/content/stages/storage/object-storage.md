id: object-storage
title: Object storage (S3, GCS, ADLS)
level: intermediate
summary: Keys, immutable objects, prefixes and delimiters: build a tiny object store to learn the model.
keywords: s3 gcs adls blob bucket key prefix etag immutable object storage multipart presigned

## explain
Object stores (Amazon S3, Google Cloud Storage, Azure Blob/ADLS) are the base layer of the modern data stack. The model is simple:

- A **bucket** holds **objects**. Each object = a **key** (a string like `raw/orders/2024-06-01/part-0.parquet`), the bytes, and metadata.
- There are **no real folders**: `/` in keys is just a character. "Listing a folder" means listing keys with a **prefix** (and optionally a delimiter).
- Objects are **immutable**: you replace the whole object; you cannot append or edit in place.
- Very cheap, very durable, effectively unlimited, but higher latency than a disk and **no cheap rename** (a rename is copy + delete).
- Access is controlled by IAM policies; **presigned URLs** give temporary access to one object.

Here you build a `MiniS3` to learn these rules, including why "rename" is not atomic.

## analogy
A giant coat-check: you hand over an item and get a ticket (key). You can fetch or replace that item, but you cannot reach inside it and change one sleeve.

## realWorld
Lakes, backups, ML datasets and warehouse external tables all live in object storage. Writing "temporary then rename" does not give atomic commits there; table formats such as Delta and Iceberg add transaction logs for this reason.

## takeaways
- Keys are flat strings; folders are a listing convention.
- Objects are immutable; updates replace the object.
- Rename = copy + delete, so it is not atomic.
- Use prefixes that match how you query, and avoid tiny objects.

## example: A MiniS3
```python
import hashlib

class MiniS3:
    def __init__(self):
        self.objects = {}
    def put(self, key, data: bytes):
        self.objects[key] = (data, hashlib.md5(data).hexdigest())
        return self.objects[key][1]          # ETag
    def get(self, key):
        return self.objects[key][0]
    def list(self, prefix="", delimiter=None):
        keys = sorted(k for k in self.objects if k.startswith(prefix))
        if not delimiter:
            return keys
        out = set()
        for k in keys:
            rest = k[len(prefix):]
            out.add(prefix + rest.split(delimiter)[0] + delimiter if delimiter in rest else k)
        return sorted(out)

s3 = MiniS3()
for k in ["raw/orders/2024-06-01/a.csv", "raw/orders/2024-06-02/b.csv", "raw/users/u.csv"]:
    s3.put(k, k.encode())
print(s3.list("raw/"))
print(s3.list("raw/", delimiter="/"))
```
With a delimiter, listing returns "common prefixes", which is how consoles show folders.

## example: Rename is copy + delete
```python
store = {"tmp/part-0": b"data"}
def rename(store, src, dst):
    store[dst] = store[src]     # step 1: copy (can fail midway)
    del store[src]              # step 2: delete
rename(store, "tmp/part-0", "final/part-0")
print(sorted(store))
```
Between the two steps both keys exist, and a crash leaves partial state, so there is no atomic directory rename.

## example: ETags detect changes
```python
import hashlib
a = hashlib.md5(b"hello").hexdigest()
b = hashlib.md5(b"hello!").hexdigest()
print(a, b, a == b)
```
Clients compare ETags (a content checksum for simple uploads) to detect modified objects and avoid re-downloading.

## challenge: easy
Create a `MiniS3`-like dict store `store`, put keys `a/1`, `a/2`, `b/1`, and set `keys` to the list of keys with prefix `a/`.

### hint
`sorted(k for k in store if k.startswith("a/"))`

### solution
```python
store = {"a/1": b"x", "a/2": b"y", "b/1": b"z"}
keys = sorted(k for k in store if k.startswith("a/"))
```

### check
```python
print(keys)
```

### explain
Prefix listing is the only "folder" operation an object store has.

## challenge: medium
Write `common_prefixes(keys, prefix)` returning the sorted set of next-level "folders" under a prefix. Set `result = common_prefixes(keys, "logs/")`.

### starter
```python
keys = ["logs/2024/a", "logs/2024/b", "logs/2025/c", "logs/readme", "data/x"]
def common_prefixes(keys, prefix):
    ...
# result = common_prefixes(keys, "logs/")
```

### hint
For keys that start with the prefix and contain another `/`, take the part up to and including that `/`.

### solution
```python
keys = ["logs/2024/a", "logs/2024/b", "logs/2025/c", "logs/readme", "data/x"]
def common_prefixes(keys, prefix):
    out = set()
    for k in keys:
        if k.startswith(prefix):
            rest = k[len(prefix):]
            if "/" in rest:
                out.add(prefix + rest.split("/")[0] + "/")
    return sorted(out)
result = common_prefixes(keys, "logs/")
```

### check
```python
print(result)
```

### explain
`logs/readme` is an object, not a folder, so it is not a prefix.

## quiz
### Does S3 have real folders?
- [ ] Yes, like a filesystem
- [x] No, keys are flat strings and folders are a display convention
- [ ] Only in the console
- [ ] Only for Parquet
> Prefix and delimiter produce the folder illusion.

### How do you modify one byte in an object?
- [ ] Seek and write
- [x] Upload a whole new object with the same key
- [ ] Append
- [ ] It is impossible to change objects ever
> Objects are replaced as a unit.

## mistake: Assuming atomic rename
Writers that "write to tmp then rename" can leave partial results visible. Use a commit protocol or a table format.

## mistake: Public buckets
Misconfigured public access is a classic data leak. Block public access and use IAM and presigned URLs.

## study
- Create a bucket in a free-tier or local emulator (MinIO or LocalStack) and upload with the CLI.
- Compare list performance for 10 vs 100,000 objects.

## resources
- [Amazon S3 user guide](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html) — official
- [MinIO docs](https://min.io/docs/minio/linux/index.html) — run S3 locally
