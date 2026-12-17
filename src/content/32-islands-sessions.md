id: islands-sessions
order: 32
title: Gaps, Islands, Sessions & Interval Merging
level: expert
icon: 🏝️
prereqs: merge-upsert
keywords: gaps and islands sessionization sessions lag row_number running sum consecutive streak state change overlapping intervals merge window
summary: Four reusable window-function patterns: find islands of consecutive values, compress runs of the same state, cut events into sessions, and merge overlapping intervals.

## explain
Many "hard" SQL questions are the same trick in different clothes: **mark where a new group starts, turn the marks into group numbers with a running total, then aggregate per group.** Learn the trick once and you can solve all of these.

### The recipe
1. Order the rows (`ORDER BY` inside a window).
2. Use `LAG()` to look at the **previous row** and compute a **flag**: `1` when this row starts a new group, else `0`.
3. `SUM(flag) OVER (ORDER BY ...)` is a running total, which gives every row the **group id** of its island.
4. `GROUP BY group id` and take `MIN`, `MAX`, `COUNT`.

### Pattern 1: islands of consecutive numbers or dates
For consecutive integers there is a shortcut: `value - ROW_NUMBER()` is **constant inside an island**, because both grow by one together. For dates use `date - ROW_NUMBER()::int`.
Remove duplicates first (`DISTINCT`), otherwise the arithmetic breaks.

### Pattern 2: collapse runs of the same state
A sensor logs `ok, ok, warn, warn, ok`. You want intervals: `ok 1-2, warn 3-4, ok 5`. Flag a row when `status IS DISTINCT FROM LAG(status)`, running-sum the flags, group.

### Pattern 3: sessionization
A **session** is a burst of activity separated from the next by a gap longer than a threshold (30 minutes is the web-analytics convention). Flag a row when `ts - LAG(ts) > interval '30 minutes'` (or when there is no previous row), running-sum per user, then aggregate for session start, end, duration and event count.

### Pattern 4: merge overlapping intervals
Bookings and outages overlap. Sort by start; keep the **largest end seen so far** (`MAX(end) OVER (... ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING)`); a row starts a new group only when its start is **after** that running maximum. Group, then `MIN(start)` and `MAX(end)`.

### Gaps are the spaces between islands
The gap between islands is `next island start - this island end`. For missing dates, an alternative is to generate a calendar with `generate_series` and anti-join (`LEFT JOIN ... WHERE x IS NULL`).

### Notes for data engineers
- The sort key must be total (add a tie-breaker such as an id) so results are deterministic.
- Always `PARTITION BY` the entity (user, device, room) or sessions will leak across users.
- Pre-aggregate large event tables by day first if you only need daily streaks.
- Sessionization is usually done in the warehouse or Spark with exactly this logic.

## analogy
Walking along a line of houses with a piece of chalk: every time the street changes (a gap, a new colour, a long pause), draw a mark. Counting marks as you go numbers each block, and "a block" is an island, a run or a session.

## syntax
```sql
WITH flagged AS (
  SELECT *, CASE WHEN ts - LAG(ts) OVER w > interval '30 minutes'
                   OR LAG(ts) OVER w IS NULL THEN 1 ELSE 0 END AS new_group
  FROM events WINDOW w AS (PARTITION BY user_id ORDER BY ts)
), numbered AS (
  SELECT *, SUM(new_group) OVER (PARTITION BY user_id ORDER BY ts) AS grp FROM flagged
)
SELECT user_id, grp, MIN(ts), MAX(ts), COUNT(*) FROM numbered GROUP BY user_id, grp;
```

## realWorld
Login streaks and "daily active for N days" metrics, device uptime reports, subscription "continuous coverage" periods, web and app session counts, finding missing invoice numbers, and calculating total booked time without double counting overlaps are all this family. It is one of the most common SQL interview topics for data roles, and a daily tool for analytics engineers.

## takeaways
- Flag where a new group starts (using `LAG`), running-sum the flags to number groups, then `GROUP BY`.
- For consecutive integers or dates, `value - ROW_NUMBER()` is constant within an island.
- Sessions: a gap longer than the threshold starts a new session, per user.
- Overlapping intervals: compare each start with the running maximum end of earlier rows.
- De-duplicate and give the ordering a tie-breaker before applying any of these.

