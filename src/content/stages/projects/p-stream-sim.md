id: p-stream-sim
title: Project 5: Streaming windows and late data
level: advanced
summary: Compute tumbling and sliding window counts over events, drop or accept late events with a watermark and write results idempotently.
keywords: project streaming windows tumbling sliding watermark late events event time kafka flink simulation idempotent sink

## explain
**Goal:** understand time in streams by building the core of a windowed aggregation.

### Build it
1. Generate a synthetic event stream with `event_time`, a user id and some **out-of-order** and **duplicate** events.
2. Compute **tumbling windows** (fixed, non-overlapping, for example 1 minute) counting events per window.
3. Add **sliding windows** (size 5 minutes, slide 1 minute): each event belongs to several windows.
4. Add a **watermark** = max event time seen minus the allowed lateness. A window closes when the watermark passes its end; events for closed windows are **late**: dropped, counted or sent to a side output.
5. Write results with an **idempotent sink** (upsert by window start and key).
6. Then replace your simulation with real Kafka (Redpanda in Docker) and a real engine (Flink, Spark Structured Streaming or Faust).

### Deliverables
`windows.py` with tests for out-of-order, late and duplicate events, a README explaining event time vs processing time.

## analogy
A watermark is a deadline for stragglers: "we will wait until two minutes past the hour for late mail, then close the books for that hour".

## realWorld
Dashboards of "orders per minute" must be correct even when mobile apps send events minutes late. Windowing plus a watermark gives a defined, explainable answer.

## takeaways
- Use event time, not arrival time.
- A window is a key plus a time range; tumbling windows partition time, sliding windows overlap.
- The watermark decides when a window is final and what counts as late.
- Sinks must be idempotent because delivery is at-least-once.

## example: Tumbling windows by event time
```python
from collections import Counter
events = [(5, "a"), (62, "b"), (58, "c"), (121, "d"), (59, "e"), (65, "f")]   # (event time in seconds, id) out of order
SIZE = 60
counts = Counter((t // SIZE) * SIZE for t, _ in events)
print(sorted(counts.items()))
```
Out-of-order arrival does not matter when you assign by event time: windows starting at 0, 60 and 120.

## example: Sliding windows
```python
from collections import Counter
def windows_for(t, size=300, slide=60):
    last = (t // slide) * slide
    first = last - size + slide
    return [s for s in range(max(first, 0), last + 1, slide)]
c = Counter()
for t in (10, 70, 130, 400):
    for s in windows_for(t):
        c[s] += 1
print(windows_for(130), sorted(c.items())[:4])
```
Each event lands in `size / slide` windows (5 here, fewer near time zero), so sliding windows cost more to compute.

## example: Watermark and late events
```python
def run(events, size=60, lateness=30):
    open_w, closed, late, max_t = {}, {}, [], 0
    for t in events:
        w = (t // size) * size
        if w + size <= max_t - lateness:       # window already final
            late.append(t); continue
        open_w[w] = open_w.get(w, 0) + 1
        max_t = max(max_t, t)
        for ow in [x for x in open_w if x + size <= max_t - lateness]:
            closed[ow] = open_w.pop(ow)
    return closed, open_w, late
print(run([5, 20, 65, 70, 100, 125, 10, 50, 190]))
```
Event time 10 arrives after the watermark passed the end of window 0, so it is late and is counted separately; event 50 is also late. Window 60 is only finalised once an event around 190 moves the watermark past it.

## challenge: easy
Write `window_start(t, size)` returning the start of the tumbling window containing `t`. Set `r = [window_start(t, 60) for t in (0, 59, 60, 125, 3599)]`.

### hint
Integer division then multiply.

### solution
```python
def window_start(t, size):
    return (t // size) * size
r = [window_start(t, 60) for t in (0, 59, 60, 125, 3599)]
```

### check
```python
print(r)
```

### explain
Windows are half-open: 60 belongs to [60, 120), not [0, 60).

## challenge: medium
Write `count_windows(events, size, lateness)` processing `events` in arrival order. Track `max_t`; an event is **late** if its window end is `<= max_t - lateness` evaluated **before** updating `max_t`. Return `(counts, late)` where `counts` is a dict window start to count for on-time events and `late` is the count of late events. Set `r` for the sample.

### starter
```python
events = [10, 30, 70, 130, 20, 135, 65, 200]
```

### hint
For each event compute its window start `w`; compare `w + size` with `max_t - lateness`.

### solution
```python
events = [10, 30, 70, 130, 20, 135, 65, 200]
def count_windows(events, size, lateness):
    counts, late, max_t = {}, 0, 0
    for t in events:
        w = (t // size) * size
        if w + size <= max_t - lateness:
            late += 1
        else:
            counts[w] = counts.get(w, 0) + 1
        max_t = max(max_t, t)
    return counts, late
r = count_windows(events, 60, 30)
```

### check
```python
print(r)
```

### explain
Event 20 arrives after 130 has moved the watermark to 100, past the end of window 0 (60), so it is late. Event 65 is still on time: its window ends at 120, which is beyond the watermark of 105, so the window is still open.

## quiz
### Why use event time rather than processing time for windows?
- [ ] It is easier to code
- [x] Results are correct even when events arrive late or out of order
- [ ] It uses less memory
- [ ] It avoids watermarks
> Processing time reflects network delays, not what happened.

### What does the watermark decide?
- [ ] The window size
- [x] When a window is considered complete and later events are late
- [ ] Which key to use
- [ ] The sink format
> It trades latency against completeness.

## mistake: Windowing on arrival time
Results change with network delay and replays. Use the event timestamp.

## mistake: Non-idempotent sinks
Window updates are re-emitted and counts double. Upsert by (window, key).

## study
- [ ] Generate events with out-of-order, duplicate and late cases.
- [ ] Implement tumbling windows and a test per case.
- [ ] Implement sliding windows.
- [ ] Add a watermark with a late-event side output.
- [ ] Write results with upsert by (window start, key).
- [ ] Rebuild it on Redpanda plus Flink or Spark Structured Streaming.

## resources
- [Streaming 101 (O'Reilly)](https://www.oreilly.com/radar/the-world-beyond-batch-streaming-101/) — time, windows, watermarks
- [Apache Flink: event time](https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/) — official
