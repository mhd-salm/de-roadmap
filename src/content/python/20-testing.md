id: py-testing
order: 20
title: Type Hints, Validation, Testing & Logging
level: advanced
icon: 🧪
prereqs: py-sql
keywords: type hints typing mypy pydantic BaseModel validation pytest assert fixture parametrise unit test logging levels logger
summary: Write code you can trust: type hints, pydantic validation of incoming records, pytest-style tests and proper logging.

## explain
### Type hints
```python
def order_total(lines: list[tuple[int, float]], discount: float = 0.0) -> float:
    ...
customer_id: int | None = None
```
Hints document what a function expects and returns. Python **does not enforce them at runtime**; tools like **mypy** or **pyright** check them before the code runs, and editors use them for autocomplete. Common forms: `list[str]`, `dict[str, int]`, `X | None` (optional), `Callable[[int], str]`, `TypedDict` for dict shapes.

### pydantic: validate data at the boundary
Data from APIs, files and users is untrusted. pydantic models **validate and convert** it:
```python
from typing import Literal
from pydantic import BaseModel, Field

class Order(BaseModel):
    order_id: int
    amount: float = Field(gt=0)
    status: Literal["paid", "refunded"]
Order(order_id="7", amount="24.99", status="paid")   # strings coerced to int/float
Order.model_validate(api_record)                      # from a dict
```
Invalid data raises a `ValidationError` listing **every** problem with its field location. `model_dump()` turns a model back into a dict. (Email validation with `EmailStr` needs the optional `email-validator` package.)

### Testing with pytest
Tests are functions named `test_*` in files named `test_*.py`, using plain `assert`:
```python
# test_transform.py
from transform import clean_email

def test_clean_email_lowercases_and_strips():
    assert clean_email("  A@X.COM ") == "a@x.com"

def test_clean_email_empty_becomes_none():
    assert clean_email("   ") is None
```
Run `pytest` in a terminal: it finds and runs every test and shows exactly which assertion failed and why. Useful features:
- `@pytest.mark.parametrize("raw, expected", [...])` runs one test for many inputs.
- `with pytest.raises(ValueError):` asserts that code raises an error.
- **Fixtures** (`@pytest.fixture`) build shared test data, like a small DataFrame or a temporary database.
- `pandas.testing.assert_frame_equal(got, expected)` compares DataFrames with clear diffs.

What to test in data code: transformation functions (pure functions are easy to test), edge cases (empty input, missing values, duplicates, time zones), and data contracts (output columns, types, uniqueness).

### Logging instead of print
```python
import logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("orders_pipeline")
log.info("loaded %d rows from %s", n, path)
log.warning("%d rows had no email", missing)
log.exception("load failed")   # inside except: includes the traceback
```
Levels: DEBUG < INFO < WARNING < ERROR < CRITICAL. Logs have timestamps and levels, can be filtered, and are collected by orchestrators and cloud logging tools. Use `%s` arguments (not f-strings) so formatting only happens if the message is actually emitted.

## analogy
Type hints are labels on boxes, pydantic is the security check at the door that opens every box, tests are fire drills you run before the real fire, and logs are the black box flight recorder you read after something goes wrong.

## realWorld
Mature data teams validate incoming API records with pydantic, unit-test transformations with pytest in CI on every pull request, type-check with mypy, and send structured logs to their orchestrator or cloud logging. When a 3 a.m. job fails, good logs and tests are the difference between a 5-minute fix and a lost day.

## takeaways
- Type hints document intent and enable static checks; they are not enforced at runtime.
- Validate untrusted input with pydantic models; collect all errors at once.
- Test pure transformation functions and edge cases with pytest and plain `assert`.
- Use `logging` with levels and context instead of `print`.
- Run tests and type checks automatically in CI.

## example: Type hints are not enforced
```python
def add_tax(amount: float, rate: float = 0.2) -> float:
    return round(amount * (1 + rate), 2)

print(add_tax(100))
print(add_tax.__annotations__)

def repeat(text: str) -> str:
    return text * 2

print(repeat(21))
```
`repeat(21)` passes an `int` where a `str` is expected. Python runs it anyway and returns `42`, which is not a string. A type checker such as mypy would flag this call **before** the code runs.

## example: pydantic validation
```python
from typing import Literal
from pydantic import BaseModel, Field, ValidationError

class Order(BaseModel):
    order_id: int
    amount: float = Field(gt=0)
    status: Literal["paid", "refunded", "pending"]
    coupon: str | None = None

ok = Order(order_id="7", amount="24.99", status="paid")
print(ok)
print(ok.model_dump())

try:
    Order(order_id="seven", amount=-5, status="lost")
except ValidationError as e:
    print(e.error_count(), "errors")
    for err in e.errors():
        print(err["loc"], "-", err["msg"])
```
Valid strings like `"7"` are converted to the declared types. Invalid data reports **every** problem with the field it belongs to.

