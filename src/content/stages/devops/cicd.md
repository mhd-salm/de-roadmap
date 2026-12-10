id: cicd
title: CI/CD for data projects
level: intermediate
summary: Parse a pipeline definition (GitHub Actions-style YAML), order jobs, and see what to test before merging.
keywords: ci cd github actions pipeline yaml test lint deploy workflow job step needs environment secrets

## explain
**CI** (continuous integration) automatically builds and tests every change; **CD** (continuous delivery/deployment) automatically releases what passes. For data projects a pull request should run:
1. **Lint/format** (SQL, Python).
2. **Unit tests** for transformations.
3. **Data tests** (e.g. `dbt build` on a small dev dataset).
4. **Build** the image.
5. On merge to `main`: **deploy** DAGs/models/infra (Terraform plan → apply), often with a manual approval for production.

A workflow file (GitHub Actions) declares triggers, jobs and steps:
```yaml
on: [pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: pip install -r requirements.txt
      - run: pytest
```
Jobs run in parallel unless one declares `needs:`. **Secrets** live in the CI system's secret store and are never printed. Prefer short-lived cloud credentials (OIDC) over long-lived keys.

You will parse a workflow with PyYAML (available in the Lab) and compute job order like a CI engine does.

## analogy
CI is a bouncer at the door of `main`: no change gets in until the tests and checks pass.

## realWorld
Every dbt or Airflow repository has a PR check that runs tests, then a deploy job that syncs DAG files or applies Terraform after merge.

## takeaways
- CI runs checks on every change; CD ships what passes.
- Jobs run in parallel unless linked by `needs`.
- Keep secrets in the secret store; use OIDC where possible.
- Protect `main` with required checks and reviews.

## example: Parse a workflow
```python
import yaml
wf = yaml.safe_load("""
name: ci
on: [pull_request]
jobs:
  lint:
    steps: [{run: ruff check .}]
  test:
    steps: [{run: pytest}]
  deploy:
    needs: [lint, test]
    steps: [{run: ./deploy.sh}]
""")
for name, job in wf["jobs"].items():
    print(name, job.get("needs", []))
```
The YAML becomes a plain dict that you can analyse.

## example: Order jobs into stages
```python
import graphlib
jobs = {"lint": [], "test": [], "build": ["test"], "deploy": ["lint", "build"]}
ts = graphlib.TopologicalSorter(jobs)
ts.prepare()
stages = []
while ts.is_active():
    ready = sorted(ts.get_ready())
    stages.append(ready)
    ts.done(*ready)
print(stages)
```
`lint` and `test` run in parallel, then `build`, then `deploy`.

## example: A unit test for a transformation
```python
def clean_status(s):
    return (s or "unknown").strip().lower()

def test_clean_status():
    assert clean_status("  Shipped ") == "shipped"
    assert clean_status(None) == "unknown"

test_clean_status()
print("tests passed")
```
CI runs functions like this (via `pytest`) on each pull request, catching regressions before they reach production data.

## challenge: easy
Parse the YAML `text` and set `jobs` to the sorted list of job names.

### starter
```python
import yaml
text = """
jobs:
  build: {}
  test: {}
  lint: {}
"""
```

### hint
`sorted(yaml.safe_load(text)["jobs"])`

### solution
```python
import yaml
text = """
jobs:
  build: {}
  test: {}
  lint: {}
"""
jobs = sorted(yaml.safe_load(text)["jobs"])
```

### check
```python
print(jobs)
```

### explain
A CI tool reads exactly this structure to know which jobs exist.

## challenge: medium
Given `needs` (job to list of prerequisites), set `order` to the list of stages (each a sorted list) of jobs that can run in parallel.

### starter
```python
needs = {"lint": [], "unit": [], "integration": ["unit"], "package": ["lint", "integration"], "deploy": ["package"]}
```

### hint
Use `graphlib.TopologicalSorter` with `get_ready` and `done`.

### solution
```python
import graphlib
needs = {"lint": [], "unit": [], "integration": ["unit"], "package": ["lint", "integration"], "deploy": ["package"]}
ts = graphlib.TopologicalSorter(needs)
ts.prepare()
order = []
while ts.is_active():
    ready = sorted(ts.get_ready())
    order.append(ready)
    ts.done(*ready)
```

### check
```python
print(order)
```

### explain
The number of stages is the minimum pipeline duration in "job lengths"; parallelising independent jobs shortens CI time.

## quiz
### What does `needs:` do in a workflow?
- [ ] Installs packages
- [x] Makes a job wait for the listed jobs to succeed
- [ ] Sets secrets
- [ ] Triggers the workflow
> Without `needs`, jobs run in parallel.

### Where should cloud credentials come from in CI?
- [ ] Committed to the repo
- [x] The secret store, ideally short-lived OIDC tokens
- [ ] Printed in logs
- [ ] A shared spreadsheet
> Long-lived keys in code or logs are a common breach source.

## mistake: Testing only the happy path
Pipelines break on nulls, duplicates and schema changes. Add test cases for them.

## mistake: Deploying from a laptop
Manual deploys are unreviewed and unrepeatable. Deploy from CI after merge.

## study
- Add a GitHub Actions workflow to your repo that runs `pytest` on pull requests.
- Add a required status check on `main`.

## resources
- [GitHub Actions documentation](https://docs.github.com/en/actions) — official
- [pytest documentation](https://docs.pytest.org/) — official
