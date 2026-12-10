id: terraform
title: Terraform & infrastructure as code
level: intermediate
summary: Understand desired state, plan vs apply and state files by building a tiny plan/apply engine.
keywords: terraform iac infrastructure as code plan apply state drift module provider declarative idempotent

## explain
**Infrastructure as code (IaC)** describes servers, networks, buckets and warehouses in files, kept in Git, reviewed and applied by tools. **Terraform** (and OpenTofu) is declarative: you describe the **desired state**, and Terraform computes the changes needed to reach it from the **current state**.

```hcl
resource "aws_s3_bucket" "raw" {
  bucket = "acme-raw-data"
}
```

### Workflow
1. `terraform init` (download providers).
2. `terraform plan`: compare desired config with **state** and reality; show **create / update / destroy**.
3. `terraform apply`: perform the plan and update the **state file**.

### Key ideas
- **State** maps resources in your config to real objects; store it **remotely with locking** (an S3 backend with locking, or Terraform Cloud), never in Git, and treat it as sensitive.
- **Drift**: reality changed outside Terraform; plan reveals it.
- **Modules** reuse patterns; **variables/outputs** parameterise them.
- Plan is **idempotent**: applying twice changes nothing the second time.
- Review the plan in pull requests; protect production with approvals.

You will implement a miniature plan/apply engine on dictionaries.

## analogy
You give an architect the blueprint of the house you want; they compare it with the house that exists and produce a work order (plan) of only the changes required.

## realWorld
Data platform teams define buckets, IAM roles, VPCs and warehouses in Terraform, so a new environment is a `terraform apply` rather than weeks of clicking.

## takeaways
- Declare the desired state; Terraform computes the diff.
- Always read `plan` before `apply`.
- Remote, locked state; never commit it.
- Applying is idempotent; drift shows up in plan.

## example: A mini plan
```python
def plan(desired, current):
    actions = []
    for name, cfg in desired.items():
        if name not in current:
            actions.append(("create", name))
        elif current[name] != cfg:
            actions.append(("update", name))
    for name in current:
        if name not in desired:
            actions.append(("destroy", name))
    return sorted(actions)

desired = {"bucket.raw": {"versioning": True}, "bucket.curated": {"versioning": False}}
current = {"bucket.raw": {"versioning": False}, "bucket.old": {"versioning": False}}
print(plan(desired, current))
```
One create, one update and one destroy: exactly the three kinds of change in a Terraform plan.

## example: Apply and idempotency
```python
def plan(desired, current):
    return sorted([("create", n) for n in desired if n not in current] +
                  [("update", n) for n in desired if n in current and desired[n] != current[n]] +
                  [("destroy", n) for n in current if n not in desired])

def apply(desired, current):
    for action, name in plan(desired, current):
        if action == "destroy":
            del current[name]
        else:
            current[name] = dict(desired[name])
    return current

desired = {"vpc": {"cidr": "10.0.0.0/16"}, "db": {"size": "small"}}
state = {}
apply(desired, state)
print(plan(desired, state))    # nothing left to do
```
The second plan is empty: applying again is a no-op.

## example: Detecting drift
```python
desired = {"sg-web": {"port": 443}}
state = {"sg-web": {"port": 443}}
reality = {"sg-web": {"port": 443}, "sg-hacked": {"port": 22}}
drift_extra = sorted(set(reality) - set(state))
drift_changed = [n for n in state if n in reality and reality[n] != state[n]]
print(drift_extra, drift_changed)
```
Someone created a resource by hand; `terraform plan` (with refresh) surfaces it so you can import or remove it.

## challenge: easy
Using the `plan` function from the example (re-create it), set `actions` to the plan for `desired = {"a": 1, "b": 2}` and `current = {"b": 2, "c": 3}`.

### starter
```python
def plan(desired, current):
    ...
```

### hint
create = in desired not in current; destroy = in current not in desired; update = in both but different.

### solution
```python
def plan(desired, current):
    return sorted([("create", n) for n in desired if n not in current] +
                  [("update", n) for n in desired if n in current and desired[n] != current[n]] +
                  [("destroy", n) for n in current if n not in desired])
actions = plan({"a": 1, "b": 2}, {"b": 2, "c": 3})
```

### check
```python
print(actions)
```

### explain
`b` is unchanged, so it is left alone.

## challenge: medium
Write `diff(desired, current)` that returns for each updated resource the keys that differ, as a dict `{name: sorted_keys}`. Set `d = diff(desired, current)`.

### starter
```python
desired = {"db": {"size": "large", "backup": True}, "web": {"port": 80}}
current = {"db": {"size": "small", "backup": True}, "web": {"port": 80}}
```

### hint
For each name in both, collect keys where values differ.

### solution
```python
desired = {"db": {"size": "large", "backup": True}, "web": {"port": 80}}
current = {"db": {"size": "small", "backup": True}, "web": {"port": 80}}
def diff(desired, current):
    out = {}
    for n in desired:
        if n in current:
            keys = sorted(k for k in set(desired[n]) | set(current[n]) if desired[n].get(k) != current[n].get(k))
            if keys:
                out[n] = keys
    return out
d = diff(desired, current)
```

### check
```python
print(d)
```

### explain
`terraform plan` shows exactly this attribute-level diff (`~ size: "small" -> "large"`).

## quiz
### What is the Terraform state file for?
- [ ] Logging
- [x] Mapping config resources to the real objects Terraform manages
- [ ] Storing passwords on purpose
- [ ] Caching plans
> It tracks what Terraform created.

### Why run plan before apply?
- [ ] Apply needs it
- [x] To review exactly what will be created, changed or destroyed
- [ ] It is faster
- [ ] It locks state
> Prevents surprises such as destroying a database.

## mistake: State in Git or on a laptop
It leaks secrets and breaks collaboration. Use remote, locked state.

## mistake: Editing resources by hand
Creates drift that the next apply may undo. Change through code.

## study
- Write Terraform for a bucket and an IAM role, run `plan` and `apply` against a free-tier account.
- Read about `terraform import` and `moved` blocks.

## resources
- [Terraform documentation](https://developer.hashicorp.com/terraform/docs) — official
- [OpenTofu](https://opentofu.org/docs/) — open-source fork docs
