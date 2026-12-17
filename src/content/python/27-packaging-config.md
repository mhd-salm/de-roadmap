id: py-packaging-config
order: 27
title: Packaging, Configuration & Command-Line Entry Points
level: expert
icon: 📦
prereqs: py-reliability
keywords: packaging pyproject toml src layout entry points console scripts dependencies pinning lock file virtual environment uv pip configuration settings environment variables secrets layered config precedence argparse subcommands main exit code dry run backfill date docker 12-factor
summary: Turn a script into a package that anyone can install and run: pyproject.toml, pinned dependencies, typed settings loaded once and validated at start-up, layered configuration, and a testable command-line interface.

## explain
The production lesson introduced environment variables, `argparse` and `pyproject.toml`. This lesson puts them together into the **shape of a pipeline project that a teammate (or a scheduler) can install and run without asking you anything**.

### A project layout that works
```
orders_pipeline/
├── pyproject.toml          # metadata, dependencies, entry points, tool settings
├── uv.lock / requirements.lock   # exact versions that were tested
├── src/orders_pipeline/
│   ├── __init__.py
│   ├── cli.py              # argparse + main()
│   ├── config.py           # Settings: read and validate configuration once
│   ├── extract.py  transform.py  load.py   # pure(ish) functions
├── tests/                  # pytest
├── Dockerfile
└── README.md
```
The **`src/` layout** prevents tests from accidentally importing the working directory instead of the installed package, so you notice packaging mistakes early.

### pyproject.toml
```toml
[project]
name = "orders-pipeline"
version = "0.3.0"
requires-python = ">=3.11"
dependencies = ["pandas>=2.2", "requests>=2.31", "pydantic>=2.6"]

[project.optional-dependencies]
dev = ["pytest", "ruff", "mypy"]

[project.scripts]
orders-pipeline = "orders_pipeline.cli:main"      # creates a command: orders-pipeline run --date ...

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[tool.pytest.ini_options]
testpaths = ["tests"]
```
- **`dependencies`** list what your code needs with *loose* ranges. Installing the package with `pip install -e ".[dev]"` (editable mode) gives you the command and lets you edit code without reinstalling.
- **`[project.scripts]`** turns a function into a command on the PATH, which is what schedulers and Docker `CMD` call.
- Tool settings (pytest, ruff, mypy) live in the same file.

### Reproducible environments
Loose ranges are for *libraries*; for an application you also need a **lock file** with exact versions (`uv lock`, `pip-tools`, Poetry) so that production runs the same versions you tested. Always work in a **virtual environment** (`python -m venv .venv` or `uv venv`), and in Docker install from the lock file. Upgrade dependencies deliberately, with the test suite as a safety net.

