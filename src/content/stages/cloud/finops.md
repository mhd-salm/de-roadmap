id: finops
title: FinOps: controlling cloud cost
level: advanced
summary: Allocate spend by tag, set budget alerts, find idle waste and compute unit costs, with small cost-analysis programs.
keywords: finops cloud cost tagging allocation budget anomaly idle resources auto-suspend egress unit cost savings reserved spot

## explain
Cloud cost is a data problem: a bill with millions of line items. **FinOps** makes spend visible, owned and optimised.

### The loop
1. **Inform**: tag every resource (`team`, `project`, `env`, `owner`) and allocate costs; untagged spend is a red flag.
2. **Optimise**: remove waste and pick cheaper options.
3. **Operate**: budgets, alerts and regular reviews.

### Biggest levers on a data platform
- **Always-on compute**: clusters and warehouses left running overnight. Use auto-suspend, auto-termination and schedules.
- **Query scan volume**: pay-per-scan engines (BigQuery, Athena) cost by bytes read. Partition, cluster and select columns.
- **Storage**: lifecycle rules to cheaper tiers, delete old temp data, compress, compact small files.
- **Data transfer**: egress to the internet and cross-region traffic can dwarf storage costs; keep compute near data.
- **Commitments**: reserved capacity or savings plans for steady baselines, spot or preemptible instances for fault-tolerant batch jobs.

### Measure unit cost
Total spend can rise healthily when the business grows. Track **unit costs**: cost per TB processed, per pipeline run, per 1,000 events. If unit cost falls while spend rises, you are scaling efficiently.

The examples work on a small in-memory "bill" with illustrative prices; always check current vendor pricing.

## analogy
A cloud bill is like a household electricity bill with no names on the meters: until you label which device uses what, you cannot know whether the heater or the fridge is the problem.

## realWorld
A team discovered a forgotten development warehouse running every night, costing more than the production pipeline. A scheduled auto-suspend and a tag-based report would have shown it in a day.

## takeaways
- Tag everything and allocate costs to owners.
- Fix idle and over-provisioned compute first; it is usually the biggest win.
- Reduce scanned bytes and cross-region traffic.
- Track unit cost, not just total spend.

## example: Cost allocation by tag
```python
from collections import defaultdict
bill = [
    {"service": "warehouse", "usd": 1200.0, "tags": {"team": "analytics", "env": "prod"}},
    {"service": "storage",   "usd": 300.0,  "tags": {"team": "analytics", "env": "prod"}},
    {"service": "cluster",   "usd": 900.0,  "tags": {"team": "ml", "env": "dev"}},
    {"service": "egress",    "usd": 450.0,  "tags": {}},
]
by_team = defaultdict(float)
for line in bill:
    by_team[line["tags"].get("team", "UNTAGGED")] += line["usd"]
total = sum(by_team.values())
print({k: round(v, 2) for k, v in sorted(by_team.items())}, round(by_team["UNTAGGED"] / total * 100, 1), "% untagged")
```
About 16% of spend has no owner. Allocation reports and tag policies make that number go to zero.

## example: Idle resources and potential savings
```python
resources = [
    {"name": "dev-wh", "usd_per_hour": 4.0, "busy_hours": 30, "hours": 720},
    {"name": "prod-wh", "usd_per_hour": 8.0, "busy_hours": 600, "hours": 720},
    {"name": "ml-gpu", "usd_per_hour": 3.0, "busy_hours": 20, "hours": 720},
]
for r in resources:
    util = r["busy_hours"] / r["hours"]
    idle_cost = (r["hours"] - r["busy_hours"]) * r["usd_per_hour"]
    flag = "IDLE" if util < 0.15 else "ok"
    print(f"{r['name']:8} utilisation {util:5.1%} idle cost ${idle_cost:8.2f} {flag}")
```
Auto-suspending the two mostly idle resources would save most of their monthly cost.

