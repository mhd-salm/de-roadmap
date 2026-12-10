id: tooling
title: Developer tooling
level: beginner
summary: Virtual environments, command-line arguments, logging and config: the habits that make scripts deployable.
keywords: venv pip argparse logging env config dotenv ide debugger

## explain
A script becomes a *tool* when it takes arguments, logs what it does, reads configuration from the environment, and runs the same on every machine.

- **Virtual environments** (`python -m venv .venv`) isolate dependencies per project; pin versions in `requirements.txt` or `pyproject.toml` so builds are reproducible.
- **argparse** gives your script a CLI with help text and validation.
- **logging** (not `print`) gives levels, timestamps and routing, which log collectors need.
- **Configuration** comes from the environment (`os.environ`); **secrets never go in code**.
- A debugger and a good editor beat print-debugging for anything non-trivial.

## analogy
A virtual environment is a separate toolbox per project, so upgrading a wrench for one project never breaks another.

## realWorld
The same `load_orders.py --date 2024-06-01 --dry-run` runs on a laptop, in CI and in a container, with database credentials supplied through environment variables.

## takeaways
- One virtual environment per project; pin dependencies.
- Use argparse for options and logging for output.
- Read config and secrets from the environment.
- Make scripts safe to rerun (see Idempotency).

## example: argparse without a terminal
```python
import argparse
p = argparse.ArgumentParser(prog="load_orders")
p.add_argument("--date", required=True)
p.add_argument("--dry-run", action="store_true")
p.add_argument("--batch-size", type=int, default=1000)
args = p.parse_args(["--date", "2024-06-01", "--dry-run"])
print(args)
```
Pass a list to `parse_args` to test your CLI without a shell.

## example: logging to the output
```python
import logging, sys
logging.basicConfig(stream=sys.stdout, level=logging.INFO, format="%(levelname)s %(name)s: %(message)s", force=True)
log = logging.getLogger("etl")
log.debug("hidden")
log.info("loaded %d rows", 120)
log.warning("skipped %d bad rows", 3)
```
Level filtering means debug detail is free in production until you need it.

## example: Reading configuration
```python
import os
os.environ["DB_HOST"] = "localhost"
cfg = {
    "host": os.environ["DB_HOST"],
    "port": int(os.environ.get("DB_PORT", "5432")),
}
print(cfg)
```
Required settings use `[...]` (fail loudly if missing); optional ones use `.get` with a default.

## challenge: easy
Create a parser with a positional `path` and an optional `--limit` (int, default 10). Parse `["data.csv", "--limit", "5"]` into `args`.

### hint
`add_argument("path")`, `add_argument("--limit", type=int, default=10)`.

### solution
```python
import argparse
p = argparse.ArgumentParser()
p.add_argument("path")
p.add_argument("--limit", type=int, default=10)
args = p.parse_args(["data.csv", "--limit", "5"])
```

### check
```python
print(args.path, args.limit)
```

### explain
`type=int` converts and validates; a non-number would produce a clear error message.

## challenge: medium
Write `get_setting(env, name, default=None)` that returns `env[name]`, otherwise the default, and raises `KeyError` with the message `"missing setting: NAME"` when there is no default. Set `a = get_setting({"A": "1"}, "A")` and `b = get_setting({}, "B", "x")`; also capture the error text of a missing required setting `"C"` in `err`.

### hint
Use `None` to detect "no default".

### solution
```python
def get_setting(env, name, default=None):
    if name in env:
        return env[name]
    if default is not None:
        return default
    raise KeyError(f"missing setting: {name}")
a = get_setting({"A": "1"}, "A")
b = get_setting({}, "B", "x")
try:
    get_setting({}, "C")
except KeyError as e:
    err = e.args[0]
```

### check
```python
print(a, b, err)
```

### explain
Failing early with a clear name beats a mysterious error later in the pipeline.

## quiz
### Why use a virtual environment?
- [ ] It makes Python faster
- [x] To isolate each project's dependencies
- [ ] It is required by pip
- [ ] To hide your code
> Different projects can use different library versions safely.

### Where should database passwords live?
- [ ] In the source code
- [x] In environment variables or a secrets manager
- [ ] In a README
- [ ] In Git
> Code is shared and versioned; secrets must not be.

## mistake: Unpinned dependencies
`pip install pandas` today and next month can differ. Pin versions (and use a lock file) for reproducible jobs.

## study
- Turn one of your Python Lab scripts into a CLI with `argparse` and logging.
- Learn to use your editor's debugger with a breakpoint.

## resources
- [Python Packaging User Guide](https://packaging.python.org/en/latest/) — official
- [argparse tutorial](https://docs.python.org/3/howto/argparse.html) — official
