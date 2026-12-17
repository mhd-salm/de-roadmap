id: py-pytest-data
order: 25
title: pytest for Data Code: Fixtures, Parametrize & Testing Transforms
level: expert
icon: 🧫
prereqs: py-typed-models
keywords: pytest fixture conftest parametrize tmp_path monkeypatch caplog raises approx assert_frame_equal testing transforms pandas idempotency invariants mutation test data builder mock coverage ci
summary: Test data pipelines the way professionals do: small fixtures, parametrized edge cases, DataFrame comparisons, idempotency and no-mutation checks, and tests that really catch bugs.

## explain
The earlier testing lesson showed the first pytest functions. This lesson is about **what to test in data code and how to keep tests small, fast and trustworthy**.

> The Python Lab here has no pytest installed, so the runnable examples use plain Python that mimics what pytest does, and the explanations show real pytest syntax. On your own machine run `pip install pytest` and put the same functions in `tests/test_*.py`.

### What to test in a pipeline
Do not test pandas or SQL themselves. Test **your logic**:
1. **Pure transforms** (a function that takes rows or a DataFrame and returns a new one): the bulk of your tests.
2. **Edge cases that have bitten you**: empty input, one row, all nulls, duplicates, timezones, a leap day, a negative amount, unicode.
3. **Invariants**: row counts (no rows silently lost), unique keys, totals that must reconcile, **idempotency** (`f(f(x)) == f(x)`).
4. **Contracts at the edges**: the output has exactly these columns and types.
5. **A few integration tests**: the whole job against a tiny input file or an in-memory database (DuckDB or SQLite), not production.

### Structure: arrange, act, assert
```python
def test_dedupe_keeps_latest_row():
    rows = [{"id": 1, "v": "old", "ts": 1}, {"id": 1, "v": "new", "ts": 2}]   # arrange
    result = dedupe_latest(rows)                                              # act
    assert result == [{"id": 1, "v": "new", "ts": 2}]                         # assert
```
One behaviour per test, with a name that says what should happen.

### Fixtures: reusable set-up
```python
import pytest

@pytest.fixture
def orders():
    return [{"order_id": 1, "qty": 2, "price": 10.0}, {"order_id": 2, "qty": 1, "price": 5.0}]

@pytest.fixture
def db():
    conn = duckdb.connect(":memory:")
    conn.execute("CREATE TABLE t (id INT)")
    yield conn            # everything after yield is the tear-down
    conn.close()

def test_total(orders):   # pytest passes the fixture by name
    assert sum(o["qty"] * o["price"] for o in orders) == 25.0
```
- Fixtures live in the test file or in a shared **`conftest.py`**.
- Built-ins: **`tmp_path`** (a fresh temporary folder per test), **`monkeypatch`** (temporarily change env vars, attributes or functions), **`capsys`/`caplog`** (capture printed text and log records).
- `scope="session"` creates an expensive fixture (like a Docker database) once per run.

### Parametrize: many cases, one test
```python
@pytest.mark.parametrize("raw, expected", [
    ("$1,234.50", 1234.5),
    ("  12 ", 12.0),
    ("", None),
    (None, None),
])
def test_clean_amount(raw, expected):
    assert clean_amount(raw) == expected
```
Each case is reported separately, so you see exactly which input broke. Add a case whenever a production bug is found (a **regression test**).

### Asserting on data
- Floats: `assert result == pytest.approx(0.3)`.
- Exceptions: `with pytest.raises(ValueError, match="quantity"): ...`.
- DataFrames: `pandas.testing.assert_frame_equal(actual, expected)` gives a precise difference; pass `check_like=True` to ignore row/column order, or sort first.
- Logs: `assert "rejected 2 rows" in caplog.text`.

### Test the contract, not the implementation
Assert on **outputs** (and documented side effects), not on how many times a helper was called. Mock only the **edges** (HTTP, cloud SDKs, the clock), and replace them with small fakes you control. Inject dependencies (a `client` or `now` argument) so you can pass a fake.

