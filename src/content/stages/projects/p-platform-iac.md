id: p-platform-iac
title: Project 7: Platform as code with plan and CI
level: advanced
summary: Describe infrastructure declaratively, compute a Terraform-style plan, enforce policy checks and gate changes in CI.
keywords: project terraform infrastructure as code plan diff desired state policy ci cd gate opa checkov pipeline platform

## explain
**Goal:** understand what `terraform plan` really does by building a miniature version, then use the real tool.

### Build it
1. Write the **desired state** of your data platform: buckets, a database, a scheduler, IAM roles (as Terraform or YAML).
2. A **plan** compares desired state with the **actual** state and lists **create**, **update** and **destroy** actions, never touching anything yet.
3. **Policy checks** run on the plan: no public buckets, encryption on, required tags, no wildcard IAM, destroying a database needs approval.
4. **CI**: on every pull request run format, validate, plan and the policy checks; post the plan as a comment; apply only after review, on the main branch.
5. Keep **state** safe (remote backend with locking) and keep secrets out of code.
6. Then do the real thing: Terraform with a free-tier cloud account or LocalStack.

### Deliverables
`infra/` with Terraform, a CI workflow with plan and policy checks, a README describing the apply process and rollback.

## analogy
A plan is a shopping list diff: compare the list of what you want with what is in the fridge, and write down what to buy and what to throw away, before touching anything.

## realWorld
Teams that gate infrastructure changes with a reviewed plan and automated policy checks avoid the classic outage where one command deletes a production database.

## takeaways
- Declare desired state; the tool computes the diff.
- Review the plan, then apply the same plan.
- Automate policy checks before apply.
- Protect state and secrets.

## example: A miniature plan
```python
def plan(desired, actual):
    actions = []
    for name, spec in desired.items():
        if name not in actual: actions.append(("create", name))
        elif actual[name] != spec: actions.append(("update", name))
    for name in actual:
        if name not in desired: actions.append(("destroy", name))
    return sorted(actions, key=lambda a: (a[1], a[0]))
desired = {"bucket.raw": {"public": False}, "bucket.clean": {"public": False}, "db.main": {"size": "large"}}
actual = {"bucket.raw": {"public": True}, "db.main": {"size": "large"}, "queue.old": {}}
for a in plan(desired, actual): print(a)
```
`bucket.raw` is updated (public to private), `bucket.clean` is created and `queue.old` would be destroyed.

## example: Policy checks on a plan
```python
def policy(desired, plan_actions):
    problems = []
    for name, spec in desired.items():
        if name.startswith("bucket.") and spec.get("public"):
            problems.append(f"{name}: public bucket")
        if name.startswith("bucket.") and not spec.get("encrypted", False):
            problems.append(f"{name}: not encrypted")
    for action, name in plan_actions:
        if action == "destroy" and name.startswith("db."):
            problems.append(f"{name}: destroying a database needs manual approval")
    return problems
desired = {"bucket.raw": {"public": True, "encrypted": True}, "bucket.clean": {"public": False}}
print(policy(desired, [("destroy", "db.old"), ("update", "bucket.raw")]))
```
CI would fail this change: a public bucket, a bucket without encryption and a database destroy.

## challenge: easy
Write `summary(actions)` returning counts as a dict with keys `create`, `update`, `destroy` (zero if absent). Set `r = summary(acts)`.

### starter
```python
acts = [("create", "a"), ("update", "b"), ("create", "c"), ("destroy", "d")]
```

### hint
Start from a dict of zeros and increment.

### solution
```python
acts = [("create", "a"), ("update", "b"), ("create", "c"), ("destroy", "d")]
def summary(actions):
    out = {"create": 0, "update": 0, "destroy": 0}
    for a, _ in actions:
        out[a] += 1
    return out
r = summary(acts)
```

### check
```python
print(r)
```

### explain
Terraform prints exactly this: "Plan: 2 to add, 1 to change, 1 to destroy."

## challenge: medium
Write `required_tags(desired, tags)` returning a sorted list of resource names that are **missing** any tag in `tags` (each spec has a `"tags"` dict). Set `r = required_tags(desired, ["owner", "env"])`.

### starter
```python
desired = {
    "bucket.raw": {"tags": {"owner": "data", "env": "prod"}},
    "db.main": {"tags": {"owner": "data"}},
    "queue.x": {},
}
```

### hint
For each resource, check `all(t in spec.get("tags", {}) for t in tags)`.

### solution
```python
desired = {
    "bucket.raw": {"tags": {"owner": "data", "env": "prod"}},
    "db.main": {"tags": {"owner": "data"}},
    "queue.x": {},
}
def required_tags(desired, tags):
    return sorted(n for n, spec in desired.items() if not all(t in spec.get("tags", {}) for t in tags))
r = required_tags(desired, ["owner", "env"])
```

### check
```python
print(r)
```

### explain
Tag policies make cost allocation and ownership possible; tools like Checkov and OPA enforce them automatically.

## quiz
### What does a plan do?
- [ ] Applies changes immediately
- [x] Shows the create, update and destroy actions needed, without changing anything
- [ ] Deletes state
- [ ] Formats code
> Review first, then apply the same plan.

### Where should policy checks run?
- [ ] After apply
- [x] In CI on the plan, before apply
- [ ] Only manually
- [ ] In production
> Catch problems before they exist.

## mistake: Applying from a laptop with local state
No locking, no review, no audit trail. Use a remote backend and CI.

## mistake: Secrets in the repository
They leak. Reference a secret manager and keep tfvars out of git.

## study
- [ ] Write Terraform (or YAML) for a bucket, a database and a role.
- [ ] Run plan and read every line.
- [ ] Add policy checks (public access, encryption, tags).
- [ ] Add a CI workflow: validate, plan, policy, then manual approve to apply.
- [ ] Set up remote state with locking.
- [ ] Practise a rollback and write it in the README.

## resources
- [Terraform tutorials](https://developer.hashicorp.com/terraform/tutorials) — official
- [Checkov](https://www.checkov.io/) — policy as code scanner
