id: complexity
title: Big-O and thinking about cost
level: beginner
summary: Count operations to see how solutions scale, and turn an O(n^2) approach into O(n) with a set.
keywords: big o complexity time space on on2 log n hash set nested loop interview scaling operations

## explain
**Big-O** describes how the amount of work grows as the input size `n` grows, ignoring constants.

| Class | Example | n = 1,000 |
|---|---|---|
| O(1) | dict lookup, list index | 1 |
| O(log n) | binary search | ~10 |
| O(n) | one pass over a list | 1,000 |
| O(n log n) | sorting | ~10,000 |
| O(n^2) | nested loop over the same list | 1,000,000 |

Python specifics that interviewers like: `x in list` is O(n) but `x in set` or `x in dict` is O(1) on average; `list.append` is amortised O(1); `list.insert(0, x)` and `pop(0)` are O(n); string concatenation in a loop can be O(n^2) (use `"".join`).

In an interview, say the complexity out loud, then ask "can I trade memory for time?" The usual improvement is a hash set or dict.

## analogy
Finding a name in a phone book: reading every page is O(n); opening in the middle and halving is O(log n); a pre-built index of names is O(1).

## realWorld
A pipeline matched 2 million orders against 2 million customers with a nested loop. It would take days. Loading the customers into a dict keyed by id made it a single pass that finishes in seconds.

## takeaways
- State the time and space complexity of every solution.
- Membership in a set or dict is O(1) on average; in a list it is O(n).
- Sorting is O(n log n); do it once, not inside a loop.
- Memory is the usual price for speed.

## example: Counting operations
```python
def count_pairs_loop(xs):
    ops = 0
    for i in range(len(xs)):
        for j in range(i + 1, len(xs)):
            ops += 1
    return ops
for n in (10, 100, 1000):
    print(n, count_pairs_loop(list(range(n))))
```
Multiplying n by 10 multiplies the work by about 100: the signature of O(n^2).

## example: O(n^2) versus O(n) duplicate check
```python
def has_dup_slow(xs):
    return any(xs[i] == xs[j] for i in range(len(xs)) for j in range(i + 1, len(xs)))
def has_dup_fast(xs):
    seen = set()
    for x in xs:
        if x in seen:
            return True
        seen.add(x)
    return False
data = [3, 1, 4, 1, 5]
print(has_dup_slow(data), has_dup_fast(data), has_dup_fast([1, 2, 3]))
```
Both give the same answer; the set version does one pass and uses O(n) extra memory.

## example: Hidden cost of string building
```python
parts = [str(i) for i in range(5)]
slow = ""
for p in parts:
    slow += p + ","
fast = ",".join(parts) + ","
print(slow == fast)
```
Repeated `+=` can copy the string each time on some implementations; `join` builds it once.

## challenge: easy
Set `ops` to the number of comparisons made by a nested loop comparing every pair (i < j) in a list of 50 items, computed by running the loop.

### hint
Increment a counter in the inner loop.

### solution
```python
n = 50
ops = 0
for i in range(n):
    for j in range(i + 1, n):
        ops += 1
```

### check
```python
print(ops)
```

### explain
n(n-1)/2 = 1225 pairs, which is O(n^2).

## challenge: medium
Write `common(a, b)` returning the sorted list of values present in both lists (no duplicates) in O(n + m) time using sets. Set `r = common([5, 1, 3, 3, 9], [3, 9, 9, 4, 1])`.

### hint
Set intersection, then `sorted`.

### solution
```python
def common(a, b):
    return sorted(set(a) & set(b))
r = common([5, 1, 3, 3, 9], [3, 9, 9, 4, 1])
```

### check
```python
print(r)
```

### explain
Building two sets is linear; the intersection is linear in the smaller set.

## quiz
### What is the average complexity of `x in some_set`?
- [ ] O(n)
- [x] O(1)
- [ ] O(log n)
- [ ] O(n^2)
> Sets are hash tables.

### Which operation on a Python list is O(n)?
- [ ] append
- [ ] Index access
- [x] insert(0, x)
- [ ] len
> Every element shifts one place.

## mistake: Calling `x in list` inside a loop
That is a hidden nested loop. Convert the list to a set first.

## mistake: Ignoring memory
A hash map that fits in memory for a million rows may not for a billion. State the trade-off.

## study
- Time `in list` against `in set` for 1 million items with `timeit`.
- For each solution you write this week, write its time and space complexity in a comment.

## resources
- [Python time complexity](https://wiki.python.org/moin/TimeComplexity) — operation costs
- [Big-O cheat sheet](https://www.bigocheatsheet.com/) — quick reference