## example: Login streaks with row_number
```sql
CREATE TEMP TABLE logins (user_id int, day date);
INSERT INTO logins VALUES
  (1, '2024-03-01'), (1, '2024-03-02'), (1, '2024-03-03'),
  (1, '2024-03-05'), (1, '2024-03-06'), (1, '2024-03-10'), (1, '2024-03-10'),
  (2, '2024-03-04');

SELECT user_id, MIN(day) AS streak_start, MAX(day) AS streak_end, COUNT(*) AS days
FROM (
  SELECT user_id, day,
         day - (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day))::int AS grp
  FROM (SELECT DISTINCT user_id, day FROM logins) d
) t
GROUP BY user_id, grp
ORDER BY user_id, streak_start;
```
`DISTINCT` removes the duplicate login on 10 March. Without it the row numbers would drift and break the islands.

## example: Collapsing runs of the same status
```sql
CREATE TEMP TABLE readings (ts timestamp, status text);
INSERT INTO readings
SELECT timestamp '2024-05-01 00:00' + (i || ' hours')::interval, s
FROM unnest(ARRAY['ok','ok','warn','warn','warn','ok','error','error']) WITH ORDINALITY AS u(s, i);

WITH flagged AS (
  SELECT ts, status,
         CASE WHEN status IS DISTINCT FROM LAG(status) OVER (ORDER BY ts) THEN 1 ELSE 0 END AS changed
  FROM readings
), numbered AS (
  SELECT *, SUM(changed) OVER (ORDER BY ts) AS run_id FROM flagged
)
SELECT status, MIN(ts) AS started, MAX(ts) AS ended, COUNT(*) AS readings
FROM numbered GROUP BY run_id, status ORDER BY started;
```
`IS DISTINCT FROM` flags the first row too (its LAG is NULL), so run numbering starts cleanly.

## example: Sessionization with a 30-minute gap
```sql
CREATE TEMP TABLE clicks (user_id int, ts timestamp);
INSERT INTO clicks VALUES
  (1, '2024-06-01 09:00'), (1, '2024-06-01 09:10'), (1, '2024-06-01 09:25'),
  (1, '2024-06-01 10:30'), (1, '2024-06-01 10:40'),
  (2, '2024-06-01 12:00'), (2, '2024-06-01 12:45');

WITH flagged AS (
  SELECT user_id, ts,
         CASE WHEN ts - LAG(ts) OVER (PARTITION BY user_id ORDER BY ts) <= interval '30 minutes'
              THEN 0 ELSE 1 END AS new_session
  FROM clicks
), numbered AS (
  SELECT *, SUM(new_session) OVER (PARTITION BY user_id ORDER BY ts) AS session_no FROM flagged
)
SELECT user_id, session_no, MIN(ts) AS started, MAX(ts) AS ended,
       MAX(ts) - MIN(ts) AS duration, COUNT(*) AS events
FROM numbered GROUP BY user_id, session_no ORDER BY user_id, session_no;
```
For the first event of each user, `ts - LAG(ts)` is NULL, the comparison is not true, and the `ELSE 1` starts session 1. User 1 has two sessions; user 2's 45-minute pause makes two single-event sessions.

## example: Finding missing numbers (gaps)
```sql
CREATE TEMP TABLE invoices (invoice_no int);
INSERT INTO invoices VALUES (1001), (1002), (1003), (1007), (1008), (1010);

SELECT prev_no + 1 AS gap_start, invoice_no - 1 AS gap_end
FROM (SELECT invoice_no, LAG(invoice_no) OVER (ORDER BY invoice_no) AS prev_no FROM invoices) t
WHERE invoice_no - prev_no > 1
ORDER BY gap_start;
```
The gaps are 1004 to 1006 and 1009 to 1009. Comparing each value with its predecessor is the simplest gap finder.