### Configuration: one place, validated at start-up
Rules that prevent most config incidents:
1. **Read configuration once**, in `config.py`, into a typed `Settings` object, and pass it to functions. Do not call `os.environ[...]` all over the code.
2. **Fail fast**: validate at start-up and report *all* problems at once (missing variables, a non-numeric batch size), not the first one after the job has been running for an hour.
3. **Layer sources with a clear precedence**: *defaults < config file < environment variables < command-line flags*. The most specific, most recent source wins.
4. **Secrets come from the environment or a secrets manager** (AWS Secrets Manager, Vault, the orchestrator's connections), never from code, Git or logs. Mask them in `repr`.
5. **The same code in every environment**; only configuration differs (dev, staging, prod).
6. Libraries such as **pydantic-settings** do the reading, converting and validating for you; the examples below show the principle with the standard library.

### Command-line interface
```python
def main(argv=None) -> int:
    args = build_parser().parse_args(argv)     # argv=None means sys.argv; pass a list in tests
    settings = load_settings(os.environ)
    ...
    return 0                                    # exit code: 0 = success, non-zero = failure

if __name__ == "__main__":
    raise SystemExit(main())
```
- Make `main` **take `argv` and return an exit code**, so tests call it directly.
- Use **subcommands** (`run`, `backfill`, `validate`) and explicit parameters such as `--date 2024-06-01` or `--start/--end`: pipelines get their date as an argument, never from "today", so a re-run or backfill is possible.
- Provide `--dry-run` (do everything except write) and meaningful `--help` text.
- A non-zero exit code is how Airflow, cron, Kubernetes and CI know a run failed.

### Docker
The image installs the package (`pip install .` or from the lock file) and sets `ENTRYPOINT ["orders-pipeline"]`; the orchestrator runs it with arguments and injects configuration through environment variables.

## analogy
A package is a **product with a manual and a power switch**: `pyproject.toml` is the label (what it is, what it needs), the lock file is the exact parts list, settings are the dials set once at the factory door (and checked before power-on), and the command line is the switch panel the scheduler presses.

## realWorld
A team's ETL lived in a notebook that only one person could run. Packaging it with a `pyproject.toml`, a lock file, typed settings and a CLI (`orders-pipeline run --date 2024-06-01`) let Airflow run it in a container, let a new colleague install it in two minutes, and made backfills a loop over dates. When a production variable was missing, the job now stopped in two seconds with a clear message instead of failing at 3 a.m. after loading half the data.

## takeaways
- Use a `src/` layout and a `pyproject.toml` with dependencies, entry points and tool settings.
- Applications need a lock file and a virtual environment; libraries use loose ranges.
- Load and validate configuration once into a typed Settings object; report all problems together; never scatter `os.environ`.
- Precedence: defaults < file < environment < command-line.
- `main(argv) -> int`, subcommands, an explicit `--date` and `--dry-run`: testable and schedulable.

## example: Read project metadata with tomllib
```python
import tomllib

TEXT = """
[project]
name = "orders-pipeline"
version = "0.3.0"
requires-python = ">=3.11"
dependencies = ["pandas>=2.2", "requests>=2.31", "pydantic>=2.6"]

[project.optional-dependencies]
dev = ["pytest", "ruff"]

[project.scripts]
orders-pipeline = "orders_pipeline.cli:main"
"""
cfg = tomllib.loads(TEXT)
proj = cfg["project"]
print(proj["name"], proj["version"], proj["requires-python"])
print(proj["dependencies"])
print(proj["optional-dependencies"]["dev"])
print(proj["scripts"])
```
`tomllib` is in the standard library from Python 3.11. Tools such as pip, uv and build backends read this same data.

## example: Typed settings, validated at start-up
```python
from dataclasses import dataclass

class ConfigError(Exception):
    pass

@dataclass(frozen=True)
class Settings:
    db_url: str
    batch_size: int = 10_000
    dry_run: bool = False

def load_settings(env):
    problems = []
    db_url = env.get("DB_URL")
    if not db_url:
        problems.append("DB_URL is required")
    try:
        batch_size = int(env.get("BATCH_SIZE", "10000"))
        if batch_size <= 0:
            problems.append("BATCH_SIZE must be positive")
    except ValueError:
        problems.append(f"BATCH_SIZE must be an integer, got {env.get('BATCH_SIZE')!r}")
        batch_size = 0
    dry_run = env.get("DRY_RUN", "false").strip().lower() in ("1", "true", "yes")
    if problems:
        raise ConfigError("; ".join(problems))
    return Settings(db_url, batch_size, dry_run)

print(load_settings({"DB_URL": "postgresql://localhost/dw", "DRY_RUN": "Yes"}))
try:
    load_settings({"BATCH_SIZE": "ten"})
except ConfigError as e:
    print("config error:", e)
```
Passing `env` in (instead of reading `os.environ` inside) makes the function trivial to test: in production you call `load_settings(os.environ)`. Both problems are reported together.

## example: Keep secrets out of reprs and logs
```python
from dataclasses import dataclass, field

@dataclass(frozen=True)
class ApiSettings:
    base_url: str
    api_key: str = field(repr=False)          # excluded from repr(), so it cannot leak into logs by accident

s = ApiSettings("https://api.example.com", "sk-super-secret")
print(s)
print("key length:", len(s.api_key))
```
`print(settings)` or `log.info("settings=%s", settings)` is a very common way to leak a secret. `field(repr=False)` (or pydantic's `SecretStr`) prevents it.

## example: Layered configuration with precedence
```python
DEFAULTS = {"batch_size": 10_000, "dry_run": False, "region": "eu-west-1"}
FILE_CFG = {"batch_size": 5_000, "region": "us-east-1"}
ENV = {"PIPE_BATCH_SIZE": "2000"}
CLI = {"dry_run": True, "batch_size": None}          # None means "flag not given"

def from_env(env, prefix="PIPE_"):
    out = {}
    for k, v in env.items():
        if k.startswith(prefix):
            out[k[len(prefix):].lower()] = v
    return out

merged = {**DEFAULTS}
for layer in (FILE_CFG, from_env(ENV), {k: v for k, v in CLI.items() if v is not None}):
    merged.update(layer)
merged["batch_size"] = int(merged["batch_size"])
print(merged)
```
Order of the layers is the precedence: defaults, then file, then environment, then command line. Environment values are text, so convert them to the right type once. Skipping `None` from argparse stops an unset flag from overwriting a real value.

## example: A command-line interface with subcommands
```python
import argparse
from datetime import date

def build_parser():
    p = argparse.ArgumentParser(prog="orders-pipeline", description="Load daily sales")
    sub = p.add_subparsers(dest="command", required=True)

    run = sub.add_parser("run", help="process one day")
    run.add_argument("--date", type=date.fromisoformat, required=True, help="partition date, YYYY-MM-DD")
    run.add_argument("--dry-run", action="store_true", help="do everything except write")

    bf = sub.add_parser("backfill", help="process a range of days")
    bf.add_argument("--start", type=date.fromisoformat, required=True)
    bf.add_argument("--end", type=date.fromisoformat, required=True)
    return p

p = build_parser()
print(p.parse_args(["run", "--date", "2024-06-01", "--dry-run"]))
print(p.parse_args(["backfill", "--start", "2024-01-01", "--end", "2024-01-31"]))
try:
    p.parse_args(["run", "--date", "June 1st"])
except SystemExit as e:
    print("bad date -> exit code", e.code)
```
`type=date.fromisoformat` validates and converts the argument in one step. `argparse` prints a usage error and exits with code 2 on bad input.

## example: main(argv) returns an exit code, so tests can call it
```python
import argparse

def main(argv=None):
    p = argparse.ArgumentParser(prog="pipe")
    p.add_argument("--rows", type=int, required=True)
    p.add_argument("--dry-run", action="store_true")
    args = p.parse_args(argv)
    if args.rows <= 0:
        print("error: --rows must be positive")
        return 1
    action = "would load" if args.dry_run else "loaded"
    print(f"{action} {args.rows} rows")
    return 0

print("exit:", main(["--rows", "250", "--dry-run"]))
print("exit:", main(["--rows", "0"]))
```
In the real module the last lines are `if __name__ == "__main__": raise SystemExit(main())`. A non-zero return becomes the process exit code that the scheduler sees.

## example: Audit requirements for unpinned dependencies
```python
import re

requirements = """
pandas==2.2.3
requests>=2.31
duckdb==1.1.3
pydantic
""".strip().splitlines()

for line in requirements:
    pinned = bool(re.search(r"==\d", line))
    print(("pinned  " if pinned else "LOOSE   "), line)
```
For an application's lock file you want every line pinned (and ideally hashed). Tools such as `uv lock` and `pip-compile` generate this for you; a quick check like this can run in CI.

## challenge: easy
Write `parse_pyproject(text)` using `tomllib` that returns a dict with `name`, `version`, `dependencies` (the **package names only**, without version specifiers, sorted alphabetically) and `scripts` (the sorted list of command names from `[project.scripts]`, empty if none).

### starter
```python
import re
import tomllib

def parse_pyproject(text):
    ...
```

### hint
`data = tomllib.loads(text)["project"]`. Strip a dependency to its name with `re.split(r"[<>=!~\[ ;]", dep, maxsplit=1)[0]`.

### solution
```python
import re
import tomllib

def parse_pyproject(text):
    proj = tomllib.loads(text)["project"]
    names = sorted(re.split(r"[<>=!~\[ ;]", dep, maxsplit=1)[0] for dep in proj.get("dependencies", []))
    return {
        "name": proj["name"],
        "version": proj["version"],
        "dependencies": names,
        "scripts": sorted(proj.get("scripts", {})),
    }
```

### check
```python
TEXT = """
[project]
name = "demo"
version = "1.2.0"
dependencies = ["requests>=2.31", "pandas==2.2.3", "pydantic[email]>=2", "duckdb"]

[project.scripts]
demo-run = "demo.cli:main"
demo-check = "demo.cli:check"
"""
print(parse_pyproject(TEXT))
print(parse_pyproject('[project]\nname = "x"\nversion = "0.1"\n'))
```

### explain
The same parsing logic is what packaging tools do before installing. Splitting at the first version-operator character leaves just the distribution name, even for extras such as `pydantic[email]`.

## challenge: medium
Write a frozen dataclass `Settings` and `load_settings(env)` for these variables: `DB_URL` (required), `API_KEY` (required, **must not appear in `repr`**), `BATCH_SIZE` (integer, default 10000, must be positive) and `DRY_RUN` (bool: `1`, `true`, `yes` in any case mean True; default False). If anything is wrong raise `ConfigError` whose message lists **all** problems, sorted alphabetically and joined by `"; "`.

### starter
```python
from dataclasses import dataclass, field

class ConfigError(Exception):
    pass

# @dataclass(frozen=True) class Settings: ...
# def load_settings(env): ...
```

### hint
Collect problem strings in a list, `sorted(problems)` at the end. Use `field(repr=False)` for `api_key`.

### solution
```python
from dataclasses import dataclass, field

class ConfigError(Exception):
    pass

@dataclass(frozen=True)
class Settings:
    db_url: str
    api_key: str = field(repr=False)
    batch_size: int = 10_000
    dry_run: bool = False

def load_settings(env):
    problems = []
    for name in ("DB_URL", "API_KEY"):
        if not env.get(name):
            problems.append(f"{name} is required")
    batch_size = 10_000
    raw = env.get("BATCH_SIZE")
    if raw is not None:
        try:
            batch_size = int(raw)
            if batch_size <= 0:
                problems.append("BATCH_SIZE must be positive")
        except ValueError:
            problems.append("BATCH_SIZE must be an integer")
    dry_run = env.get("DRY_RUN", "").strip().lower() in ("1", "true", "yes")
    if problems:
        raise ConfigError("; ".join(sorted(problems)))
    return Settings(env["DB_URL"], env["API_KEY"], batch_size, dry_run)
```

### check
```python
ok = load_settings({"DB_URL": "pg://x", "API_KEY": "sk-123", "BATCH_SIZE": "500", "DRY_RUN": "TRUE"})
print(ok.batch_size, ok.dry_run, "sk-123" in repr(ok))
print(load_settings({"DB_URL": "pg://x", "API_KEY": "k"}).batch_size)
for bad in [{}, {"DB_URL": "x", "API_KEY": "k", "BATCH_SIZE": "ten"}, {"DB_URL": "x", "API_KEY": "k", "BATCH_SIZE": "-5"}]:
    try:
        load_settings(bad)
    except ConfigError as e:
        print("ConfigError:", e)
```

### explain
Reporting every problem at once saves a fix-and-rerun cycle for the person deploying the job, and `repr=False` keeps the key out of any log line that prints the settings.

## challenge: hard
Write `resolve(defaults, file_cfg, env, cli, prefix="PIPE_")` that returns the final configuration dict with the precedence **cli > env > file > defaults**. Rules: environment variables count only if they start with `prefix` (the rest, lower-cased, is the key) and the key exists in `defaults`; their text values are converted to the **type of the default** (`int`, `bool` with `1/true/yes`, otherwise `str`); `cli` values of `None` are ignored; keys in `file_cfg` or `cli` that are not in `defaults` raise `KeyError`.

### starter
```python
def resolve(defaults, file_cfg, env, cli, prefix="PIPE_"):
    ...
```

### hint
Start from `dict(defaults)`. Write a small `convert(text, default)` helper that checks `isinstance(default, bool)` before `isinstance(default, int)` (a bool is also an int in Python!).

### solution
```python
def resolve(defaults, file_cfg, env, cli, prefix="PIPE_"):
    def convert(text, default):
        if isinstance(default, bool):
            return text.strip().lower() in ("1", "true", "yes")
        if isinstance(default, int):
            return int(text)
        return text

    result = dict(defaults)
    for layer_name, layer in (("file", file_cfg), ("cli", cli)):
        for key in layer:
            if key not in defaults:
                raise KeyError(f"unknown {layer_name} setting: {key}")
    result.update(file_cfg)
    for k, v in env.items():
        if k.startswith(prefix):
            key = k[len(prefix):].lower()
            if key in defaults:
                result[key] = convert(v, defaults[key])
    result.update({k: v for k, v in cli.items() if v is not None})
    return result
```

### check
```python
D = {"batch_size": 10000, "dry_run": False, "region": "eu-west-1"}
print(resolve(D, {}, {}, {}))
print(resolve(D, {"batch_size": 5000, "region": "us-east-1"}, {"PIPE_BATCH_SIZE": "2000", "OTHER": "x"}, {"dry_run": True, "batch_size": None}))
print(resolve(D, {}, {"PIPE_DRY_RUN": "Yes", "PIPE_UNKNOWN": "1"}, {"region": "ap-south-1"}))
try:
    resolve(D, {"bogus": 1}, {}, {})
except KeyError as e:
    print("KeyError:", e)
```

### explain
Checking `bool` before `int` matters because `isinstance(False, int)` is `True`. Rejecting unknown keys catches typos in a config file immediately instead of silently ignoring them.

## quiz
### Why use a `src/` layout?
- [ ] It is required by Python
- [x] Tests then import the installed package, which reveals packaging mistakes early
- [ ] It makes code faster
- [ ] It hides the code
> Without it, tests can pass only because they import the working directory.

### Which precedence is the usual convention for layered configuration?
- [ ] environment < file < defaults < command line
- [x] defaults < config file < environment variables < command-line flags
- [ ] command line < environment < file
- [ ] file < defaults < environment
> The most specific and most recent source wins, so a flag for one run overrides everything else.

### Why should `main` accept `argv` and return an int?
- [ ] It is a Python rule
- [x] Tests can call it with a list and check the exit code, and the scheduler sees a non-zero code on failure
- [ ] It makes argparse faster
- [ ] To avoid logging
> `raise SystemExit(main())` converts the return value into the process exit status.

### Why pass the date as an argument instead of using today's date inside the pipeline?
- [ ] It saves memory
- [x] Re-runs and backfills for any past day become possible, and results are reproducible
- [ ] Python cannot read the clock
- [ ] argparse requires it
> A job that uses "now" internally cannot reproduce yesterday's result.

## mistake: Reading os.environ all over the code
Hidden dependencies on environment variables make functions hard to test and failures hard to trace. Read once into Settings and pass it down.

## mistake: Committing .env files or config with secrets
Once a secret is in Git history it must be considered leaked. Keep `.env` in `.gitignore`, commit a `.env.example` with dummy values, and use a secrets manager in production.

## mistake: Unpinned dependencies in production images
`pip install pandas` today and next month can produce different behaviour in the same pipeline. Install from a lock file and upgrade on purpose.

## study
- Turn one of your scripts into a package with `src/` layout, a `pyproject.toml` and a console script; install it with `pip install -e .` in a fresh virtual environment.
- Write `config.py` with a `Settings` class (or pydantic-settings) and a test for each failure message.
- Add `run` and `backfill` subcommands and call `main([...])` in tests.
- Build a Docker image that installs the package and runs it with `ENTRYPOINT`.
- Do the Practice tasks.

## resources
- [Python Packaging User Guide: pyproject.toml](https://packaging.python.org/en/latest/guides/writing-pyproject-toml/) — official
- [uv documentation](https://docs.astral.sh/uv/) — fast project, environment and lock-file manager
- [pydantic-settings](https://docs.pydantic.dev/latest/concepts/pydantic_settings/) — typed settings from the environment
- [argparse tutorial](https://docs.python.org/3/howto/argparse.html) — official
- [The Twelve-Factor App: Config](https://12factor.net/config) — why configuration lives in the environment