## example: Unit cost and a budget alert
```python
monthly = [("Jan", 10_000, 50), ("Feb", 11_000, 70), ("Mar", 14_000, 70)]   # (month, spend USD, TB processed)
for m, usd, tb in monthly:
    print(m, "unit cost $", round(usd / tb, 2), "per TB")
def budget_alert(spend_to_date, budget, day, days=30):
    projected = spend_to_date / day * days
    return "ALERT" if projected > budget else "ok", round(projected)
print(budget_alert(6_000, 10_000, 12))
```
March spend rose 27% but unit cost went from $157 to $200 per TB, which means efficiency got worse. The alert projects the month-end bill from spending so far: $15,000 against a $10,000 budget.

## challenge: easy
Compute `pct` = the percentage of total spend that is untagged (lines with an empty `tags` dict), rounded to 1 decimal.

### starter
```python
bill = [{"usd": 100.0, "tags": {"team": "a"}}, {"usd": 50.0, "tags": {}}, {"usd": 350.0, "tags": {"team": "b"}}, {"usd": 100.0, "tags": {}}]
```

### hint
Sum the untagged `usd` and divide by the total.

### solution
```python
bill = [{"usd": 100.0, "tags": {"team": "a"}}, {"usd": 50.0, "tags": {}}, {"usd": 350.0, "tags": {"team": "b"}}, {"usd": 100.0, "tags": {}}]
untagged = sum(l["usd"] for l in bill if not l["tags"])
pct = round(untagged / sum(l["usd"] for l in bill) * 100, 1)
```

### check
```python
print(pct)
```

### explain
Many organisations set a target such as "less than 5% untagged" and enforce tags in infrastructure code.

## challenge: medium
Write `savings(resources, threshold)` returning a sorted list of `(name, saving)` for resources whose utilisation (busy_hours / hours) is below `threshold`; `saving` is the idle cost (idle hours times `usd_per_hour`) rounded to 2 decimals, assuming auto-suspend would remove all idle hours. Set `r = savings(res, 0.2)`.

### starter
```python
res = [
    {"name": "a", "usd_per_hour": 2.0, "busy_hours": 100, "hours": 720},
    {"name": "b", "usd_per_hour": 5.0, "busy_hours": 600, "hours": 720},
    {"name": "c", "usd_per_hour": 1.5, "busy_hours": 10, "hours": 720},
]
```

### hint
Loop, compute utilisation, keep those below the threshold and sort by name.

### solution
```python
res = [
    {"name": "a", "usd_per_hour": 2.0, "busy_hours": 100, "hours": 720},
    {"name": "b", "usd_per_hour": 5.0, "busy_hours": 600, "hours": 720},
    {"name": "c", "usd_per_hour": 1.5, "busy_hours": 10, "hours": 720},
]
def savings(resources, threshold):
    out = []
    for r in resources:
        if r["busy_hours"] / r["hours"] < threshold:
            out.append((r["name"], round((r["hours"] - r["busy_hours"]) * r["usd_per_hour"], 2)))
    return sorted(out)
r = savings(res, 0.2)
```

### check
```python
print(r)
```

### explain
Real analysis would use measured utilisation and keep headroom, but the idea is the same: find low-utilisation, high-cost resources first.

## quiz
### What is usually the first place to look for cloud savings on a data platform?
- [ ] Renaming tables
- [x] Idle or over-provisioned compute, and scan volume
- [ ] Changing SQL dialects
- [ ] Deleting dashboards
> Always-on resources and wasteful scans dominate bills.

### Why track unit cost?
- [ ] Totals are unavailable
- [x] Spend can grow healthily with the business, but unit cost shows efficiency
- [ ] It replaces budgets
- [ ] It avoids tagging
> Cost per TB or per run normalises for growth.

## mistake: No tagging policy
Spend cannot be allocated, so nobody owns the savings. Enforce tags on creation.

## mistake: Buying commitments before right-sizing
You lock in waste. Optimise usage first, then commit to the steady baseline.

## study
- Export a month of billing data (or a sample) and allocate it by tag.
- Set a budget alert and an auto-suspend policy on a dev warehouse or cluster.

## resources
- [FinOps Foundation](https://www.finops.org/introduction/what-is-finops/) — framework
- [AWS Well-Architected: Cost Optimisation](https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/welcome.html) — pillar