## example: Merging overlapping bookings
```sql
CREATE TEMP TABLE bookings (room text, start_day date, end_day date);
INSERT INTO bookings VALUES
  ('A', '2024-03-01', '2024-03-05'), ('A', '2024-03-03', '2024-03-08'),
  ('A', '2024-03-10', '2024-03-12'), ('A', '2024-03-12', '2024-03-14'),
  ('B', '2024-03-02', '2024-03-03'), ('B', '2024-03-05', '2024-03-06');

WITH marked AS (
  SELECT room, start_day, end_day,
         MAX(end_day) OVER (PARTITION BY room ORDER BY start_day, end_day
                            ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS prev_max_end
  FROM bookings
), grouped AS (
  SELECT *, SUM(CASE WHEN prev_max_end IS NULL OR start_day > prev_max_end THEN 1 ELSE 0 END)
            OVER (PARTITION BY room ORDER BY start_day, end_day) AS grp
  FROM marked
)
SELECT room, MIN(start_day) AS busy_from, MAX(end_day) AS busy_to
FROM grouped GROUP BY room, grp ORDER BY room, busy_from;
```
Room A's first two bookings overlap (1 to 5 and 3 to 8) and merge into 1 to 8. The bookings ending on the 12th and starting on the 12th touch, so they merge too (10 to 14).

## challenge: easy ordered
The setup below creates `ids` with the values 1, 2, 3, 7, 8, 10. Return each **island of consecutive ids** as `first_id`, `last_id`, ordered by `first_id`.

### starter
```sql
CREATE TEMP TABLE ids (id int);
INSERT INTO ids VALUES (1), (2), (3), (7), (8), (10);

-- your query here
```

### hint
`id - ROW_NUMBER() OVER (ORDER BY id)` is the same for all ids in one island. Group by it.

### solution
```sql
CREATE TEMP TABLE ids (id int);
INSERT INTO ids VALUES (1), (2), (3), (7), (8), (10);

SELECT MIN(id) AS first_id, MAX(id) AS last_id
FROM (SELECT id, id - ROW_NUMBER() OVER (ORDER BY id)::int AS grp FROM ids) t
GROUP BY grp
ORDER BY first_id;
```

### explain
The islands are 1 to 3, 7 to 8 and 10 to 10. Within an island both `id` and `ROW_NUMBER` increase by 1, so their difference stays constant.

## challenge: medium ordered
Create the table of sensor readings below, then collapse consecutive readings with the same status into intervals. Return `status`, `started`, `ended`, `readings`, ordered by `started`.

### starter
```sql
CREATE TEMP TABLE readings (ts timestamp, status text);
INSERT INTO readings
SELECT timestamp '2024-05-01 00:00' + (i || ' hours')::interval, s
FROM unnest(ARRAY['ok','ok','warn','warn','warn','ok','error','error']) WITH ORDINALITY AS u(s, i);

-- your query here
```

### hint
Flag rows where `status IS DISTINCT FROM LAG(status) OVER (ORDER BY ts)`, `SUM` the flags into a `run_id`, then group by `run_id, status`.

### solution
```sql
CREATE TEMP TABLE readings (ts timestamp, status text);
INSERT INTO readings
SELECT timestamp '2024-05-01 00:00' + (i || ' hours')::interval, s
FROM unnest(ARRAY['ok','ok','warn','warn','warn','ok','error','error']) WITH ORDINALITY AS u(s, i);

WITH flagged AS (
  SELECT ts, status,
         CASE WHEN status IS DISTINCT FROM LAG(status) OVER (ORDER BY ts) THEN 1 ELSE 0 END AS changed
  FROM readings
), numbered AS (
  SELECT *, SUM(changed) OVER (ORDER BY ts) AS run_id FROM flagged
)
SELECT status, MIN(ts) AS started, MAX(ts) AS ended, COUNT(*) AS readings
FROM numbered
GROUP BY run_id, status
ORDER BY started;
```

### explain
`ok` appears twice but as two separate runs, because `run_id` increases whenever the status changes. A plain `GROUP BY status` would have merged them wrongly.

## challenge: hard ordered
Using the `bookings` table created in the starter, merge overlapping or touching bookings **per room** and return `room`, `busy_from`, `busy_to`, ordered by room then `busy_from`. Two bookings are merged when the next one starts on or before the running latest end.

### starter
```sql
CREATE TEMP TABLE bookings (room text, start_day date, end_day date);
INSERT INTO bookings VALUES
  ('A', '2024-03-01', '2024-03-05'), ('A', '2024-03-03', '2024-03-08'),
  ('A', '2024-03-10', '2024-03-12'), ('A', '2024-03-12', '2024-03-14'),
  ('B', '2024-03-02', '2024-03-03'), ('B', '2024-03-05', '2024-03-06');

-- your query here
```

