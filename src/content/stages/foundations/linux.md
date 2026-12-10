id: linux
title: Linux & the filesystem
level: beginner
summary: Understand paths, permissions and the "everything is a stream of text" idea that pipelines are built on.
keywords: linux unix permissions chmod path pipe stdin stdout grep sort awk

## explain
Almost every data platform runs on Linux: servers, containers, Airflow workers, Spark nodes. Three ideas matter most.

### 1. Paths and the filesystem tree
Everything hangs off one root `/`. `/data/orders.csv` is an **absolute** path; `../orders.csv` is **relative** to where you are. Python's `pathlib` models this exactly.

### 2. Permissions
Each file has an owner, a group and three permission sets (owner / group / others), each made of **r**ead (4), **w**rite (2) and e**x**ecute (1). `chmod 640 f` means owner `rw-` (4+2), group `r--` (4), others `---` (0). Secrets such as keys should never be world-readable.

### 3. Streams and pipes
Every program has **stdin**, **stdout** and **stderr**. A pipe `a | b` feeds a's stdout into b's stdin, so small tools combine into pipelines: `grep ERROR app.log | sort | uniq -c`. Data pipelines are the same idea at scale: each step reads records and writes records.

The browser Lab has no shell, so here you rebuild these ideas in Python: permission maths and a pipeline of generator "commands".

## analogy
A pipe is a conveyor belt between workers. Each worker does one small job (filter, sort, count) and hands the item on.

## realWorld
Debugging a failed job usually means SSH or `kubectl exec` into a Linux box, then `tail`, `grep` and `df -h` to find the error or a full disk.

## takeaways
- Absolute paths start with `/`; relative paths depend on the current directory.
- Permission bits: r=4, w=2, x=1, summed per owner/group/others.
- Pipes connect stdout of one program to stdin of the next.
- Exit code 0 means success; anything else means failure.

## example: Permission bits
```python
def explain_mode(mode):
    out = ""
    for shift in (6, 3, 0):
        bits = (mode >> shift) & 7
        out += ("r" if bits & 4 else "-") + ("w" if bits & 2 else "-") + ("x" if bits & 1 else "-")
    return out

for m in (0o755, 0o644, 0o600, 0o777):
    print(oct(m), explain_mode(m))
```
`0o755` is the usual mode for scripts and directories; `0o600` is right for private keys.

## example: A pipeline of commands as generators
```python
log = ["INFO start", "ERROR disk full", "INFO ok", "ERROR timeout", "ERROR disk full"]

def grep(pattern, lines):
    return (l for l in lines if pattern in l)

def sort(lines):
    return iter(sorted(lines))

def uniq_c(lines):
    prev, n = None, 0
    for l in lines:
        if l == prev:
            n += 1
        else:
            if prev is not None:
                yield f"{n} {prev}"
            prev, n = l, 1
    if prev is not None:
        yield f"{n} {prev}"

# grep ERROR | sort | uniq -c
for line in uniq_c(sort(grep("ERROR", log))):
    print(line)
```
Each stage consumes lines lazily, just like a shell pipe. `uniq` only collapses *adjacent* duplicates, which is why `sort` comes first.

## example: Paths with pathlib
```python
from pathlib import PurePosixPath
p = PurePosixPath("/data/raw/2024/orders.csv")
print(p.name, p.stem, p.suffix)
print(p.parent)
print(p.parts)
print(PurePosixPath("/data/raw") / "2024" / "orders.csv" == p)
```
Use `pathlib` instead of string concatenation; it handles separators for you.

## challenge: easy
Write `to_mode(text)` that converts a string like `"rwxr-xr--"` to an octal **string** such as `"754"`. Set `result = to_mode("rw-r-----")`.

### hint
Take the text three characters at a time and add 4/2/1 for each `r`/`w`/`x`.

### solution
```python
def to_mode(text):
    out = ""
    for i in range(0, 9, 3):
        chunk = text[i:i+3]
        out += str((4 if chunk[0] == "r" else 0) + (2 if chunk[1] == "w" else 0) + (1 if chunk[2] == "x" else 0))
    return out
result = to_mode("rw-r-----")
```

### check
```python
print(result)
print(to_mode("rwxr-xr-x"), to_mode("---------"))
```

### explain
Owner `rw-`=6, group `r--`=4, others `---`=0, so the mode is `640`.

## challenge: medium
Build the equivalent of `cut -d, -f2 | sort | uniq -c | sort -rn`. Given the list `rows` below, create `counts`: a list of strings like `"3 delivered"` ordered by count descending, then by value ascending.

```python
rows = ["1,delivered", "2,shipped", "3,delivered", "4,cancelled", "5,delivered", "6,shipped"]
```

### starter
```python
rows = ["1,delivered", "2,shipped", "3,delivered", "4,cancelled", "5,delivered", "6,shipped"]
# counts = ...
```

### hint
Take the 2nd comma-separated field of each row, count with `collections.Counter`, sort by `(-count, value)`.

### solution
```python
from collections import Counter
rows = ["1,delivered", "2,shipped", "3,delivered", "4,cancelled", "5,delivered", "6,shipped"]
c = Counter(r.split(",")[1] for r in rows)
counts = [f"{n} {v}" for v, n in sorted(c.items(), key=lambda kv: (-kv[1], kv[0]))]
```

### check
```python
print(counts)
```

### explain
The shell version needs `sort` before `uniq -c`; a Counter does the grouping in one pass.

## quiz
### What does `chmod 600 key.pem` do?
- [ ] Makes the file readable by everyone
- [x] Lets only the owner read and write it
- [ ] Makes the file executable
- [ ] Deletes the file
> 6 = 4+2 (read+write) for the owner; group and others get 0.

### Why must you `sort` before `uniq -c`?
- [ ] uniq cannot read text
- [x] uniq only collapses adjacent duplicate lines
- [ ] sort makes the file smaller
- [ ] It is only a convention
> Unsorted equal lines that are not neighbours are counted separately.

### What does exit code 0 mean?
- [ ] The program failed
- [x] The program succeeded
- [ ] No output was produced
- [ ] The program was killed
> Orchestrators and CI treat non-zero exit codes as failures.

## mistake: World-writable files
`chmod 777` "fixes" permission errors by removing all protection. Find the real owner/group problem instead.

## mistake: Hard-coded absolute paths
Scripts that assume `/home/me/data` break on every other machine. Pass paths in as arguments or environment variables.

## study
- Learn ten commands well: `ls cd cat head tail grep sort uniq wc find`.
- Practise on a real Linux shell (WSL on Windows, or any Linux VM) with a CSV file.
- Rewrite one pipeline in Python and compare.

## resources
- [The Linux Command Line (free book)](https://linuxcommand.org/tlcl.php) — beginner friendly
- [Python pathlib docs](https://docs.python.org/3/library/pathlib.html) — official
