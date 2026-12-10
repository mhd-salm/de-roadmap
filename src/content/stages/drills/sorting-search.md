id: sorting-search
title: Sorting, binary search & intervals
level: intermediate
summary: Sort with keys, binary-search sorted data, merge overlapping intervals and find top-k with a heap.
keywords: sorting binary search bisect intervals merge heapq top k interview sorted key lower bound

## explain
**Sort first** is a powerful move: it costs O(n log n) and often makes the rest a single pass.

- `sorted(items, key=..., reverse=...)` is stable: equal keys keep their original order, so you can sort by several keys by sorting repeatedly or using a tuple key.
- **Binary search** on sorted data takes O(log n). Use the `bisect` module: `bisect_left(a, x)` returns the first index where `x` could be inserted keeping order (the lower bound). To search for the first value `>= x`, check `a[i]` at that index.
- **Merging intervals**: sort by start; walk through; if the next start is `<=` the current end, extend the end with `max`; otherwise start a new interval. Used for overlapping time ranges, session merging and coverage.
- **Top-k**: `heapq.nlargest(k, items, key=...)` is O(n log k) and uses O(k) memory. Better than sorting everything when k is small.

## analogy
Merging intervals is tidying a calendar: line meetings up by start time, then glue together any that overlap.

## realWorld
Combining overlapping maintenance windows, finding the total time a user was active from event ranges, and listing the 10 biggest customers from millions of rows are all these patterns.

## takeaways
- Sorting first often simplifies the problem.
- Binary search needs sorted data and runs in O(log n).
- Interval merging: sort by start, extend or open a new interval.
- Use a heap for top-k on large inputs.

## example: Sorting by several keys
```python
people = [("ana", 30), ("bob", 25), ("cy", 30), ("di", 25)]
print(sorted(people, key=lambda p: (-p[1], p[0])))
```
Sort by age descending, then by name ascending, using a tuple key.

## example: Binary search with bisect
```python
from bisect import bisect_left
a = [1, 3, 3, 5, 8, 13]
def first_at_least(a, x):
    i = bisect_left(a, x)
    return a[i] if i < len(a) else None
print(bisect_left(a, 3), first_at_least(a, 4), first_at_least(a, 100))
```
`bisect_left` finds the first position of 3; the lookup for 4 returns the next larger value, 5.

## example: Merge intervals
```python
def merge(intervals):
    out = []
    for s, e in sorted(intervals):
        if out and s <= out[-1][1]:
            out[-1][1] = max(out[-1][1], e)
        else:
            out.append([s, e])
    return out
print(merge([[1, 3], [8, 10], [2, 6], [15, 18], [17, 20]]))
```
Sorting by start guarantees overlaps are adjacent.

## example: Top-k with a heap
```python
import heapq
sales = {"a": 50, "b": 90, "c": 20, "d": 75, "e": 60}
print(heapq.nlargest(3, sales.items(), key=lambda kv: kv[1]))
```
The heap keeps only k candidates in memory.

## challenge: easy
Sort `rows` (name, score) by score descending, then name ascending, and set `names` to the list of names.

### starter
```python
rows = [("zed", 70), ("amy", 90), ("bo", 70), ("cat", 90)]
```

### hint
`key=lambda r: (-r[1], r[0])`

### solution
```python
rows = [("zed", 70), ("amy", 90), ("bo", 70), ("cat", 90)]
names = [n for n, _ in sorted(rows, key=lambda r: (-r[1], r[0]))]
```

### check
```python
print(names)
```

### explain
A tuple key expresses multi-level ordering in one line.

## challenge: medium
Write `total_covered(intervals)` returning the total length covered by the union of `[start, end]` intervals (overlaps counted once). Set `r = total_covered([[1, 4], [3, 6], [8, 10], [9, 9.5]])`.

### hint
Merge first, then sum `end - start`.

### solution
```python
def total_covered(intervals):
    merged = []
    for s, e in sorted(intervals):
        if merged and s <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    return sum(e - s for s, e in merged)
r = total_covered([[1, 4], [3, 6], [8, 10], [9, 9.5]])
```

### check
```python
print(r)
```

### explain
The union is [1,6] and [8,10], so 5 + 2 = 7.

## quiz
### What does `bisect_left(a, x)` return?
- [ ] The count of x
- [x] The first index where x can be inserted keeping the list sorted
- [ ] The index of the last x
- [ ] Always 0
> It is the lower bound.

### Why sort intervals by start before merging?
- [ ] To remove duplicates
- [x] So any overlapping intervals appear next to each other
- [ ] To make them shorter
- [ ] Python requires it
> One pass then suffices.

## mistake: Binary search on unsorted data
The result is meaningless. Verify or sort first.

## mistake: Sorting everything for top-3 of a billion rows
Use a heap (nlargest) or a database `ORDER BY ... LIMIT` that can do it efficiently.

## study
- Implement binary search by hand once, then use bisect.
- Solve "merge intervals" and "meeting rooms" from scratch.

## resources
- [Python bisect](https://docs.python.org/3/library/bisect.html) — official
- [Python heapq](https://docs.python.org/3/library/heapq.html) — official
