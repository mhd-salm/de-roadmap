id: git
title: Git & version control
level: beginner
summary: Understand commits as snapshots identified by hashes, and branches as moving labels.
keywords: git commit branch merge hash sha snapshot dag rebase

## explain
Git stores your project as a chain of **commits**. Each commit is a snapshot plus a pointer to its parent(s) plus a message, identified by a **hash** of its content. Change anything in history and every later hash changes, which is why history is tamper-evident.

### Key ideas
- **Working tree → staging area → repository**: `git add` stages, `git commit` records.
- A **branch** is just a movable label pointing to a commit. Creating one is nearly free.
- **Merge** joins histories (a commit with two parents); **rebase** replays your commits on a new base for a linear history.
- Remote: `git push`, `git fetch`, `git pull`.

### Habits that matter for data engineers
Small commits with clear messages; never commit secrets or data files; use pull requests so someone reviews SQL and pipeline changes; protect `main`; tag releases.

You will build a tiny content-addressed commit store to see why this works.

## analogy
Each commit is a numbered page in a ledger whose number is computed from the page contents *and* the previous page's number, so you cannot quietly edit an old page.

## realWorld
dbt projects, Airflow DAGs, Terraform and SQL migrations all live in Git. CI runs tests on every pull request, and deployments are triggered from merges.

## takeaways
- Commits are snapshots with parents, named by a hash.
- Branches are labels that move; they are cheap.
- Review changes through pull requests.
- Never commit secrets; rotate any that leak.

## example: A commit hash chain
```python
import hashlib

def commit(parent, files, message):
    body = f"parent {parent}\nmessage {message}\n" + "".join(f"{k}:{v}\n" for k, v in sorted(files.items()))
    return hashlib.sha1(body.encode()).hexdigest()[:8]

c1 = commit(None, {"etl.sql": "select 1"}, "init")
c2 = commit(c1, {"etl.sql": "select 2"}, "change query")
print(c1, c2)
print(commit(None, {"etl.sql": "select 1"}, "init") == c1)
```
Same content gives the same hash; a different parent or file gives a different one.

## example: Branches are labels
```python
commits = {}
branches = {}

def make(msg, parent):
    cid = f"c{len(commits) + 1}"
    commits[cid] = (parent, msg)
    return cid

branches["main"] = make("init", None)
branches["main"] = make("add pipeline", branches["main"])
branches["feature"] = branches["main"]            # git branch feature
branches["feature"] = make("add tests", branches["feature"])
branches["main"] = make("hotfix", branches["main"])

def log(branch):
    out, c = [], branches[branch]
    while c:
        parent, msg = commits[c]
        out.append(msg)
        c = parent
    return out

print(log("main"))
print(log("feature"))
```
The two branches share `init` and `add pipeline`, then diverge.

## challenge: easy
Write `ancestors(commits, start)` returning the list of commit ids from `start` back to the root, where `commits` maps each commit to its parent. Set `result = ancestors(commits, "c3")`.

### starter
```python
commits = {"c1": None, "c2": "c1", "c3": "c2", "c4": "c2"}
def ancestors(commits, start):
    ...
result = ancestors(commits, "c3")
```

### hint
Follow the parent pointer until it is `None`.

### solution
```python
commits = {"c1": None, "c2": "c1", "c3": "c2", "c4": "c2"}
def ancestors(commits, start):
    out, c = [], start
    while c:
        out.append(c)
        c = commits[c]
    return out
result = ancestors(commits, "c3")
```

### check
```python
print(result)
```

### explain
`c4` is on another branch from `c2`; walking from `c3` never visits it.

## challenge: medium
Find the **merge base**: write `merge_base(commits, a, b)` returning the nearest common ancestor of two commits (same commit-to-parent mapping as before: `{"c1": None, "c2": "c1", "c3": "c2", "c4": "c2"}`). Set `base = merge_base(commits, "c3", "c4")`.

### starter
```python
commits = {"c1": None, "c2": "c1", "c3": "c2", "c4": "c2"}
def merge_base(commits, a, b):
    ...
base = merge_base(commits, "c3", "c4")
```

### hint
Collect all ancestors of `a` in a set, then walk up from `b` until you hit one.

### solution
```python
commits = {"c1": None, "c2": "c1", "c3": "c2", "c4": "c2"}
def chain(c):
    out = []
    while c:
        out.append(c)
        c = commits[c]
    return out
def merge_base(commits, a, b):
    seen = set(chain(a))
    for c in chain(b):
        if c in seen:
            return c
base = merge_base(commits, "c3", "c4")
```

### check
```python
print(base)
```

### explain
Git uses the merge base to decide what each branch changed relative to the shared starting point (a three-way merge).

## quiz
### What is a Git branch?
- [ ] A full copy of the repository
- [x] A movable label that points to a commit
- [ ] A kind of backup
- [ ] A remote server
> Branches are cheap pointers.

### Why does changing an old commit change all later hashes?
- [ ] Hashes are random
- [x] Each commit's hash includes its parent's hash
- [ ] Git recomputes hashes at night
- [ ] It does not
> That is what makes the history tamper-evident.

## mistake: Committing secrets or large data files
Once pushed, a secret must be treated as leaked: rotate it. Keep data out of Git (use `.gitignore`, object storage or DVC).

## mistake: Force-pushing shared branches
`git push --force` rewrites history others have built on. Use `--force-with-lease` only on your own branches.

## study
- Practise `branch`, `merge`, `rebase`, `stash` and `reset` in a throwaway repository.
- Open a pull request on your own project and review it as if it were someone else's.

## resources
- [Pro Git (free book)](https://git-scm.com/book/en/v2) — the standard reference
- [Learn Git Branching](https://learngitbranching.js.org/) — interactive visual exercises
