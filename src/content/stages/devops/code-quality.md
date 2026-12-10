id: code-quality
title: Testing & code quality
level: intermediate
summary: Write unit tests for pipeline logic, use fixtures and parametrisation, and build a small static linter with ast.
keywords: pytest unit test fixture parametrise mock lint ruff black mypy type hints ast coverage

## explain
Pipeline code deserves the same discipline as application code, because wrong numbers are quiet bugs.

- **Unit tests** check small pure functions (cleaning, parsing, business rules). Keep I/O at the edges so the core logic is pure and testable.
- **pytest**: plain `assert`, **fixtures** for reusable setup, **parametrise** for many input/output cases, `tmp_path` for temporary files, `monkeypatch`/mocks to replace external services.
- **Test data**: tiny, hand-written DataFrames or rows covering edge cases (nulls, duplicates, empty input, bad types, timezone boundaries).
- **Static checks**: a formatter (Black/Ruff format), a linter (Ruff), type hints with mypy/pyright. CI runs them on every pull request.
- **Coverage** is a hint, not a goal: test behaviour that matters.

Here the Lab has `pytest` available; you will also use `ast` to see how linters work.

## analogy
Tests are the safety net under a trapeze: you try bold changes because falling is cheap.

## realWorld
A bug that turned empty strings into NULLs silently dropped customers from a report; a three-line parametrised test would have caught it.

## takeaways
- Isolate pure logic from I/O so it can be tested.
- Parametrise edge cases: nulls, empties, duplicates.
- Automate lint, format and type checks in CI.
- Test behaviour, not implementation details.

## example: Testing pure logic
```python
def clean_phone(s):
    digits = "".join(ch for ch in (s or "") if ch.isdigit())
    return digits[-10:] if len(digits) >= 10 else None

cases = [("(415) 555-0100", "4155550100"), ("+1 415 555 0100", "4155550100"), ("555-01", None), (None, None)]
for given, expected in cases:
    assert clean_phone(given) == expected, (given, clean_phone(given))
print("all", len(cases), "cases pass")
```
This is what `@pytest.mark.parametrize` does for you, with a report per case.

## example: Running pytest in the Lab
```python
import pytest, sys, tempfile, os
d = tempfile.mkdtemp()
open(os.path.join(d, "test_demo.py"), "w").write('''
import pytest
def add(a, b): return a + b
@pytest.mark.parametrize("a,b,total", [(1, 2, 3), (0, 0, 0), (-1, 1, 0)])
def test_add(a, b, total):
    assert add(a, b) == total
''')
code = pytest.main(["-q", "-p", "no:cacheprovider", d])
print("exit code", int(code))
```
Exit code 0 means all tests passed; CI uses this value to pass or fail the build.

## example: A tiny linter with ast
```python
import ast
source = """
def load(path, rows=[]):
    try:
        return open(path).read()
    except:
        pass
"""
tree = ast.parse(source)
for node in ast.walk(tree):
    if isinstance(node, ast.FunctionDef):
        for d in node.args.defaults:
            if isinstance(d, (ast.List, ast.Dict, ast.Set)):
                print(f"line {d.lineno}: mutable default argument")
    if isinstance(node, ast.ExceptHandler) and node.type is None:
        print(f"line {node.lineno}: bare except")
```
Real linters like Ruff walk the syntax tree the same way, with hundreds of rules.

## challenge: easy
Write `normalize_email(s)` returning the stripped lowercase email, or `None` for empty/None input. Set `results` to a list of results for `["  A@X.com ", "", None, "b@y.org"]`.

### hint
`s.strip().lower() or None` when `s` is truthy.

### solution
```python
def normalize_email(s):
    if not s:
        return None
    s = s.strip().lower()
    return s or None
results = [normalize_email(x) for x in ["  A@X.com ", "", None, "b@y.org"]]
```

### check
```python
print(results)
```

### explain
Edge cases (empty and None) are exactly what tests should cover.

## challenge: medium
Write a mini test runner: given `tests` (list of `(name, fn)`), run each and set `report` to a dict name to `"pass"` or `"fail"` (an `AssertionError` means fail).

### starter
```python
def t_ok(): assert 1 + 1 == 2
def t_bad(): assert 1 + 1 == 3
tests = [("ok", t_ok), ("bad", t_bad)]
```

### hint
Wrap each call in `try/except AssertionError`.

### solution
```python
def t_ok(): assert 1 + 1 == 2
def t_bad(): assert 1 + 1 == 3
tests = [("ok", t_ok), ("bad", t_bad)]
report = {}
for name, fn in tests:
    try:
        fn()
        report[name] = "pass"
    except AssertionError:
        report[name] = "fail"
```

### check
```python
print(report)
```

### explain
This is the heart of every test framework: run, catch assertion failures, report.

## quiz
### What is parametrisation for?
- [ ] Speeding up tests
- [x] Running the same test logic over many input/expected pairs
- [ ] Mocking
- [ ] Coverage
> One test function, many cases, one failure per bad case.

### Why separate I/O from logic?
- [ ] It is shorter
- [x] Pure functions are easy to test without databases or files
- [ ] It is required by pytest
- [ ] It speeds up SQL
> Test the logic directly; test I/O at the edges.

## mistake: Testing only the happy path
Pipelines fail on nulls, duplicates and odd formats. Add those cases.

## mistake: Chasing 100% coverage
Coverage can pass with no assertions. Review what the tests actually prove.

## study
- Add pytest tests for three functions in one of your projects and run them in CI.
- Install Ruff and fix everything it reports on a small project.

## resources
- [pytest documentation](https://docs.pytest.org/en/stable/) — official
- [Ruff documentation](https://docs.astral.sh/ruff/) — linter and formatter