### Two habits that catch real bugs
- **No mutation**: a transform must not change its input. Copy before modifying (`df.copy()`), and assert that the input is unchanged after the call.
- **Idempotency**: running the transform twice gives the same result as running it once. This is what makes retries and backfills safe.

### Does the test actually test anything?
A test that passes for broken code is worthless. Check yours by **breaking the code on purpose** (swap `max` for `min`, drop a filter): at least one test must fail. Tools like `mutmut` automate this "mutation testing". Coverage (`pytest --cov`) tells you which lines ran, not whether they were checked, so use it to find untested code, not as a goal.

### Running tests
`pytest -x -q` (stop at first failure, quiet), `pytest tests/test_clean.py::test_clean_amount`, `pytest -k dedupe`. Run them in CI on every pull request and keep the suite under a minute.

## analogy
Tests are the **quality-control station on a production line**. You do not inspect the steel mill (the libraries); you place a gauge exactly where your own machine shapes the part, run the known tricky parts through (edge cases), and keep a reference part that must always come out identical (regression and idempotency).

## realWorld
A pipeline once silently dropped all rows with a null `customer_id` after a "harmless" refactor. A one-line invariant test (`len(output) == len(input) - len(rejected)`) would have caught it. Teams that keep a table of real bad inputs as parametrized cases accumulate a safety net: every outage adds a row to the table, and it can never recur unnoticed.

## takeaways
- Test your transforms and invariants, not the libraries. Keep them pure so tests are tiny.
- Use fixtures for set-up, `tmp_path` for files, `monkeypatch` for environment, `parametrize` for edge cases.
- Compare DataFrames with `assert_frame_equal`; compare floats with `approx`.
- Assert no input mutation and idempotency; they prevent the nastiest pipeline bugs.
- A test is only valuable if it fails when the code is wrong: try breaking the code.

## example: Arrange, act, assert on a pure transform
```python
def clean_amount(raw):
    if raw is None:
        return None
    text = str(raw).strip().replace("$", "").replace(",", "")
    if text in ("", "n/a", "N/A"):
        return None
    return float(text)

def test_currency_symbols_and_commas():
    assert clean_amount("$1,234.50") == 1234.5

def test_blank_and_na_become_none():
    assert clean_amount("   ") is None
    assert clean_amount("N/A") is None

def test_none_stays_none():
    assert clean_amount(None) is None

def test_numbers_pass_through():
    assert clean_amount(12) == 12.0

for name, fn in list(globals().items()):
    if name.startswith("test_"):
        fn()
        print("PASSED", name)
```
Each test checks one behaviour and its name states the expectation. In pytest you would not need the final loop.

## example: Parametrized cases, reported one by one
```python
def clean_amount(raw):
    if raw is None:
        return None
    text = str(raw).strip().replace("$", "").replace(",", "")
    return None if text.lower() in ("", "n/a") else float(text)

CASES = [
    ("$1,234.50", 1234.5),
    ("  12 ", 12.0),
    ("", None),
    (None, None),
    ("-5", -5.0),
    ("1e3", 1000.0),
]

failures = []
for raw, expected in CASES:
    got = clean_amount(raw)
    status = "ok " if got == expected else "FAIL"
    print(status, repr(raw), "->", repr(got))
    if got != expected:
        failures.append(raw)
print("failures:", failures)
```
With `@pytest.mark.parametrize` you get the same table but each row is its own test with its own pass or fail status, and you can add a case when production surprises you.

## example: Files with tmp_path-style isolation
```python
import csv, tempfile, pathlib

def count_valid_rows(path):
    with open(path, newline="") as f:
        return sum(1 for r in csv.DictReader(f) if r["amount"].strip())

with tempfile.TemporaryDirectory() as folder:       # pytest gives you this as the tmp_path fixture
    path = pathlib.Path(folder) / "orders.csv"
    path.write_text("order_id,amount\n1,10\n2,\n3,7\n")
    print(count_valid_rows(path))
print("folder removed:", not pathlib.Path(folder).exists())
```
Tests must never write into your project or a shared location. A temporary folder per test keeps them independent and repeatable.

