id: ops
title: Running pipelines in production
level: advanced
summary: Backfills, SLAs, alerting and runbooks: compute missed runs, detect SLA misses and decide who gets paged.
keywords: backfill sla alert on-call runbook retries timeout sensor catchup late data monitoring orchestration operations

## explain
Writing a pipeline is half the job; running it reliably is the rest.

- **Backfills**: rerun history after a bug fix or a new column. Requires idempotent, date-parameterised tasks; limit concurrency so you do not overload the source.
- **SLAs/deadlines**: "the revenue table is ready by 07:00". Detect misses and alert.
- **Alerting**: alert on failures that need a human, route to the **owner** (on-call), include the DAG/run link, the error and a **runbook** (what to check, how to fix, who to escalate to). Page for customer-impacting problems; ticket or chat for the rest.
- **Timeouts, retries, backoff** and **concurrency limits** (pools) keep a bad run from consuming the cluster.
- **Sensors** wait for upstream files/data with a timeout instead of hoping.
- **Late and out-of-order data**: use data intervals, and consider reprocessing recent days.
- **Cost and capacity**: clean up old logs/XComs, right-size workers, track slow tasks over time.
- **Postmortems**: blameless, with actions.

## analogy
Running pipelines is running a railway: the timetable (schedule) is the easy part; delays, signalling, maintenance and who gets called at 3 a.m. are the job.

## realWorld
A source system is down for six hours; the pipeline waits in a sensor with a timeout, alerts at the SLA threshold, and once the source returns, a backfill catches up without manual re-triggering.

## takeaways
- Make tasks idempotent so backfills and retries are safe.
- Define SLAs and alert on their breach.
- Alerts need an owner, context and a runbook.
- Limit concurrency and set timeouts.

## example: Find missed runs to backfill
```python
from datetime import date, timedelta
start, end = date(2024, 6, 1), date(2024, 6, 8)
all_days = [start + timedelta(days=i) for i in range((end - start).days)]
succeeded = {date(2024, 6, 1), date(2024, 6, 2), date(2024, 6, 5), date(2024, 6, 7)}
print([str(d) for d in all_days if d not in succeeded])
```
These are the intervals to backfill, found by comparing expected runs with successful ones.

## example: SLA check
```python
from datetime import datetime
deadline_hour = 7
finished = {"2024-06-01": 6.2, "2024-06-02": 7.8, "2024-06-03": 5.9, "2024-06-04": None}   # hour of day, None = not finished
for day, h in finished.items():
    status = "missed (not finished)" if h is None else ("late" if h > deadline_hour else "ok")
    print(day, status)
```
A run that never finished counts as a miss as well as one that finished late.

## example: Alert routing
```python
def route(alert):
    if alert["severity"] == "critical" and alert["customer_facing"]:
        return "page on-call"
    if alert["severity"] in ("critical", "high"):
        return "chat channel + ticket"
    return "ticket only"
alerts = [
    {"name": "revenue late", "severity": "critical", "customer_facing": True},
    {"name": "dev job failed", "severity": "low", "customer_facing": False},
    {"name": "slow task", "severity": "high", "customer_facing": False},
]
for a in alerts:
    print(a["name"], "->", route(a))
```
Not every failure should wake someone; routing rules prevent alert fatigue.

## challenge: easy
Given `expected` and `ok` (sets of day strings), set `to_backfill` to the sorted list of days expected but not ok.

### starter
```python
expected = {f"2024-06-{d:02d}" for d in range(1, 8)}
ok = {"2024-06-01", "2024-06-03", "2024-06-04"}
```

### hint
`sorted(expected - ok)`

### solution
```python
expected = {f"2024-06-{d:02d}" for d in range(1, 8)}
ok = {"2024-06-01", "2024-06-03", "2024-06-04"}
to_backfill = sorted(expected - ok)
```

### check
```python
print(to_backfill)
```

### explain
Set difference is the whole algorithm.

## challenge: medium
Backfill in batches with limited concurrency: split `days` into groups of at most `3` (preserving order) so no more than 3 runs execute at once. Set `batches`.

### starter
```python
days = [f"d{i}" for i in range(1, 9)]
```

### hint
Slice with step 3.

### solution
```python
days = [f"d{i}" for i in range(1, 9)]
batches = [days[i:i + 3] for i in range(0, len(days), 3)]
```

### check
```python
print(batches)
```

### explain
Controlled concurrency protects the source system during large backfills.

## quiz
### What makes a backfill safe?
- [ ] Running it at night
- [x] Idempotent, date-parameterised tasks
- [ ] More workers
- [ ] Disabling retries
> The same run can be repeated without duplicating data.

### What should an alert include?
- [ ] Only "failed"
- [x] Owner, link to the run, error and a runbook
- [ ] Nothing
- [ ] The entire log
> The responder needs context to act quickly.

## mistake: Backfilling everything at once
The source system melts. Limit concurrency and batch.

## mistake: Alerts without owners
Nobody acts. Every pipeline has a named owner and escalation path.

## study
- Write a runbook for your most important pipeline.
- Practise a backfill of the last 7 days and measure the load on the source.

## resources
- [Airflow: best practices](https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html) — official
- [Google SRE: being on-call](https://sre.google/sre-book/being-on-call/) — free
