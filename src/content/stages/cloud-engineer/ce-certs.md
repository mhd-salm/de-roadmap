id: ce-certs
title: Cloud certifications: a study planner
level: beginner
summary: Plan certification study with spaced repetition and weighted domains, using small scheduling programs.
keywords: certification cloud engineer solutions architect cka terraform study plan spaced repetition exam domains weights

## explain
For a cloud-engineer path, common choices are **AWS Solutions Architect Associate**, **AWS SysOps/DevOps Engineer**, **Azure Administrator (AZ-104)**, **Google Associate Cloud Engineer**, **Certified Kubernetes Administrator (CKA)** and **HashiCorp Terraform Associate**. Always confirm the current exam list, objectives and prices on the vendor site, as they change.

### Study that works
1. Download the **exam guide** with **domain weights**; allocate time in proportion to weight.
2. **Do the labs** (free tier, sandbox, kind/minikube): exam scenarios reward hands-on judgement.
3. **Spaced repetition**: review material at growing intervals (1, 3, 7, 14 days) instead of cramming.
4. **Practice exams** early to find weak areas; review every wrong answer and why the right one is right.
5. **Book the exam** to set a deadline; plan the final week for review and rest.

Certifications support, not replace, hands-on work: pair each with a small project (Terraform a VPC, deploy a pipeline).

You will build two small tools: a spaced-repetition scheduler and a weighted-time planner.

## analogy
Study like training for a race: regular sessions with rising difficulty and rest, not one huge run the night before.

## realWorld
A candidate who splits 80 hours by exam domain weights and reviews wrong answers passes more reliably than one who watches videos passively.

## takeaways
- Study in proportion to domain weights.
- Use spaced repetition, not cramming.
- Combine labs with practice exams.
- Verify current exam details on the vendor site.

## example: Spaced repetition schedule
```python
from datetime import date, timedelta
def schedule(start, intervals=(1, 3, 7, 14, 30)):
    return [str(start + timedelta(days=d)) for d in intervals]
print(schedule(date(2024, 6, 1)))
```
Each topic is revisited just before you would forget it.

## example: Time per domain by weight
```python
weights = {"Networking": 0.28, "Security": 0.24, "Compute": 0.22, "Storage": 0.16, "Cost": 0.10}
total_hours = 60
plan = {d: round(w * total_hours, 1) for d, w in weights.items()}
print(plan, sum(plan.values()))
```
Heavier domains get proportionally more hours (illustrative weights; use the real exam guide).

## example: Find weak domains from practice results
```python
results = {"Networking": (14, 20), "Security": (9, 20), "Compute": (17, 20), "Storage": (11, 20)}
scores = {d: round(c / n * 100) for d, (c, n) in results.items()}
weak = sorted((s, d) for d, s in scores.items())[:2]
print(scores)
print([d for _, d in weak])
```
Focus the next study block on the two weakest domains.

## challenge: easy
Compute the review dates after studying on 2024-03-01 with intervals 2, 5 and 10 days. Set `dates` to a list of `YYYY-MM-DD` strings.

### hint
`date + timedelta(days=d)`

### solution
```python
from datetime import date, timedelta
dates = [str(date(2024, 3, 1) + timedelta(days=d)) for d in (2, 5, 10)]
```

### check
```python
print(dates)
```

### explain
Growing gaps keep revision efficient.

## challenge: medium
Given `weights` summing to 1 and `hours = 40`, set `plan` (dict domain to hours rounded to 1 decimal) and `weakest` to the domain with the lowest score in `scores`.

### starter
```python
weights = {"A": 0.5, "B": 0.3, "C": 0.2}
scores = {"A": 80, "B": 55, "C": 70}
hours = 40
```

### hint
`min(scores, key=scores.get)`

### solution
```python
weights = {"A": 0.5, "B": 0.3, "C": 0.2}
scores = {"A": 80, "B": 55, "C": 70}
hours = 40
plan = {d: round(w * hours, 1) for d, w in weights.items()}
weakest = min(scores, key=scores.get)
```

### check
```python
print(plan, weakest)
```

### explain
Combining weights and practice scores targets time where it pays most.

## quiz
### Why use spaced repetition?
- [ ] It is faster to schedule
- [x] Reviewing just before forgetting improves long-term retention
- [ ] It replaces labs
- [ ] It removes practice exams
> Cramming fades quickly.

### Where should you confirm exam details?
- [ ] A forum post from years ago
- [x] The vendor's official exam page
- [ ] A random video
- [ ] A friend's memory
> Objectives and prices change.

## mistake: Only watching videos
Passive study feels productive but fails on scenario questions. Do labs and practice questions.

## mistake: Ignoring domain weights
Time goes to favourite topics. Allocate by weight and weakness.

## study
- Pick one associate-level exam and write a six-week plan with weekly labs.
- Build a flashcard set from every practice question you got wrong.

## resources
- [AWS certification paths](https://aws.amazon.com/certification/) — official
- [CNCF Kubernetes certifications](https://www.cncf.io/training/certification/) — CKA/CKAD
