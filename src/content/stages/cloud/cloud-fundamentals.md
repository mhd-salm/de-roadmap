id: cloud-fundamentals
title: Cloud fundamentals & IAM
level: beginner
summary: Regions, shared responsibility and how IAM policies are evaluated, with a policy evaluator you build yourself.
keywords: cloud iam policy allow deny least privilege region availability zone shared responsibility role arn

## explain
### The building blocks
- **Region**: a geographic area with several **availability zones** (isolated data centres). Spread across zones for availability; choose regions for latency, price and data-residency law.
- **Shared responsibility**: the provider secures the cloud (hardware, facilities); you secure what you put in it (configuration, identities, data).
- **Compute, storage, network, managed services**: the four categories every provider offers under different names (EC2/Compute Engine/VMs, S3/GCS/Blob, VPC/VNet, RDS/Cloud SQL/Azure SQL).
- **Pay-as-you-go**: you pay for use; cost control is part of the job.

### IAM (identity and access management)
Who (**principal**: user, role, service) may do what (**action**) on which **resource**, under which **conditions**. Rules:
1. Everything is **denied by default**.
2. An explicit **Allow** grants access.
3. An explicit **Deny** always wins.
Prefer **roles** with temporary credentials over long-lived keys, and give pipelines their own least-privilege role.

## analogy
A cloud account is an office building. IAM is the badge system: the default is no access, badges grant specific doors, and a "banned" flag overrides any badge.

## realWorld
An Airflow worker assumes a role allowed `s3:GetObject` on `raw/*` and `s3:PutObject` on `curated/*`, and nothing else.

## takeaways
- Default deny; explicit deny beats allow.
- Use roles and temporary credentials, not shared keys.
- You are responsible for your configuration and data.
- Design for multiple zones; pick regions deliberately.

## example: A tiny IAM evaluator
```python
from fnmatch import fnmatch

def allowed(policies, action, resource):
    decision = False
    for p in policies:
        if fnmatch(action, p["action"]) and fnmatch(resource, p["resource"]):
            if p["effect"] == "Deny":
                return False
            decision = True
    return decision

policies = [
    {"effect": "Allow", "action": "s3:*", "resource": "arn:bucket/raw/*"},
    {"effect": "Deny",  "action": "s3:Delete*", "resource": "*"},
]
print(allowed(policies, "s3:GetObject", "arn:bucket/raw/a.csv"))
print(allowed(policies, "s3:DeleteObject", "arn:bucket/raw/a.csv"))
print(allowed(policies, "s3:GetObject", "arn:bucket/private/x"))
```
Allowed by the wildcard; the delete is refused by the explicit Deny; the third is denied by default.

## example: Spotting over-broad policies
```python
policies = [
    {"name": "etl", "action": "s3:GetObject", "resource": "arn:bucket/raw/*"},
    {"name": "admin-ish", "action": "*", "resource": "*"},
]
risky = [p["name"] for p in policies if p["action"] == "*" or p["resource"] == "*"]
print(risky)
```
Wildcards on both action and resource are a red flag in reviews.

## example: Availability with zones
```python
def availability(per_zone, zones_needed, zones):
    from math import comb
    up = 0.0
    for k in range(zones_needed, zones + 1):
        up += comb(zones, k) * per_zone ** k * (1 - per_zone) ** (zones - k)
    return up
print(round(availability(0.99, 1, 1), 6), round(availability(0.99, 1, 3), 6))
```
Three independent zones with at least one needed raise 99% to 99.9999%, assuming independent failures.

## challenge: easy
Use `fnmatch` to set `matches` to the list of keys in `keys` that match the pattern `raw/2024-*/*.csv`.

### starter
```python
keys = ["raw/2024-01/a.csv", "raw/2023-12/b.csv", "raw/2024-02/c.csv", "raw/2024-02/c.json"]
```

### hint
`[k for k in keys if fnmatch(k, pattern)]`

### solution
```python
from fnmatch import fnmatch
keys = ["raw/2024-01/a.csv", "raw/2023-12/b.csv", "raw/2024-02/c.csv", "raw/2024-02/c.json"]
matches = [k for k in keys if fnmatch(k, "raw/2024-*/*.csv")]
```

### check
```python
print(matches)
```

### explain
Policy resources use the same wildcard idea.

## challenge: medium
Write `allowed(policies, action, resource)` (default deny, explicit deny wins) and set `r = [allowed(P, a, "db/orders") for a in ("db:Read", "db:Write", "db:Drop")]`.

### starter
```python
P = [
    {"effect": "Allow", "action": "db:*", "resource": "db/*"},
    {"effect": "Deny", "action": "db:Drop", "resource": "*"},
]
def allowed(policies, action, resource):
    ...
```

### hint
Return False immediately on a matching Deny; remember a matching Allow.

### solution
```python
from fnmatch import fnmatch
P = [
    {"effect": "Allow", "action": "db:*", "resource": "db/*"},
    {"effect": "Deny", "action": "db:Drop", "resource": "*"},
]
def allowed(policies, action, resource):
    ok = False
    for p in policies:
        if fnmatch(action, p["action"]) and fnmatch(resource, p["resource"]):
            if p["effect"] == "Deny":
                return False
            ok = True
    return ok
r = [allowed(P, a, "db/orders") for a in ("db:Read", "db:Write", "db:Drop")]
```

### check
```python
print(r)
```

### explain
Order of statements does not matter: any matching Deny wins.

## quiz
### What if no policy matches an action?
- [ ] It is allowed
- [x] It is denied (default deny)
- [ ] The provider decides
- [ ] It depends on the region
> Access must be granted explicitly.

### Allow and Deny both match. Result?
- [ ] Allow
- [x] Deny
- [ ] Error
- [ ] The later one wins
> Explicit deny always overrides.

## mistake: Long-lived access keys in code
Keys leak through repos and logs. Use roles with short-lived credentials.

## mistake: Everything in one region and one zone
A single failure takes you down. Use multiple zones for critical services.

## study
- Create a free-tier account, set a budget alert first, then a least-privilege role for a script.
- Compare service names across AWS, GCP and Azure in a table.

## resources
- [AWS IAM user guide](https://docs.aws.amazon.com/IAM/latest/UserGuide/introduction.html) — official
- [Google Cloud IAM overview](https://cloud.google.com/iam/docs/overview) — official
