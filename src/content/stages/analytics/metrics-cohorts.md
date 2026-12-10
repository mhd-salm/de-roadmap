id: metrics-cohorts
title: Metrics, retention cohorts & funnels
level: intermediate
summary: Compute DAU, weekly retention cohorts and funnels from raw events with DuckDB SQL, and write precise metric definitions.
keywords: metrics dau mau retention cohort funnel conversion events duckdb grain timezone definition

## explain
A metric needs a definition precise enough that two people compute the same number.

- **DAU** = count of distinct users with at least one qualifying event on a calendar day, in a stated timezone.
- **Stickiness** = DAU / MAU.
- **Retention (day-N or week-N)**: of the users in a cohort (grouped by first activity period), what share is active N periods later?
- **Funnel**: users who completed step 1, then step 2 **after** step 1, then step 3, and so on.

Always state: the event, the user key, the window, the timezone and what is excluded (bots, test accounts). Count **distinct users** not rows, or one busy user inflates everything.

The examples use DuckDB in the Python Lab, the same SQL you would run in a warehouse.

## analogy
A gym counts "active members". Does a member who only walked in to use the shower count? The definition decides, and a different definition gives a different number for the same people.

## realWorld
Marketing says weekly active users grew 20%, product says it fell. One counts any app open, the other counts a meaningful action. A written metric definition in the semantic layer ends the argument.

## takeaways
- Define metrics with event, key, window and timezone.
- Count distinct users, not rows.
- Cohort by first activity, then measure return by period offset.
- Funnel steps must happen in order.

## example: DAU with DuckDB
```python
import duckdb
con = duckdb.connect()
con.sql("""
CREATE TABLE events AS SELECT * FROM (VALUES
 (1,'2024-05-01 09:00:00'::timestamp,'login'),(1,'2024-05-01 18:00:00','login'),
 (2,'2024-05-01 10:00:00','login'),(1,'2024-05-02 08:00:00','login'),
 (3,'2024-05-02 12:00:00','login'),(3,'2024-05-02 13:00:00','purchase')
) t(user_id, ts, event)
""")
print(con.sql("""
SELECT CAST(ts AS DATE) AS day, COUNT(DISTINCT user_id) AS dau, COUNT(*) AS events
FROM events GROUP BY day ORDER BY day
""").fetchall())
```
User 1 has two events on May 1 but counts once in DAU.

## example: Weekly retention cohorts
```python
import duckdb
con = duckdb.connect()
con.sql("""
CREATE TABLE act AS SELECT * FROM (VALUES
 (1,DATE '2024-05-06'),(1,DATE '2024-05-14'),(1,DATE '2024-05-21'),
 (2,DATE '2024-05-07'),(2,DATE '2024-05-15'),
 (3,DATE '2024-05-13'),(4,DATE '2024-05-14'),(4,DATE '2024-05-22')
) t(user_id, day)
""")
rows = con.sql("""
WITH w AS (SELECT user_id, DATE_TRUNC('week', day) AS wk FROM act GROUP BY 1,2),
c AS (SELECT user_id, MIN(wk) AS cohort FROM w GROUP BY 1)
SELECT c.cohort, DATE_DIFF('week', c.cohort, w.wk) AS wk_n, COUNT(DISTINCT w.user_id) AS users
FROM w JOIN c USING (user_id)
GROUP BY 1,2 ORDER BY 1,2
""").fetchall()
for r in rows: print(r)
```
Cohort 2024-05-06 had 2 users in week 0; the `wk_n` rows show how many came back in week 1, 2 and so on.

