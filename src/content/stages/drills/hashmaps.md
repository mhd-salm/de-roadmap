id: hashmaps
title: Hash maps and counting patterns
level: beginner
summary: Solve two-sum, group anagrams and first-unique problems with dicts, sets and Counter.
keywords: hash map dict counter defaultdict two sum anagram group frequency first unique interview set

## explain
Most data interview problems reduce to three moves:
1. **Count** things: `collections.Counter`.
2. **Group** things: `defaultdict(list)` keyed by a canonical form (for anagrams, the sorted letters).
3. **Remember** what you have seen: a set or a dict from value to index.

### Two-sum pattern
To find two numbers that add to a target in one pass, keep a dict of value to index. For each number `x`, look up `target - x`. If present, you are done; otherwise store `x`. That is O(n) time and O(n) space, instead of the O(n^2) double loop.

### Canonical keys
Two words are anagrams if their sorted letters are equal. Use `tuple(sorted(word))` or `"".join(sorted(word))` as a dict key to group them.

## analogy
A cloakroom: you hand over a coat and get a ticket (key). Retrieval is immediate because the ticket tells the attendant exactly where to look.

## realWorld
Counting events per user, grouping log lines by request id, finding duplicate orders by (customer, date, total) are all counting and grouping with dicts. The same patterns run at scale as `GROUP BY` in SQL and `groupByKey` in Spark.

## takeaways
- Counter counts; defaultdict(list) groups.
- Use a canonical key to group equivalent items.
- Two-sum is "look up the complement" in a dict.
- Dict and set operations are O(1) on average.

## example: Two-sum in one pass
```python
def two_sum(nums, target):
    seen = {}
    for i, x in enumerate(nums):
        if target - x in seen:
            return [seen[target - x], i]
        seen[x] = i
    return None
print(two_sum([2, 7, 11, 15], 9), two_sum([3, 2, 4], 6), two_sum([1, 2], 10))
```
It returns indexes of the pair, or None.

## example: Group anagrams
```python
from collections import defaultdict
def group_anagrams(words):
    groups = defaultdict(list)
    for w in words:
        groups["".join(sorted(w))].append(w)
    return sorted(sorted(g) for g in groups.values())
print(group_anagrams(["eat", "tea", "tan", "ate", "nat", "bat"]))
```
Sorting the letters gives every anagram the same key.

## example: First non-repeating character
```python
from collections import Counter
def first_unique(s):
    counts = Counter(s)
    for i, ch in enumerate(s):
        if counts[ch] == 1:
            return i
    return -1
print(first_unique("leetcode"), first_unique("aabb"))
```
Count in one pass, then scan in order in a second pass.

## challenge: easy
Set `top` = the 2 most common words in `text` (lowercased, split on spaces) as a list of `(word, count)` tuples, ties broken by first appearance.

### starter
```python
text = "the cat and the dog and the bird"
```

### hint
`Counter(...).most_common(2)`; `Counter` keeps insertion order for ties.

### solution
```python
from collections import Counter
text = "the cat and the dog and the bird"
top = Counter(text.lower().split()).most_common(2)
```

### check
```python
print(top)
```

### explain
`most_common` is built for this exact question.

## challenge: medium
Write `longest_unique(s)` returning the length of the longest substring without repeating characters. Set `r = [longest_unique(x) for x in ("abcabcbb", "bbbbb", "pwwkew", "")]`.

### hint
Keep a dict of the last index of each character and move the window start.

### solution
```python
def longest_unique(s):
    last, start, best = {}, 0, 0
    for i, ch in enumerate(s):
        if ch in last and last[ch] >= start:
            start = last[ch] + 1
        last[ch] = i
        best = max(best, i - start + 1)
    return best
r = [longest_unique(x) for x in ("abcabcbb", "bbbbb", "pwwkew", "")]
```

### check
```python
print(r)
```

### explain
A dict of last positions lets the window jump forward in one step, making it O(n).

## quiz
### What is the complexity of the one-pass two-sum with a dict?
- [ ] O(n^2) time
- [x] O(n) time, O(n) space
- [ ] O(log n)
- [ ] O(1) space
> One pass, one dict lookup per element.

### What is a good key for grouping anagrams?
- [ ] The word length
- [x] The word's letters sorted
- [ ] The first letter
- [ ] The word's hash with a random seed
> All anagrams share the same sorted letters.

## mistake: Using a list for membership checks
`x in list` is O(n). Use a set when you only need membership.

## mistake: Mutating a list while iterating it
Elements get skipped. Build a new list or iterate over a copy.

## study
- Solve two-sum, group anagrams and first-unique from scratch twice, 24 hours apart.
- Explain each solution aloud with its time and space complexity.

## resources
- [Python collections](https://docs.python.org/3/library/collections.html) — Counter and defaultdict
- [NeetCode roadmap](https://neetcode.io/roadmap) — pattern-based practice