## example: Testing a pandas transform
```python
import pandas as pd

def daily_revenue(df):
    out = df.assign(revenue=df["qty"] * df["price"])
    return (out.groupby("day", as_index=False)["revenue"].sum()
               .sort_values("day").reset_index(drop=True))

raw = pd.DataFrame({"day": ["2024-01-02", "2024-01-01", "2024-01-02"],
                    "qty": [2, 1, 3], "price": [10.0, 5.0, 2.0]})
snapshot = raw.copy()

actual = daily_revenue(raw)
expected = pd.DataFrame({"day": ["2024-01-01", "2024-01-02"], "revenue": [5.0, 26.0]})

pd.testing.assert_frame_equal(actual, expected)
print("output matches expected")
pd.testing.assert_frame_equal(raw, snapshot)
print("input not mutated")
print(actual.to_dict("records"))
```
`assert_frame_equal` raises an `AssertionError` that describes the first difference (values, dtypes, index), which is far more useful than `assert a == b`.

## example: Invariants and idempotency
```python
def dedupe_latest(rows):
    best = {}
    for r in rows:
        if r["id"] not in best or r["ts"] > best[r["id"]]["ts"]:
            best[r["id"]] = r
    return sorted(best.values(), key=lambda r: r["id"])

rows = [{"id": 2, "ts": 1}, {"id": 1, "ts": 5}, {"id": 1, "ts": 9}, {"id": 2, "ts": 1}]
once = dedupe_latest(rows)

assert len({r["id"] for r in once}) == len(once), "keys must be unique"
assert dedupe_latest(once) == once, "must be idempotent"
assert {r["id"] for r in once} <= {r["id"] for r in rows}, "no invented keys"
assert [r["ts"] for r in once if r["id"] == 1] == [9], "latest wins"
print("all invariants hold:", once)
```
These properties hold for any valid input, so they also work as checks you run on **real data** after every load.

## example: Would the test catch a bug? (mutation check)
```python
def test_dedupe(fn):
    rows = [{"id": 1, "ts": 1, "v": "old"}, {"id": 1, "ts": 2, "v": "new"}, {"id": 2, "ts": 1, "v": "x"}]
    assert fn(rows) == [{"id": 1, "ts": 2, "v": "new"}, {"id": 2, "ts": 1, "v": "x"}]

def good(rows):
    best = {}
    for r in rows:
        if r["id"] not in best or r["ts"] > best[r["id"]]["ts"]:
            best[r["id"]] = r
    return sorted(best.values(), key=lambda r: r["id"])

def buggy_keeps_first(rows):
    best = {}
    for r in rows:
        best.setdefault(r["id"], r)
    return sorted(best.values(), key=lambda r: r["id"])

for name, fn in [("good", good), ("buggy_keeps_first", buggy_keeps_first)]:
    try:
        test_dedupe(fn)
        print(name, "-> test passed")
    except AssertionError:
        print(name, "-> test FAILED (bug detected)")
```
The good implementation passes and the buggy one is caught, so the test is meaningful. A test suite that passes for both would give false confidence.

## example: A tiny fixture and parametrize runner (how pytest works)
```python
import inspect

FIXTURES = {}
def fixture(fn):
    FIXTURES[fn.__name__] = fn
    return fn

def parametrize(names, cases):
    def deco(fn):
        fn.cases = (names.split(","), cases)
        return fn
    return deco

def run(tests):
    for t in tests:
        arg_names = list(inspect.signature(t).parameters)
        fixed = {n: FIXTURES[n]() for n in arg_names if n in FIXTURES}
        cases = [dict(zip(*[t.cases[0], c])) for c in t.cases[1]] if hasattr(t, "cases") else [{}]
        for case in cases:
            try:
                t(**fixed, **case)
                print("PASS", t.__name__, case or "")
            except AssertionError as e:
                print("FAIL", t.__name__, case, e)

@fixture
def orders():
    return [{"qty": 2, "price": 10.0}, {"qty": 1, "price": 5.0}]

def test_total(orders):
    assert sum(o["qty"] * o["price"] for o in orders) == 25.0

@parametrize("raw,expected", [("1", 1), ("2", 2), ("x", 99)])
def test_int(raw, expected):
    value = int(raw) if raw.isdigit() else None
    assert value == expected, f"{raw!r} parsed as {value!r}"

run([test_total, test_int])
```
Real pytest does the same: it inspects each test function's parameter names, builds the matching fixtures, and calls the test once per parametrized case. The failing case (`"x"`) is reported on its own.

