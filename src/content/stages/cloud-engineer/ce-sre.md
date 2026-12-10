id: ce-sre
title: SLOs, error budgets & reliability
level: advanced
summary: Turn availability targets into error budgets and burn rates, and decide when to alert.
keywords: sre slo sli sla error budget burn rate availability nines alerting incident mttr

## explain
- **SLI** (indicator): a measured quantity, such as the fraction of successful requests, or pipeline runs finished before 7:00.
- **SLO** (objective): the target for an SLI over a window, e.g. 99.9% over 30 days.
- **SLA** (agreement): a contract with penalties, looser than the SLO.
- **Error budget** = 1 − SLO: the amount of unreliability you may spend. 99.9% over 30 days allows about 43 minutes of downtime.
- **Burn rate** = how fast you consume the budget relative to the rate that would use exactly all of it by the end of the window. Burn rate 1 = on track; 14.4 = a 30-day budget gone in about 2 days.

Alert on **burn rate** (multi-window), not on every blip. When the budget is exhausted, slow feature releases and invest in reliability. After incidents write **blameless postmortems** with concrete follow-ups.

For data platforms, SLIs include **freshness** (data no older than N hours), **completeness**, and **pipeline success rate**.

## analogy
The error budget is a monthly allowance. Spending a bit on risk is fine; if you spend it all in the first week, you stop spending until next month.

## realWorld
"Dashboard data is fresh by 08:00 on 99% of days" is a data SLO; missing it twice in a month burns most of the budget and triggers a reliability review.

## takeaways
- SLO = target; error budget = allowed failure.
- Alert on burn rate, not noise.
- Define SLIs from the user's perspective, including data freshness.
- Postmortems are blameless and produce actions.

## example: Error budget in minutes
```python
def budget_minutes(slo, days=30):
    return round((1 - slo) * days * 24 * 60, 1)
for slo in (0.99, 0.999, 0.9999):
    print(slo, budget_minutes(slo))
```
Each extra nine cuts the allowed downtime tenfold: 432, 43.2, 4.3 minutes per month.

## example: Burn rate
```python
def burn_rate(bad, total, slo):
    error_rate = bad / total
    return round(error_rate / (1 - slo), 2)
print(burn_rate(bad=20, total=10_000, slo=0.999))     # 0.2% errors vs 0.1% allowed
print(burn_rate(bad=1, total=10_000, slo=0.999))
```
A burn rate of 2 uses the budget twice as fast as sustainable; a rate under 1 is safe.

## example: Pipeline freshness SLI
```python
from datetime import datetime, timedelta
deadline = timedelta(hours=7)
completed = [timedelta(hours=h) for h in (5.5, 6.0, 7.5, 6.2, 5.9, 6.1, 8.0)]
good = sum(1 for c in completed if c <= deadline)
print(good, len(completed), round(good / len(completed), 3))
```
Five of seven days met the 07:00 deadline: an SLI of 71%, far below a 99% objective.

## challenge: easy
Compute `allowed` = the allowed downtime in minutes in a 30-day month for a 99.95% SLO, rounded to 1 decimal.

### hint
`(1 - 0.9995) * 30 * 24 * 60`

### solution
```python
allowed = round((1 - 0.9995) * 30 * 24 * 60, 1)
```

### check
```python
print(allowed)
```

### explain
About 21.6 minutes: one bad deploy can use all of it.

## challenge: medium
Given daily results `days` (True = SLO met), compute `sli` as the success fraction rounded to 3 decimals and `budget_left` as how many more failing days are allowed before the SLO of 95% is breached over these days.

### starter
```python
days = [True] * 27 + [False] * 3
```

### hint
Allowed failures = `floor(len(days) * 0.05)`; subtract failures so far.

### solution
```python
import math
days = [True] * 27 + [False] * 3
sli = round(sum(days) / len(days), 3)
budget_left = math.floor(len(days) * 0.05) - days.count(False)
```

### check
```python
print(sli, budget_left)
```

### explain
At 95% over 30 days only 1 failing day is allowed (floor of 1.5). With 3 failures the budget is overspent by 2 (the result is -2), which signals a freeze on risky changes.

## quiz
### What is an error budget?
- [ ] Money for incidents
- [x] The amount of unreliability allowed by the SLO (1 minus SLO)
- [ ] The SLA penalty
- [ ] Number of engineers
> It balances reliability and feature velocity.

### Why alert on burn rate?
- [ ] It is cheaper
- [x] It pages for sustained, budget-threatening problems instead of every blip
- [ ] It replaces monitoring
- [ ] It removes SLOs
> Fewer noisy pages, faster response to real problems.

## mistake: 100% reliability targets
Perfect reliability is infinitely expensive and stalls change. Choose a realistic SLO.

## mistake: SLIs nobody cares about
CPU usage is not what users feel. Measure outcomes: success rate, latency, freshness.

## study
- Define three SLIs and SLOs for a pipeline you own.
- Read the Google SRE book chapters on SLOs and alerting.

## resources
- [Google SRE book: service level objectives](https://sre.google/sre-book/service-level-objectives/) — free
- [SRE workbook: alerting on SLOs](https://sre.google/workbook/alerting-on-slos/) — free
