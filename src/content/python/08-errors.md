id: py-errors
order: 8
title: Errors & Exceptions
level: beginner
icon: 🚧
prereqs: py-comprehensions
keywords: exception try except else finally raise traceback ValueError KeyError TypeError custom exception retry error handling
summary: Read tracebacks, catch the errors you expect, raise clear errors yourself, and keep bad rows from crashing a pipeline.

## explain
When something goes wrong, Python **raises an exception**. If nothing catches it, the program stops and prints a **traceback**.

### Reading a traceback
Read it **from the bottom up**: the last line is the exception type and message (`KeyError: 'email'`); the lines above show where it happened, with the most recent call last.

### Common exceptions
| Exception | Typical cause |
|---|---|
| `ValueError` | Right type, bad value: `int("abc")` |
| `TypeError` | Wrong type: `"a" + 1` |
| `KeyError` | Missing dict key |
| `IndexError` | List index out of range |
| `AttributeError` | Object has no such attribute/method (often `None.something`) |
| `ZeroDivisionError` | Division by zero |
| `FileNotFoundError` | Wrong path |
| `NameError` | Variable not defined (often a typo) |

### try / except / else / finally
```python
try:
    qty = int(raw)                 # code that might fail
except ValueError:
    qty = 0                        # runs only if that error happened
else:
    print("parsed fine")           # runs only if NO error happened
finally:
    print("always runs")           # cleanup: close files, release locks
```
- Catch **specific** exceptions. A bare `except:` or `except Exception:` also hides bugs you did not expect, such as typos. (A bare `except:` even swallows `KeyboardInterrupt`, so you cannot stop the program with Ctrl+C.)
- `except (ValueError, TypeError) as e:` catches several types and gives you the error object.
- Keep the `try` block small, around just the line that can fail.

### Raising exceptions
```python
if quantity < 0:
    raise ValueError(f"quantity must be >= 0, got {quantity}")
```
Fail **loudly and early** with a clear message rather than letting bad data flow downstream. To re-raise after logging, use a bare `raise` inside `except`. To wrap an error with more context, use `raise NewError("...") from e`.

### Custom exceptions
```python
class DataQualityError(Exception):
    """Raised when a batch fails validation."""
```
Custom types let callers catch exactly your errors.

### EAFP vs LBYL
Python style often prefers "Easier to Ask Forgiveness than Permission" (try it, catch the error) over "Look Before You Leap" (check first). Both are fine; use whichever is clearer.

## analogy
Exceptions are fire alarms. `try/except` is a sprinkler system for a specific room: it handles the fire you expected there. A bare `except:` is disconnecting every alarm in the building.

## realWorld
Production pipelines must decide, for every kind of failure, whether to **retry** (network timeout), **skip and record** (one bad row out of a million), or **fail the whole run** (schema changed, source missing). A common pattern sends bad rows to a "dead letter" / quarantine table with the error message, so the rest of the batch still loads.

## takeaways
- Read tracebacks bottom-up: the last line is the actual error.
- Catch specific exceptions, around the smallest possible block.
- `else` runs on success, `finally` always runs.
- Raise clear errors early when data is invalid.
- In pipelines, decide per error type: retry, quarantine the row, or fail the run.

## example: Catching a specific error
```python
raw_values = ["3", "abc", "10", "", "7.5"]
for raw in raw_values:
    try:
        qty = int(raw)
    except ValueError as e:
        print(f"bad value {raw!r}: {e}")
    else:
        print("ok", qty)
```
`{raw!r}` shows the value with quotes, so empty strings are visible. Note that `int("7.5")` is also a `ValueError`.

## example: finally always runs
```python
def divide(a, b):
    try:
        return a / b
    except ZeroDivisionError:
        return None
    finally:
        print(f"divide({a}, {b}) finished")

print(divide(10, 4))
print(divide(1, 0))
```
The `finally` block runs even when the function returns from inside `try` or `except`.

## example: Raising your own errors
```python
def apply_discount(price, pct):
    if not 0 <= pct <= 1:
        raise ValueError(f"pct must be between 0 and 1, got {pct}")
    return round(price * (1 - pct), 2)

print(apply_discount(100, 0.15))
try:
    apply_discount(100, 15)
except ValueError as e:
    print("caught:", e)
```
A clear message says exactly what was wrong and what value caused it, which saves time when debugging a failed run.

## example: Quarantining bad rows
```python
rows = [
    {"order_id": 1, "qty": "2", "price": "24.99"},
    {"order_id": 2, "qty": "x", "price": "89.50"},
    {"order_id": 3, "qty": "1"},
    {"order_id": 4, "qty": "3", "price": "12.50"},
]
good, bad = [], []
for row in rows:
    try:
        total = int(row["qty"]) * float(row["price"])
        good.append({"order_id": row["order_id"], "total": round(total, 2)})
    except (ValueError, KeyError) as e:
        bad.append({"order_id": row["order_id"], "error": f"{type(e).__name__}: {e}"})
print(good)
print(bad)
```
Row 2 has a bad quantity (`ValueError`) and row 3 has no price (`KeyError`). They go to `bad` with the reason; the good rows still load.

## example: Custom exceptions and chaining
```python
class DataQualityError(Exception):
    pass

def check_batch(rows, max_bad_ratio=0.1):
    bad = sum(1 for r in rows if r is None)
    if bad / len(rows) > max_bad_ratio:
        raise DataQualityError(f"{bad} of {len(rows)} rows are bad")
    return True

try:
    check_batch([1, None, 3, None, 5])
except DataQualityError as e:
    print(type(e).__name__, "-", e)

try:
    try:
        {}["missing"]
    except KeyError as e:
        raise DataQualityError("config is incomplete") from e
except DataQualityError as e:
    print(e, "| caused by:", repr(e.__cause__))
```
`raise … from e` keeps the original error attached as `__cause__`, so the full story appears in the traceback.

