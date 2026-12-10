id: arrays-strings
title: Arrays, strings, two pointers & sliding window
level: intermediate
summary: Solve sequence problems in linear time with two pointers, sliding windows and prefix sums.
keywords: two pointers sliding window prefix sum array string palindrome subarray interview linear time

## explain
Three patterns turn nested loops into single passes.

### Two pointers
On **sorted** data, put one pointer at each end and move them inward based on a comparison. Example: find a pair summing to a target. If the sum is too small, move the left pointer right; if too big, move the right pointer left. O(n) time, O(1) space.

### Sliding window
Maintain a window `[left, right]` and its running state (sum, counts). Expand right; shrink left while the window violates a rule. Each element enters and leaves once: O(n).

### Prefix sums
`prefix[i]` = sum of the first `i` items. The sum of `nums[a:b]` is `prefix[b] - prefix[a]`, so any range sum is O(1) after an O(n) build. The same idea shows up as cumulative sums in SQL windows.

Also remember **in-place filtering** with a write index to remove items without extra memory.

## analogy
A caterpillar: the head moves forward to take in new leaves; the tail moves up when the caterpillar gets too long.

## realWorld
"Highest total sales in any 7-day period" is a sliding window. "Sum of a metric between two timestamps" is a prefix sum. Both appear constantly in time-series feature building.

## takeaways
- Two pointers need sorted data (or a symmetric structure like a palindrome).
- A sliding window keeps running state; adjust it incrementally.
- Prefix sums answer range-sum queries in O(1).
- Aim for one pass.

## example: Two pointers on a sorted list
```python
def pair_sum(sorted_nums, target):
    i, j = 0, len(sorted_nums) - 1
    while i < j:
        s = sorted_nums[i] + sorted_nums[j]
        if s == target: return (sorted_nums[i], sorted_nums[j])
        if s < target: i += 1
        else: j -= 1
    return None
print(pair_sum([1, 3, 4, 6, 8, 11], 10), pair_sum([1, 2, 3], 100))
```
Each step discards one candidate, so it is linear.

## example: Fixed-size sliding window maximum sum
```python
def best_window(nums, k):
    window = sum(nums[:k])
    best = window
    for i in range(k, len(nums)):
        window += nums[i] - nums[i - k]
        best = max(best, window)
    return best
print(best_window([2, 1, 5, 1, 3, 2], 3))
```
Add the new element and subtract the one leaving instead of re-summing.

## example: Prefix sums for range queries
```python
from itertools import accumulate
nums = [3, 1, 4, 1, 5, 9, 2, 6]
prefix = [0] + list(accumulate(nums))
def range_sum(a, b):
    return prefix[b] - prefix[a]
print(range_sum(2, 5), sum(nums[2:5]))
```
The leading 0 makes `prefix[b] - prefix[a]` work for ranges starting at index 0.

## challenge: easy
Write `is_palindrome(s)` using two pointers, ignoring case and non-alphanumeric characters. Set `r` for `"A man, a plan, a canal: Panama"`, `"race a car"` and `""`.

### hint
Skip characters where `not ch.isalnum()` while moving the pointers inward.

### solution
```python
def is_palindrome(s):
    i, j = 0, len(s) - 1
    while i < j:
        while i < j and not s[i].isalnum(): i += 1
        while i < j and not s[j].isalnum(): j -= 1
        if s[i].lower() != s[j].lower(): return False
        i += 1
        j -= 1
    return True
r = [is_palindrome(x) for x in ("A man, a plan, a canal: Panama", "race a car", "")]
```

### check
```python
print(r)
```

### explain
O(n) time and O(1) extra space, unlike building a cleaned reversed copy.

## challenge: medium
Write `shortest_subarray(target, nums)` returning the length of the shortest contiguous subarray (positive numbers) with sum at least `target`, or 0 if none. Set `r` for `(7, [2,3,1,2,4,3])`, `(4, [1,4,4])` and `(100, [1,2,3])`.

### hint
Expand `right`, then shrink `left` while the sum is still at least the target.

### solution
```python
def shortest_subarray(target, nums):
    left = total = 0
    best = float("inf")
    for right, x in enumerate(nums):
        total += x
        while total >= target:
            best = min(best, right - left + 1)
            total -= nums[left]
            left += 1
    return 0 if best == float("inf") else best
r = [shortest_subarray(7, [2, 3, 1, 2, 4, 3]), shortest_subarray(4, [1, 4, 4]), shortest_subarray(100, [1, 2, 3])]
```

### check
```python
print(r)
```

### explain
Each index moves left or right at most once: 2n steps in total.

## quiz
### When can you use the two-pointer pair-sum technique?
- [ ] On any list
- [x] When the data is sorted
- [ ] Only on strings
- [ ] When values are unique primes
> Sortedness tells you which pointer to move.

### What does a prefix-sum array give you?
- [ ] Sorted data
- [x] O(1) range-sum queries after O(n) preparation
- [ ] The maximum element
- [ ] Unique values
> sum(a..b) = prefix[b] - prefix[a].

## mistake: Re-summing the window each step
It makes a sliding window O(n*k). Add the entering item and subtract the leaving one.

## mistake: Off-by-one in slices
Keep a convention (`[a, b)` half-open) and test with tiny inputs and empty input.

## study
- Solve palindrome, pair sum, best window and shortest subarray without hints.
- Write each as a single pass and say why it is O(n).

## resources
- [NeetCode: two pointers & sliding window](https://neetcode.io/roadmap) — pattern lessons
- [Python itertools.accumulate](https://docs.python.org/3/library/itertools.html#itertools.accumulate) — prefix sums