### hint
Compute `MAX(end_day) OVER (PARTITION BY room ORDER BY start_day, end_day ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING)`, flag rows whose start is after it (or it is NULL), running-sum into a group number, and aggregate.

### solution
```sql
CREATE TEMP TABLE bookings (room text, start_day date, end_day date);
INSERT INTO bookings VALUES
  ('A', '2024-03-01', '2024-03-05'), ('A', '2024-03-03', '2024-03-08'),
  ('A', '2024-03-10', '2024-03-12'), ('A', '2024-03-12', '2024-03-14'),
  ('B', '2024-03-02', '2024-03-03'), ('B', '2024-03-05', '2024-03-06');

WITH marked AS (
  SELECT room, start_day, end_day,
         MAX(end_day) OVER (PARTITION BY room ORDER BY start_day, end_day
                            ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS prev_max_end
  FROM bookings
), grouped AS (
  SELECT *, SUM(CASE WHEN prev_max_end IS NULL OR start_day > prev_max_end THEN 1 ELSE 0 END)
            OVER (PARTITION BY room ORDER BY start_day, end_day) AS grp
  FROM marked
)
SELECT room, MIN(start_day) AS busy_from, MAX(end_day) AS busy_to
FROM grouped
GROUP BY room, grp
ORDER BY room, busy_from;
```

### explain
The running maximum matters: a long booking can swallow several later short ones, so comparing only with the immediately previous row would split them wrongly.

## quiz
### Why is `id - ROW_NUMBER() OVER (ORDER BY id)` constant within an island of consecutive ids?
- [ ] Because ROW_NUMBER ignores ordering
- [x] Both values increase by one together, so their difference stays the same until a gap appears
- [ ] Because ids are always unique
- [ ] It is not constant
> A gap in ids makes the difference jump, which starts a new island.

### What starts a new session in sessionization?
- [ ] A new calendar day only
- [ ] Every event
- [x] A gap larger than the threshold since the user's previous event (or the first event)
- [ ] A change of browser
> Flag it with LAG, then running-sum the flags to number the sessions.

### Why de-duplicate before the row_number trick?
- [ ] Duplicates are illegal
- [x] A duplicate consumes a row number without advancing the value, so islands are broken apart
- [ ] To make the query faster only
- [ ] DISTINCT is required by window functions
> Use `SELECT DISTINCT` (or `DENSE_RANK`) so each value is counted once.

### In interval merging, why compare to the running MAX of earlier ends?
- [ ] To sort the data
- [x] A long earlier interval can cover several later ones, not just the previous row
- [ ] Because dates cannot be compared
- [ ] To remove duplicates
> Comparing with only the previous row would wrongly split overlapping groups.

## mistake: Forgetting PARTITION BY
Without partitioning by user (or device or room), the last event of one user and the first of the next are compared, creating bogus sessions and streaks that cross entities.

## mistake: Non-deterministic ordering
If two rows share a timestamp and the ORDER BY has no tie-breaker, the row order (and therefore your flags) can change between runs. Add an id column to the window ORDER BY.

## mistake: Hard-coding the gap in one place only
The session timeout is a business definition. Put it in one named place (a CTE or parameter), agree it with stakeholders (30 minutes is a convention, not a law), and document it with the metric.

## study
- Redo each pattern from memory on a blank page, naming the flag, the running total and the final GROUP BY.
- Apply the session pattern to a generated table of 100,000 events (`generate_series`) and compare sessions per user.
- Solve the older Practice drills "Longest login streak" and "Sessionisation" again without looking at the solutions.
- Do the Practice tasks.

## resources
- [Window Functions (PostgreSQL tutorial)](https://www.postgresql.org/docs/current/tutorial-window.html) — official
- [Window function syntax](https://www.postgresql.org/docs/current/sql-expressions.html#SYNTAX-WINDOW-FUNCTIONS) — frames and ROWS BETWEEN
- [Modern SQL: Window functions](https://modern-sql.com/feature/over) — portable behaviour
