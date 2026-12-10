id: cap-ship
title: Step 4: Ship it
level: advanced
summary: Score your repository against a ship checklist, generate a README skeleton and write a runbook so a stranger can run and fix your pipeline.
keywords: capstone ship ci readme runbook docker makefile reproducible portfolio checklist github actions talking points

## explain
A finished project is one a stranger can **run in one command**, **trust** (tests in CI) and **operate** (a runbook).

### Repository checklist
- **README**: problem, architecture diagram, how to run (one command), sample output, design decisions and trade-offs, limitations, cost.
- **Reproducible setup**: Dockerfile or `uv`/`pip` lock file; `make run`, `make test`.
- **CI** (GitHub Actions): lint, unit tests, data tests on a small sample, on every push.
- **Config and secrets** outside code (env vars), with an `.env.example`.
- **Runbook**: for each alert, what it means, how to check, how to fix, how to backfill.
- **Tests** for transformations (pure functions) and data tests for tables.
- **Git hygiene**: small commits, no data or secrets in the repo.

### Interview talking points
Prepare answers: why these tools, what broke and how you fixed it, how it scales 100x, what you would change with more time, what it costs. The README and runbook are your notes.

## analogy
Shipping is leaving a trail of signs: a stranger arrives, finds the entrance (README), the light switch (make run) and the fire exits (runbook).

## realWorld
Recruiters spend about a minute on a repository. A diagram, a one-command run, a green CI badge and a "design decisions" section make the difference between a skim and a call.

## takeaways
- One-command run, one-command test.
- CI proves it works on a clean machine.
- Document decisions, trade-offs and limits honestly.
- A runbook turns incidents into routine.

## example: Score a repository against the checklist
```python
CHECKLIST = {
    "README.md": 3, "Makefile": 1, "Dockerfile": 2, ".github/workflows/ci.yml": 3,
    ".env.example": 1, "docs/runbook.md": 2, "tests/": 3,
}
def score(files):
    got = {k: v for k, v in CHECKLIST.items() if k in files}
    return sum(got.values()), sorted(set(CHECKLIST) - set(got))
points, missing = score({"README.md", "Makefile", "tests/", ".github/workflows/ci.yml"})
print(points, "of", sum(CHECKLIST.values()), missing)
```
The missing list is your to-do list.

## example: Generate a README skeleton
```python
def readme(name, problem, run_cmd, decisions):
    fence = "`" * 3
    lines = [f"# {name}", "", "## Problem", problem, "", "## Run it", fence, run_cmd, fence, "", "## Design decisions"]
    lines += [f"- **{k}**: {v}" for k, v in decisions.items()]
    return "\n".join(lines)
print(readme("Transit delays", "Which routes run late?", "make run",
             {"DuckDB": "2 GB of data fits one node", "Batch": "24 h SLA"}))
```
Generating the skeleton from a spec keeps the README and the spec consistent.

## example: A runbook entry as data
```python
RUNBOOK = {
    "freshness_failed": {
        "meaning": "Newest row is older than the SLA.",
        "check": "Look at the last successful load in the run log; check the source API status.",
        "fix": "Rerun extract for the missing date, then run the DAG.",
        "backfill": "make backfill START=2024-05-01 END=2024-05-03",
    }
}
alert = "freshness_failed"
for step in ("meaning", "check", "fix", "backfill"):
    print(f"{step:9}: {RUNBOOK[alert][step]}")
```
On-call at 3 a.m. you should only have to follow the lines.

## challenge: easy
Set `missing` to the sorted list of checklist items not present in `files` (use the `CHECKLIST` keys).

### starter
```python
CHECKLIST = ["README.md", "Makefile", "Dockerfile", "tests/", ".env.example"]
files = {"README.md", "tests/", "main.py"}
```

### hint
`sorted(set(CHECKLIST) - files)`

### solution
```python
CHECKLIST = ["README.md", "Makefile", "Dockerfile", "tests/", ".env.example"]
files = {"README.md", "tests/", "main.py"}
missing = sorted(set(CHECKLIST) - files)
```

### check
```python
print(missing)
```

### explain
A set difference answers "what is still to do?" in one line.

## challenge: medium
Write `ci_commands(steps)` that returns the shell commands for a GitHub Actions job as a list, in order: `pip install -r requirements.txt` first, then `ruff check .` if `"lint"` is in `steps`, then `pytest -q` if `"test"` is in `steps`, then `python -m pipeline --sample` if `"sample"` is in `steps`. Set `r = [ci_commands(["test"]), ci_commands(["sample", "lint", "test"])]`.

### hint
Build the list conditionally in the fixed order, not in the order of `steps`.

### solution
```python
def ci_commands(steps):
    cmds = ["pip install -r requirements.txt"]
    if "lint" in steps: cmds.append("ruff check .")
    if "test" in steps: cmds.append("pytest -q")
    if "sample" in steps: cmds.append("python -m pipeline --sample")
    return cmds
r = [ci_commands(["test"]), ci_commands(["sample", "lint", "test"])]
```

### check
```python
print(r)
```

### explain
A fixed order makes CI predictable: install, lint, unit tests, then the sample run.

## quiz
### Which belongs in your README?
- [ ] Only the license
- [x] Problem, architecture diagram, one-command run and design decisions
- [ ] A list of every library version
- [ ] Your passwords
> It must explain the why and the how to run.

### What is a runbook for?
- [ ] Marketing
- [x] Step-by-step handling of each alert so anyone can respond
- [ ] Documenting the schema
- [ ] Listing the team
> It turns incidents into routine.

## mistake: Committing data files or secrets
Repositories bloat and leak credentials. Use `.gitignore`, `.env.example` and download scripts.

## mistake: A README that is only a title
Without how to run it and why it exists, nobody opens the code. Write the one-command run first.

## study
- Score your repo with the checklist and fix every missing item.
- Practise a five-minute walkthrough of the architecture, a failure you fixed and how it scales 100x.

## resources
- [GitHub Actions documentation](https://docs.github.com/en/actions) — CI
- [Make a README](https://www.makeareadme.com/) — structure guide