## example: Validating a batch and quarantining bad records
```python
from pydantic import BaseModel, Field, ValidationError

class Customer(BaseModel):
    customer_id: int
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    country: str = Field(min_length=2)

records = [
    {"customer_id": 1, "email": "alice@example.com", "country": "USA"},
    {"customer_id": "x", "email": "bob@example.com", "country": "UK"},
    {"customer_id": 3, "email": "not-an-email", "country": "Spain"},
    {"customer_id": 4, "email": "dave@example.com", "country": "Canada"},
]
valid, rejected = [], []
for r in records:
    try:
        valid.append(Customer.model_validate(r))
    except ValidationError as e:
        rejected.append({"record": r, "errors": [err["loc"][0] for err in e.errors()]})
print([c.customer_id for c in valid])
print(rejected)
```
Good records continue; bad ones are kept with the names of the failing fields, ready for a quarantine table.

## example: pytest-style tests (run here with plain asserts)
```python
def clean_email(raw):
    if raw is None:
        return None
    cleaned = raw.strip().lower()
    return cleaned or None

def test_lowercases_and_strips():
    assert clean_email("  A@X.COM ") == "a@x.com"

def test_blank_becomes_none():
    assert clean_email("   ") is None

def test_none_stays_none():
    assert clean_email(None) is None

cases = [("Bob@Shop.com", "bob@shop.com"), ("", None), ("x@y.z", "x@y.z")]
def test_parametrized():
    for raw, expected in cases:
        assert clean_email(raw) == expected, f"{raw!r} -> {clean_email(raw)!r}, expected {expected!r}"

tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
for t in tests:
    t()
    print("PASSED", t.__name__)
```
In a real project these functions live in `tests/test_cleaning.py` and you simply run `pytest`. The small loop at the end imitates what pytest does: find every `test_*` function and call it.

## example: Testing a pandas transformation
```python
import pandas as pd
from pandas.testing import assert_frame_equal

def revenue_by_order(items: pd.DataFrame) -> pd.DataFrame:
    out = items.assign(revenue=items["quantity"] * items["unit_price"])
    return out.groupby("order_id", as_index=False)["revenue"].sum()

def test_revenue_by_order():
    items = pd.DataFrame({"order_id": [1, 1, 2], "quantity": [2, 1, 3], "unit_price": [10.0, 5.0, 1.5]})
    expected = pd.DataFrame({"order_id": [1, 2], "revenue": [25.0, 4.5]})
    assert_frame_equal(revenue_by_order(items), expected)

def test_empty_input():
    empty = pd.DataFrame({"order_id": pd.Series(dtype="int64"), "quantity": pd.Series(dtype="int64"), "unit_price": pd.Series(dtype="float64")})
    assert revenue_by_order(empty).empty

test_revenue_by_order()
test_empty_input()
print("all tests passed")

try:
    assert_frame_equal(pd.DataFrame({"a": [1, 2]}), pd.DataFrame({"a": [1, 3]}))
except AssertionError as e:
    print("a failing comparison looks like:\n" + str(e)[:160])
```
Tiny hand-made inputs with known answers are the best tests: you can compute the expected result in your head.

## example: Logging
```python
import logging, sys
logger = logging.getLogger("orders_pipeline")
logger.handlers.clear()
handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(logging.Formatter("%(levelname)-7s %(name)s: %(message)s"))
logger.addHandler(handler)
logger.setLevel(logging.INFO)

logger.debug("this is hidden at INFO level")
logger.info("extracted %d rows from %s", 20, "orders.csv")
logger.warning("%d customers have no email", 1)
try:
    1 / 0
except ZeroDivisionError:
    logger.exception("division failed")
```
`logger.exception` logs at ERROR level and appends the traceback. (Timestamps are left out of this format only so the output is the same every run; real pipelines include `%(asctime)s`.)

## challenge: easy
Define a pydantic model `Product` with fields `product_id: int`, `name: str` and `price: float` that must be **greater than 0**. Then create `p` from the dict `{"product_id": "4", "name": "27-inch Monitor", "price": "279.99"}` using `Product.model_validate`.

### starter
```python
from pydantic import BaseModel, Field
```

### hint
`price: float = Field(gt=0)`, then `p = Product.model_validate({...})`.

### solution
```python
from pydantic import BaseModel, Field

class Product(BaseModel):
    product_id: int
    name: str
    price: float = Field(gt=0)

p = Product.model_validate({"product_id": "4", "name": "27-inch Monitor", "price": "279.99"})
```

### check
```python
print(p.product_id, type(p.product_id).__name__, p.price)
from pydantic import ValidationError
try:
    Product(product_id=1, name="Free thing", price=0)
except ValidationError as e:
    print("rejected price 0:", e.errors()[0]["loc"])
```

### explain
pydantic converted the strings `"4"` and `"279.99"` to `int` and `float`, and `gt=0` rejects zero.

## challenge: medium
Write `normalize_country(raw)` that maps common variants to standard codes: `"uk"`, `"u.k."`, `"united kingdom"` → `"UK"`; `"usa"`, `"us"`, `"united states"` → `"USA"`; anything else → the stripped input in upper case. Matching must ignore case and surrounding spaces. Then write **three test functions** named `test_uk`, `test_usa`, `test_other` that use `assert` (the checker calls them).

