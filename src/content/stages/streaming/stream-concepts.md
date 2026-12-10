id: stream-concepts
title: Streaming concepts: time, windows, watermarks
level: intermediate
summary: Event time vs processing time, tumbling and sliding windows, and watermarks for late data, simulated in Python.
keywords: streaming event time processing time window tumbling sliding session watermark late data out of order

## explain
Batch processes a bounded dataset; **streaming** processes an unbounded flow of events as they arrive.

### Two clocks
- **Event time**: when the thing actually happened (a timestamp in the event).
- **Processing time**: when your system sees it.
Networks delay and reorder events, so for correct results you aggregate by **event time**.

### Windows
- **Tumbling**: fixed, non-overlapping (every 5 minutes).
- **Sliding/hopping**: fixed size, overlapping (5-minute window every 1 minute).
- **Session**: grouped by bursts of activity separated by an inactivity gap.

### Watermarks
Late events keep arriving, so when can a window be considered complete? A **watermark** says "I have seen all events up to time T (minus tolerated lateness)". When the watermark passes a window's end, the window is emitted; events later than that are **late** (dropped, side-output, or used to update results).

## analogy
Counting letters by postmark date: letters arrive days late and out of order. You decide to wait three days after a date before declaring that day's count final. That waiting rule is the watermark.

## realWorld
Per-minute order counts for a live dashboard, fraud detection over 10-minute windows, session analytics for a website.

## takeaways
- Use event time for correctness, processing time for simplicity.
- Window types: tumbling, sliding, session.
- Watermarks trade latency against completeness.
- Decide what to do with late data up front.

## example: Tumbling windows by event time
```python
from collections import Counter
events = [(1, "a"), (2, "b"), (4, "c"), (6, "d"), (7, "e"), (11, "f")]   # (event_time_seconds, id)
size = 5
counts = Counter((t // size) * size for t, _ in events)
for start in sorted(counts):
    print(f"[{start}, {start + size})", counts[start])
```
Each event belongs to exactly one window: `t // size`.

## example: Sliding windows
```python
events = [1, 2, 4, 6, 7, 11]
size, step = 5, 2
for start in range(0, 12, step):
    n = sum(1 for t in events if start <= t < start + size)
    print(f"[{start}, {start + size})", n)
```
An event can fall in several overlapping windows, giving smoother metrics.

## example: Watermark and late events
```python
events = [(1, "a"), (3, "b"), (8, "c"), (4, "late-but-ok"), (12, "d"), (2, "too-late"), (20, "e")]  # arrival order
lateness = 5
window = 5
watermark = 0
open_windows, closed, dropped = {}, {}, []
for t, name in events:
    start = (t // window) * window
    if start + window <= watermark:          # window already closed
        dropped.append(name)
    else:
        open_windows.setdefault(start, []).append(name)
    watermark = max(watermark, t - lateness)
    for s in sorted(open_windows):
        if s + window <= watermark:
            closed[s] = open_windows.pop(s)
print(closed)
print("dropped:", dropped)
```
The watermark trails the maximum event time seen by 5 seconds. `late-but-ok` arrived before its window closed, `too-late` did not.

## challenge: easy
Assign each event time in `times` to a 10-second tumbling window start. Set `starts` to the list of window starts (same order).

### starter
```python
times = [3, 12, 19, 25, 31, 39]
```

### hint
`(t // 10) * 10`

### solution
```python
times = [3, 12, 19, 25, 31, 39]
starts = [(t // 10) * 10 for t in times]
```

### check
```python
print(starts)
```

### explain
Integer division maps every time to the beginning of its bucket.

## challenge: medium
Count events per 10-second tumbling window for `times`, returning a dict `counts` of `{window_start: n}`, sorted by window.

### starter
```python
times = [3, 12, 19, 25, 31, 39, 5, 14]
```

### hint
`Counter` then `dict(sorted(...))`.

### solution
```python
from collections import Counter
times = [3, 12, 19, 25, 31, 39, 5, 14]
counts = dict(sorted(Counter((t // 10) * 10 for t in times).items()))
```

### check
```python
print(counts)
```

### explain
Because it uses the event time, the order in which events arrive does not change the answer.

## challenge: hard
Implement session windows: group sorted event times into sessions separated by a gap greater than 30. Set `sessions` to a list of `(start, end, count)` tuples.

### starter
```python
times = [1, 5, 20, 80, 90, 150, 151, 152]
gap = 30
```

### hint
Start a new session when `t - previous > gap`.

### solution
```python
times = [1, 5, 20, 80, 90, 150, 151, 152]
gap = 30
sessions = []
for t in sorted(times):
    if sessions and t - sessions[-1][1] <= gap:
        s, e, n = sessions[-1]
        sessions[-1] = (s, t, n + 1)
    else:
        sessions.append((t, t, 1))
```

### check
```python
print(sessions)
```

### explain
Unlike fixed windows, session windows adapt to user behaviour: a new session starts after 30+ seconds of silence.

## quiz
### Why aggregate by event time?
- [ ] It is faster
- [x] Late or reordered delivery would otherwise put events in the wrong window
- [ ] Processing time is not available
- [ ] It saves memory
> Event time reflects when things really happened.

### What does a watermark decide?
- [ ] Which events are encrypted
- [x] When a window is considered complete enough to emit
- [ ] How many partitions exist
- [ ] Which key to use
> It estimates how far event time has progressed.

## mistake: Using processing time for business metrics
A network blip shifts counts across windows. Use event time with a watermark.

## mistake: Unbounded state
Without watermarks, state for old windows is never cleaned up and memory grows. Set lateness and state TTLs.

## study
- Compute the same per-minute counts with event time and processing time on delayed data; compare them.
- Read Flink's documentation on watermarks.

## resources
- [Streaming 101 (Tyler Akidau)](https://www.oreilly.com/radar/the-world-beyond-batch-streaming-101/) — the classic explanation
- [Flink: event time & watermarks](https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/) — official