## example: Ordered funnel
```python
import duckdb
con = duckdb.connect()
con.sql("""
CREATE TABLE ev AS SELECT * FROM (VALUES
 (1,'view',1),(1,'cart',2),(1,'buy',3),
 (2,'view',1),(2,'cart',2),
 (3,'view',1),(3,'buy',2),
 (4,'cart',1)
) t(user_id, step, t)
""")
print(con.sql("""
WITH v AS (SELECT user_id, MIN(t) AS t1 FROM ev WHERE step='view' GROUP BY 1),
c AS (SELECT e.user_id, MIN(e.t) AS t2 FROM ev e JOIN v ON e.user_id=v.user_id AND e.t>v.t1 WHERE e.step='cart' GROUP BY 1),
b AS (SELECT e.user_id FROM ev e JOIN c ON e.user_id=c.user_id AND e.t>c.t2 WHERE e.step='buy' GROUP BY 1)
SELECT (SELECT COUNT(*) FROM v), (SELECT COUNT(*) FROM c), (SELECT COUNT(*) FROM b)
""").fetchall())
```
User 3 bought without a cart event and user 4 never viewed, so neither counts as a full funnel pass.

## challenge: easy
With the `events` table below, set `mau` to the number of distinct users with a `login` in May 2024.

### starter
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE events AS SELECT * FROM (VALUES
 (1,TIMESTAMP '2024-05-01 09:00:00','login'),(1,TIMESTAMP '2024-05-09 09:00:00','login'),
 (2,TIMESTAMP '2024-05-03 10:00:00','login'),(3,TIMESTAMP '2024-06-02 12:00:00','login'),
 (4,TIMESTAMP '2024-05-04 12:00:00','purchase')) t(user_id, ts, event)""")
```

### hint
`COUNT(DISTINCT user_id)` with a filter on event and the date range.

### solution
```python
import duckdb
con = duckdb.connect()
con.sql("""CREATE TABLE events AS SELECT * FROM (VALUES
 (1,TIMESTAMP '2024-05-01 09:00:00','login'),(1,TIMESTAMP '2024-05-09 09:00:00','login'),
 (2,TIMESTAMP '2024-05-03 10:00:00','login'),(3,TIMESTAMP '2024-06-02 12:00:00','login'),
 (4,TIMESTAMP '2024-05-04 12:00:00','purchase')) t(user_id, ts, event)""")
mau = con.sql("""SELECT COUNT(DISTINCT user_id) FROM events
 WHERE event='login' AND ts >= TIMESTAMP '2024-05-01' AND ts < TIMESTAMP '2024-06-01'""").fetchone()[0]
```

### check
```python
print(mau)
```

### explain
Half-open date ranges (`>=` start, `<` next start) avoid missing the last day.

## challenge: medium
Given the list of `(user, day)` pairs, set `r` to the day-1 retention as a rounded percentage: of users active on their first day, the share active again exactly the next day. Day values are integers.

### starter
```python
pairs = [(1, 1), (1, 2), (2, 1), (3, 1), (3, 2), (3, 3), (4, 2), (4, 4)]
```

### hint
First day per user is the min; check whether `(user, first + 1)` exists in a set.

### solution
```python
pairs = [(1, 1), (1, 2), (2, 1), (3, 1), (3, 2), (3, 3), (4, 2), (4, 4)]
seen = set(pairs)
first = {}
for u, d in pairs:
    first[u] = min(d, first.get(u, d))
back = sum((u, f + 1) in seen for u, f in first.items())
r = round(back / len(first) * 100, 1)
```

### check
```python
print(r)
```

### explain
Cohort by first day, then look one period ahead. The same idea scales to weeks.

## quiz
### Why count distinct users for DAU?
- [ ] Distinct is faster
- [x] One active user generating many events should count once
- [ ] Events are unreliable
- [ ] It is required by SQL
> Otherwise heavy users inflate the metric.

### Which defines a retention cohort?
- [ ] Users with the most events
- [x] Users grouped by when they first became active
- [ ] Users in one country
- [ ] Users who churned
> Cohorts are anchored on first activity.

## mistake: Mixing timezones
Counting days in UTC for one report and local time for another gives different DAU for the same data. State the timezone.

## mistake: Funnels that ignore order
Counting users who did each step in any order overstates conversion. Require step 2 after step 1.

## study
- Write the exact definition of "active user" for a product you use, including exclusions.
- Compute a 4-week retention table from a sample events file in DuckDB.

## resources
- [DuckDB SQL documentation](https://duckdb.org/docs/sql/introduction) — official
- [Reforge: retention basics](https://www.reforge.com/blog/retention) — concepts