## challenge: easy
Write `clean_amount(raw)`: return `None` for `None`, blank strings and the text `"n/a"` (any case); otherwise strip spaces, remove `$` and `,` and return a `float`. So `"$1,234.50"` gives `1234.5` and `"  7 "` gives `7.0`; numbers pass through as floats.

### starter
```python
def clean_amount(raw):
    ...
```

### hint
Convert to `str`, `.strip()`, `.replace("$", "").replace(",", "")`, return `None` if the result is empty or lower-cases to `"n/a"`, else `float(text)`.

### solution
```python
def clean_amount(raw):
    if raw is None:
        return None
    text = str(raw).strip().replace("$", "").replace(",", "")
    if text == "" or text.lower() == "n/a":
        return None
    return float(text)
```

### check
```python
cases = [("$1,234.50", 1234.5), ("  7 ", 7.0), ("", None), ("   ", None), (None, None), ("N/A", None), ("n/a", None), (12, 12.0), ("-5", -5.0), ("$0", 0.0)]
for raw, expected in cases:
    print(repr(raw), clean_amount(raw) == expected)
```

### explain
Every case in the table is an edge you would turn into a parametrized test. Converting with `str()` first lets integers and floats pass through unchanged.

## challenge: medium
Below is a correct `dedupe_latest(rows)` (keeps, for each `id`, the row with the highest `ts`, sorted by `id`). Write a test function `test_dedupe(fn)` that takes an implementation `fn`, **passes for the correct one and fails (raises `AssertionError`) for implementations that keep the first row or the last row seen instead of the latest `ts`**.

### starter
```python
def dedupe_latest(rows):
    best = {}
    for r in rows:
        if r["id"] not in best or r["ts"] > best[r["id"]]["ts"]:
            best[r["id"]] = r
    return sorted(best.values(), key=lambda r: r["id"])

def test_dedupe(fn):
    ...
```

### hint
Use rows where the latest `ts` is neither the first nor the last row for its id, e.g. ts 5, then 9, then 2. Then assert the result keeps the ts 9 row.

### solution
```python
def dedupe_latest(rows):
    best = {}
    for r in rows:
        if r["id"] not in best or r["ts"] > best[r["id"]]["ts"]:
            best[r["id"]] = r
    return sorted(best.values(), key=lambda r: r["id"])

def test_dedupe(fn):
    rows = [
        {"id": 1, "ts": 5, "v": "a"},
        {"id": 1, "ts": 9, "v": "latest"},
        {"id": 1, "ts": 2, "v": "c"},
        {"id": 2, "ts": 1, "v": "only"},
    ]
    assert fn(rows) == [{"id": 1, "ts": 9, "v": "latest"}, {"id": 2, "ts": 1, "v": "only"}]
```

### check
```python
def keeps_first(rows):
    seen = {}
    for r in rows:
        seen.setdefault(r["id"], r)
    return sorted(seen.values(), key=lambda r: r["id"])

def keeps_last(rows):
    seen = {}
    for r in rows:
        seen[r["id"]] = r
    return sorted(seen.values(), key=lambda r: r["id"])

def outcome(fn):
    try:
        test_dedupe(fn)
        return "passes"
    except AssertionError:
        return "fails"

print("correct:", outcome(dedupe_latest))
print("keeps first:", outcome(keeps_first))
print("keeps last:", outcome(keeps_last))
```

### explain
If the maximum `ts` row were first or last in the input, one of the buggy versions would accidentally pass. Choosing data where the answer is in the **middle** is how you make a test discriminate between correct and wrong code.

