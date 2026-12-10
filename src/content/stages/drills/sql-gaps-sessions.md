id: sql-gaps-sessions
title: SQL drills: gaps, islands & sessions
level: advanced
summary: Find consecutive streaks, build sessions from event gaps and detect missing dates with DuckDB SQL.
keywords: sql gaps and islands streak sessionisation session lag cumulative sum missing dates generate_series calendar duckdb interview

## explain
### Gaps and islands
To find runs of consecutive values (login streaks), number the rows and subtract: for consecutive integers `d`, the value `d - row_number()` is constant inside a run. With dates, use `day - row_number() * INTERVAL 1 DAY`, or convert to an integer day number. Group by that constant to get each **island**, then `min`, `max` and `count`.

If a day can repeat, de-duplicate first.

### Sessionisation
Define a new session when the gap from the previous event exceeds a threshold (say 30 minutes):
1. `lag(ts) over (partition by user order by ts)` gives the previous time.
2. `flag = 1` when previous is NULL or the gap is greater than the threshold, else 0.
3. `sum(flag) over (partition by user order by ts)` is a running session number.

### Missing dates
Generate a calendar with `generate_series` (or `range`) and `LEFT JOIN` your data; rows with no match are the gaps. Self-joins also work but scan more.

These three are the "hard" SQL interview patterns.

## analogy
Islands: a row of numbered houses where some are lit. Subtracting each house's position among the lit ones makes every lit block share the same offset.

## realWorld
Streak features for engagement, session metrics for web analytics and "which days did the feed fail to load" checks all use these patterns.

## takeaways
- Gaps and islands: value minus row_number is constant within a run.
- Sessions: lag, flag new session, cumulative sum.
- Calendars plus LEFT JOIN reveal missing dates.
- Always de-duplicate before the row_number trick.

## example: Longest login streak
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE logins AS SELECT * FROM (VALUES
 ('a',DATE '2024-05-01'),('a',DATE '2024-05-02'),('a',DATE '2024-05-03'),
 ('a',DATE '2024-05-07'),('a',DATE '2024-05-08'),('b',DATE '2024-05-02')) t(u, d)""")
print(con.sql("""
WITH x AS (
  SELECT u, d, d - CAST(row_number() OVER (PARTITION BY u ORDER BY d) AS INTEGER) AS grp FROM logins)
SELECT u, min(d), max(d), count(*) AS days FROM x GROUP BY u, grp ORDER BY u, min(d)
""").fetchall())
```
User a has a streak of 3 days (1 to 3 May) and a streak of 2 days (7 to 8 May).

## example: Sessionisation with a 30-minute gap
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE ev AS SELECT * FROM (VALUES
 ('a',TIMESTAMP '2024-05-01 10:00:00'),('a',TIMESTAMP '2024-05-01 10:10:00'),
 ('a',TIMESTAMP '2024-05-01 11:30:00'),('a',TIMESTAMP '2024-05-01 11:40:00'),
 ('b',TIMESTAMP '2024-05-01 09:00:00')) t(u, ts)""")
print(con.sql("""
WITH f AS (
  SELECT *, CASE WHEN lag(ts) OVER w IS NULL OR ts - lag(ts) OVER w > INTERVAL 30 MINUTE THEN 1 ELSE 0 END AS new_s
  FROM ev WINDOW w AS (PARTITION BY u ORDER BY ts))
SELECT u, sum(new_s) OVER (PARTITION BY u ORDER BY ts) AS session_id, count(*) OVER (PARTITION BY u ORDER BY ts) AS n
FROM f ORDER BY u, ts
""").fetchall())
```
User a has two sessions: the 10:00 and 10:10 events, then the 11:30 and 11:40 events.

## example: Missing dates with a calendar
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE loads AS SELECT * FROM (VALUES (DATE '2024-05-01'),(DATE '2024-05-02'),(DATE '2024-05-04')) t(d)")
print(con.sql("""
SELECT cal.d FROM generate_series(DATE '2024-05-01', DATE '2024-05-05', INTERVAL 1 DAY) AS cal(d)
LEFT JOIN loads l ON l.d = cal.d WHERE l.d IS NULL ORDER BY 1
""").fetchall())
```
The calendar shows that 3 and 5 May have no load.

## challenge: easy
Using the `loads` table below, set `missing` to the list of dates between 2024-06-01 and 2024-06-06 (inclusive) with no row, as `YYYY-MM-DD` strings.

### starter
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE loads AS SELECT * FROM (VALUES (DATE '2024-06-01'),(DATE '2024-06-02'),(DATE '2024-06-05')) t(d)")
```

### hint
`generate_series(DATE '...', DATE '...', INTERVAL 1 DAY)` then LEFT JOIN and filter NULL; cast with `CAST(d AS VARCHAR)`.

### solution
```python
import duckdb
con = duckdb.connect()
con.sql("CREATE TABLE loads AS SELECT * FROM (VALUES (DATE '2024-06-01'),(DATE '2024-06-02'),(DATE '2024-06-05')) t(d)")
missing = [r[0] for r in con.sql("""
SELECT CAST(cal.d AS DATE)::VARCHAR FROM generate_series(DATE '2024-06-01', DATE '2024-06-06', INTERVAL 1 DAY) AS cal(d)
LEFT JOIN loads l ON l.d = CAST(cal.d AS DATE) WHERE l.d IS NULL ORDER BY 1""").fetchall()]
```

### check
```python
print(missing)
```

### explain
`generate_series` over dates returns timestamps, so cast to DATE before comparing.

## challenge: medium
Write `longest_streak(days)` in Python that returns the length of the longest run of consecutive integers in a list (duplicates allowed), without sorting twice, the same idea as islands. Set `r` for `[1,2,3,7,8,3]`, `[5]` and `[]`.

### hint
Sort the unique values, then count runs where each value is the previous plus one.

### solution
```python
def longest_streak(days):
    best = cur = 0
    prev = None
    for d in sorted(set(days)):
        cur = cur + 1 if prev is not None and d == prev + 1 else 1
        best = max(best, cur)
        prev = d
    return best
r = [longest_streak(x) for x in ([1, 2, 3, 7, 8, 3], [5], [])]
```

### check
```python
print(r)
```

### explain
De-duplicating first mirrors the SQL rule: repeated days would break the row-number trick.

## quiz
### Why does `value - row_number()` identify an island?
- [ ] It sorts the data
- [x] Within a run of consecutive values it stays constant
- [ ] It removes gaps
- [ ] It counts rows
> Both terms rise by 1 together inside a run.

### How is a new session detected in SQL?
- [ ] By user id
- [x] When the gap from lag(ts) is above a threshold, flag 1 and take a running sum
- [ ] By counting events
- [ ] With GROUP BY day
> The running sum of flags gives the session number.

## mistake: Skipping de-duplication before gaps-and-islands
Two rows on the same day shift the row number, breaking the constant. De-duplicate first.

## mistake: Using GROUP BY day for sessions
A session can cross midnight or a day can hold several sessions. Use event gaps.

## study
- Redo all three drills on your own table with different thresholds.
- Compare the self-join and window solutions for streaks on 1 million rows.

## resources
- [DuckDB generate_series](https://duckdb.org/docs/sql/functions/list#generate_series) — official
- [Gaps and islands explained](https://www.red-gate.com/simple-talk/databases/sql-server/t-sql-programming-sql-server/the-sql-of-gaps-and-islands-in-sequences/) — classic article