## example: Simple retries
```python
attempts = {"n": 0}

def flaky_fetch():
    attempts["n"] += 1
    if attempts["n"] < 3:
        raise ConnectionError("temporary network problem")
    return ["row1", "row2"]

for attempt in range(1, 6):
    try:
        data = flaky_fetch()
        print(f"succeeded on attempt {attempt}: {data}")
        break
    except ConnectionError as e:
        print(f"attempt {attempt} failed: {e}")
else:
    raise RuntimeError("gave up after 5 attempts")
```
Real code waits between attempts, usually longer each time ("exponential backoff", e.g. 1s, 2s, 4s). Libraries like `tenacity` implement this for you.

## challenge: easy
Write `safe_int(value, default=0)` that returns `int(value)`, or `default` when the conversion raises `ValueError` or `TypeError`.

### starter
```python
def safe_int(value, default=0):
    ...
```

### hint
Wrap `return int(value)` in `try`, and `except (ValueError, TypeError): return default`.

### solution
```python
def safe_int(value, default=0):
    try:
        return int(value)
    except (ValueError, TypeError):
        return default
```

### check
```python
print(safe_int("42"), safe_int("abc"), safe_int(None), safe_int("", default=-1), safe_int(7.9))
```

### explain
`int(None)` raises `TypeError`, not `ValueError`, so both are needed. `int(7.9)` truncates to 7.

## challenge: medium
Write `parse_price(text)` that strips spaces and a leading `"$"` and returns a float. If the result is negative, `raise ValueError("negative price")`. Invalid text should raise the normal `ValueError` from `float()` (do not catch it).

### starter
```python
def parse_price(text):
    ...
```

### hint
`value = float(text.strip().lstrip("$"))`, then check `if value < 0: raise ValueError("negative price")`.

### solution
```python
def parse_price(text):
    value = float(text.strip().lstrip("$"))
    if value < 0:
        raise ValueError("negative price")
    return value
```

### check
```python
print(parse_price(" $24.99 "), parse_price("8"))
for bad in ["-5", "abc"]:
    try:
        parse_price(bad)
    except ValueError as e:
        print("ValueError:", "negative" in str(e))
```

### explain
The checker accepts any message for `"abc"` (from `float()`), but expects your own message for negative prices.

## challenge: hard
Split `records` into `loaded` (a list of `(id, amount)` tuples with amount as float) and `errors` (a list of the `id`s whose `amount` is missing or not a number). Each record is a dict; use `try/except` with `KeyError` and `ValueError`.

### starter
```python
records = [{"id": 1, "amount": "10.5"}, {"id": 2}, {"id": 3, "amount": "n/a"}, {"id": 4, "amount": "7"}]
loaded = []
errors = []
```

### hint
Inside the loop: `try: loaded.append((r["id"], float(r["amount"])))` `except (KeyError, ValueError): errors.append(r["id"])`.

### solution
```python
records = [{"id": 1, "amount": "10.5"}, {"id": 2}, {"id": 3, "amount": "n/a"}, {"id": 4, "amount": "7"}]
loaded = []
errors = []
for r in records:
    try:
        loaded.append((r["id"], float(r["amount"])))
    except (KeyError, ValueError):
        errors.append(r["id"])
```

### check
```python
print(loaded)
print(errors)
```

### explain
This is the quarantine pattern: every record ends up in exactly one of the two lists.

## quiz
### Where do you look first in a traceback?
- [ ] The first line
- [x] The last line
- [ ] The middle
- [ ] The file name
> The last line has the exception type and message; the lines above show how you got there.

### When does an `else` block after `try/except` run?
- [ ] Always
- [x] Only when no exception was raised in `try`
- [ ] Only when an exception was raised
- [ ] Only if there is a `finally`
> `else` is for code that should run only on success.

### Why avoid a bare `except:`?
- [ ] It is slower
- [x] It hides every error, including bugs and Ctrl+C
- [ ] It is a syntax error
- [ ] It only catches `ValueError`
> Catch the specific exceptions you expect so real bugs still surface.

### What does `raise NewError("x") from e` do?
- [ ] Ignores `e`
- [x] Raises `NewError` and records `e` as its cause
- [ ] Converts `e` into a warning
- [ ] Retries the code
> Exception chaining keeps the original error for debugging.

## mistake: Swallowing errors silently
`except Exception: pass` makes failures invisible: the pipeline "succeeds" with missing data. At minimum, log the error and count the bad rows.

## mistake: try blocks that are too big
Wrapping 50 lines in one `try` makes it unclear which line failed and may catch unrelated errors. Wrap only the risky line.

## mistake: Retrying errors that will never succeed
Retrying a `ValueError` from bad data or a wrong password just fails again. Retry only temporary problems (timeouts, rate limits, connection resets).

## study
- Trigger each common exception on purpose in the Lab and read the traceback.
- Take an earlier cleaning function and make it quarantine bad rows instead of crashing.
- Read "Errors and Exceptions" in the official tutorial.

## resources
- [Errors and Exceptions](https://docs.python.org/3/tutorial/errors.html) — official tutorial
- [Built-in Exceptions](https://docs.python.org/3/library/exceptions.html) — reference and hierarchy