### starter
```python
def normalize_country(raw):
    ...

def test_uk():
    ...

def test_usa():
    ...

def test_other():
    ...
```

### hint
Use a dict `{"uk": "UK", "u.k.": "UK", ...}` and `key = raw.strip().lower()`; return `MAP.get(key, raw.strip().upper())`.

### solution
```python
MAP = {"uk": "UK", "u.k.": "UK", "united kingdom": "UK", "usa": "USA", "us": "USA", "united states": "USA"}

def normalize_country(raw):
    return MAP.get(raw.strip().lower(), raw.strip().upper())

def test_uk():
    assert normalize_country(" United Kingdom ") == "UK"
    assert normalize_country("u.k.") == "UK"

def test_usa():
    assert normalize_country("US") == "USA"

def test_other():
    assert normalize_country(" spain") == "SPAIN"
```

### check
```python
for t in (test_uk, test_usa, test_other):
    t()
print("your tests pass")
for raw in ["uk", " U.K. ", "United States", "us", "Japan ", "france"]:
    print(repr(raw), "->", normalize_country(raw))
```

### explain
The checker runs your tests and then checks the function itself on extra inputs, so the function must be right even beyond your own tests.

## challenge: hard
Write `validate_batch(records)` that validates each dict with a pydantic model `Payment(payment_id: int, amount: float > 0, currency: one of "USD", "EUR", "GBP")` and returns a tuple `(valid, errors)`: `valid` is a list of `Payment` objects, `errors` a list of `(index, sorted list of failing field names)` tuples.

### starter
```python
from typing import Literal
from pydantic import BaseModel, Field, ValidationError

def validate_batch(records):
    ...
```

### hint
Define the model, loop with `enumerate`, catch `ValidationError`, and use `sorted({err["loc"][0] for err in e.errors()})`.

### solution
```python
from typing import Literal
from pydantic import BaseModel, Field, ValidationError

class Payment(BaseModel):
    payment_id: int
    amount: float = Field(gt=0)
    currency: Literal["USD", "EUR", "GBP"]

def validate_batch(records):
    valid, errors = [], []
    for i, r in enumerate(records):
        try:
            valid.append(Payment.model_validate(r))
        except ValidationError as e:
            errors.append((i, sorted({err["loc"][0] for err in e.errors()})))
    return valid, errors
```

### check
```python
valid, errors = validate_batch([
    {"payment_id": 1, "amount": 24.99, "currency": "USD"},
    {"payment_id": "two", "amount": -1, "currency": "USD"},
    {"payment_id": 3, "amount": "12.50", "currency": "JPY"},
    {"payment_id": 4, "amount": 8, "currency": "GBP"},
])
print([(p.payment_id, p.amount, p.currency) for p in valid])
print(errors)
```

### explain
Record 1 fails on two fields at once; pydantic reports both, which makes quarantine reports far more useful than "row invalid".

## quiz
### What happens if you call `def f(x: int)` with a string?
- [ ] Python raises a TypeError immediately
- [x] It runs; type hints are not enforced at runtime
- [ ] The string is converted to int
- [ ] It is a syntax error
> Static checkers like mypy catch it before running; pydantic enforces types at runtime for models.

### What does pydantic do with `{"order_id": "7"}` for a field `order_id: int`?
- [ ] Rejects it because it is a string
- [x] Converts it to the integer 7
- [ ] Keeps it as "7"
- [ ] Sets it to None
> In its default (lax) mode pydantic coerces compatible values.

### How does pytest find tests?
- [ ] You must register each test
- [x] It runs functions named `test_*` in files named `test_*.py`
- [ ] It runs every function in the project
- [ ] It reads a tests.json file
> Plain `assert` statements report detailed failures.

### Why prefer `logging` over `print` in pipelines?
- [ ] print is slower
- [x] Logs have levels, timestamps and can be filtered and collected centrally
- [ ] print does not work in production
- [ ] logging is required by Python
> Orchestrators and cloud tools collect and search logs.

## mistake: Only testing the happy path
Real data has empty files, missing values, duplicates and odd time zones. Write at least one test for each edge case you have seen break in production.

## mistake: Trusting API data
A field that was always an int becomes `"N/A"` one day. Validate at the boundary and quarantine failures instead of crashing deep inside the pipeline.

## mistake: Logging secrets or personal data
Never log tokens, passwords or full customer records. Log IDs and counts.

## study
- On your computer, create `transform.py` and `tests/test_transform.py`, install pytest, and run it.
- Define pydantic models for one API you use and validate a saved response.
- Add `logging` to your ETL script with INFO for progress and WARNING for data issues.

## resources
- [typing — Support for type hints](https://docs.python.org/3/library/typing.html) — official
- [pydantic docs](https://docs.pydantic.dev/latest/) — official
- [pytest: Get Started](https://docs.pytest.org/en/stable/getting-started.html) — official
- [Logging HOWTO](https://docs.python.org/3/howto/logging.html) — official