## challenge: hard
Write `daily_revenue(df)` for a DataFrame with columns `day`, `qty`, `price`: return a **new** DataFrame with columns `day` and `revenue` (sum of `qty * price` per day), sorted by `day`, with a clean `0..n-1` index. It must **not modify** the input DataFrame (no added columns).

### starter
```python
import pandas as pd

def daily_revenue(df):
    ...
```

### hint
Use `df.assign(revenue=df["qty"] * df["price"])` (returns a copy), then `groupby("day", as_index=False)["revenue"].sum()`, `sort_values("day")` and `reset_index(drop=True)`.

### solution
```python
import pandas as pd

def daily_revenue(df):
    with_rev = df.assign(revenue=df["qty"] * df["price"])
    return (with_rev.groupby("day", as_index=False)["revenue"].sum()
                    .sort_values("day").reset_index(drop=True))
```

### check
```python
raw = pd.DataFrame({"day": ["2024-01-02", "2024-01-01", "2024-01-02", "2024-01-03"],
                    "qty": [2, 1, 3, 4], "price": [10.0, 5.0, 2.0, 0.5]})
before = raw.copy()
out = daily_revenue(raw)
print(out.to_dict("records"))
print(list(out.columns), list(out.index))
print("input unchanged:", raw.equals(before), list(raw.columns))
print("output columns:", list(daily_revenue(raw).columns) == ["day", "revenue"])
```

### explain
`assign` builds a new frame, so the caller's DataFrame is never touched. Mutating inputs is a classic pipeline bug: a second call, or another consumer of the same object, sees a modified frame.

## quiz
### What is the main purpose of a pytest fixture?
- [ ] To speed up pandas
- [x] To provide reusable set-up (and tear-down) data or resources that tests receive by parameter name
- [ ] To skip failing tests
- [ ] To generate documentation
> Fixtures keep tests short and independent; `yield` fixtures can clean up afterwards.

### Why use `parametrize` for edge cases?
- [ ] It makes the code faster
- [x] Each input is reported as its own test, and adding a regression case is one line
- [ ] It replaces assertions
- [ ] It is required by pandas
> You can see exactly which input broke.

### Which two properties catch many pipeline bugs?
- [ ] Speed and memory
- [x] No mutation of the input, and idempotency (running twice equals running once)
- [ ] Short names and comments
- [ ] Line count and coverage
> They make retries, replays and shared inputs safe.

### A test passes for both a correct and a buggy implementation. What does that tell you?
- [ ] The code is correct
- [x] The test is not discriminating, so it needs data where the bug changes the result
- [ ] pytest is broken
- [ ] Coverage is 100%
> Break the code on purpose to verify that a test can fail.

## mistake: Testing the library
`assert pd.concat([a, b]).shape == (4, 2)` mostly tests pandas. Test your own business rule: what should happen to rows with null keys, duplicates or unexpected values.

## mistake: Tests that depend on the real world
Tests that call a live API, read `today()` or use the production database are slow and flaky. Inject the client and the clock and pass fakes; use tiny local fixtures.

## mistake: One giant test
A 60-line test that checks everything tells you only that something broke. Keep each test to one behaviour, with a clear name.

## study
- Install pytest locally. Move the runnable examples into `tests/test_*.py`, run `pytest -q`, then break the code on purpose to see failures.
- Add a `conftest.py` with a `sample_orders` fixture used by three tests.
- Take a real bug you remember, write the test that would have caught it, and add it as a parametrized case.
- Do the Practice tasks.

## resources
- [pytest: Get started](https://docs.pytest.org/en/stable/getting-started.html) — official
- [pytest: Fixtures](https://docs.pytest.org/en/stable/how-to/fixtures.html) and [Parametrize](https://docs.pytest.org/en/stable/how-to/parametrize.html) — official
- [pandas.testing.assert_frame_equal](https://pandas.pydata.org/docs/reference/api/pandas.testing.assert_frame_equal.html) — official
- [Hypothesis](https://hypothesis.readthedocs.io/) — property-based testing for generated inputs
