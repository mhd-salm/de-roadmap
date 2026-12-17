id: py-typed-models
order: 24
title: Typed Data Models: Type Hints, Dataclasses & pydantic in Depth
level: expert
icon: 🧬
prereqs: py-production
keywords: type hints typing dataclass frozen slots post_init asdict replace typeddict literal protocol pydantic field_validator model_validator extra forbid strict model_dump validationerror annotated schema contract
summary: Model records with the right tool (dataclass, TypedDict or pydantic), write validators that enforce business rules, and summarise bad rows instead of crashing.

## explain
The earlier testing lesson introduced type hints and a first pydantic model. Production pipelines go further: **every record has a declared shape, the shape is enforced at the boundary, and violations are counted and quarantined**, not discovered three steps later as a mysterious `KeyError`.

### Type hints you will use daily
```python
from typing import Literal, TypedDict, Protocol, Callable

def parse(rows: list[dict[str, str]]) -> list[int]: ...        # built-in generics (Python 3.9+)
def find(user_id: int) -> str | None: ...                        # a value or None (3.10+)
Status = Literal["pending", "shipped", "delivered"]               # only these exact strings
Row = dict[str, int | float | str | None]                         # a type alias
```
Hints are **not enforced at runtime**. They document intent and let tools (mypy, pyright, your editor) find bugs before the code runs. Add a type check to CI.

### Pick the right tool
| Need | Use | Why |
|---|---|---|
| Internal value object, no parsing | `@dataclass` | light, fast, readable, free `__init__`/`__repr__`/`==` |
| Describe the shape of a dict you do not control (JSON from an API) | `TypedDict` | zero runtime cost, helps static checking |
| Untrusted input: parse, convert, validate, report errors | **pydantic** `BaseModel` | coercion, constraints, rich error messages |
| "Anything with a `.read()` method" (structural typing) | `Protocol` | duck typing with type-checker support |
A common pipeline uses **pydantic at the edge** (API/file → validated model) and **dataclasses or plain functions inside**.

### Dataclasses
```python
from dataclasses import dataclass, field, asdict, replace

@dataclass(frozen=True, slots=True)
class OrderLine:
    order_id: int
    quantity: int
    unit_price: float
    tags: tuple[str, ...] = ()           # immutable default; use field(default_factory=list) for mutable ones

    def __post_init__(self):
        if self.quantity <= 0:
            raise ValueError("quantity must be positive")

    @property
    def total(self) -> float:
        return round(self.quantity * self.unit_price, 2)
```
- `frozen=True` makes instances immutable and hashable (safe as dict keys, can't be modified by accident).
- `slots=True` saves memory when you hold millions of rows.
- `__post_init__` is the place for validation; `replace(obj, quantity=3)` makes a modified copy; `asdict(obj)` turns it into a dict.
- Mutable defaults (`= []`) are an error; use `field(default_factory=list)`.

### pydantic beyond the basics (v2)
```python
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator, ValidationError

class Event(BaseModel):
    model_config = ConfigDict(extra="forbid")      # unknown fields are errors: catches schema drift
    event_id: int
    email: str
    amount: float = Field(ge=0)

    @field_validator("email")
    @classmethod
    def clean_email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v:
            raise ValueError("not an email")
        return v
```
- **Constraints** on fields: `Field(ge=0, le=100, min_length=1, pattern=...)`.
- **`field_validator`** cleans or checks one field; **`model_validator(mode="after")`** checks rules across fields (`end >= start`).
- **`extra="forbid"`** turns unexpected columns into errors; the default silently drops them.
- **Lax vs strict**: by default `"7"` becomes `7`. `ConfigDict(strict=True)` refuses the conversion.
- **Errors**: `ValidationError.errors()` returns a list of dicts with `loc`, `msg` and `type`, ideal for counting bad rows by field.
- **Output**: `model.model_dump()` (dict) and `model.model_dump_json()`; parse JSON text directly with `Model.model_validate_json(text)`.

### Validate a batch, do not crash on it
```python
good, bad = [], []
for i, raw in enumerate(rows):
    try:
        good.append(Event.model_validate(raw))
    except ValidationError as e:
        bad.append((i, [err["loc"][0] for err in e.errors()]))
```
Write `bad` to a **quarantine** table with the raw row and the reason; alert only when the bad-row rate crosses a threshold.

### Data contracts
A pydantic model, a JSON Schema, or a dbt contract is a **written, versioned agreement** between producer and consumer. Changing a field's type or removing it is a breaking change; adding an optional field is not.

## analogy
Types are **labels on shipping boxes**. A dataclass is a labelled box you pack yourself, so you trust the contents. A pydantic model is the **receiving dock**: every box from outside is opened, checked against the packing list, repackaged in the right format, and anything wrong goes to a quarantine shelf with a note instead of onto the production line.

## realWorld
An orders pipeline reads JSON from a partner API. A pydantic model validates each record: amounts must be non-negative, emails are normalised, unknown fields raise errors (so schema drift is noticed the day it happens). Bad rows go to a quarantine file with the reason; the daily summary email reports "9,874 valid, 126 rejected: 100 bad `amount`, 26 bad `email`".

## takeaways
- Hints document and let tools check; only validation libraries enforce at runtime.
- `@dataclass(frozen=True, slots=True)` for internal records; `TypedDict` for dict shapes; pydantic at the boundary.
- Put single-field rules in `field_validator`, cross-field rules in `model_validator`.
- `extra="forbid"` catches schema drift; strict mode catches silent coercion.
- Validate batches by collecting errors per row, quarantine the bad ones, and report counts by field.

## example: A frozen dataclass with validation
```python
from dataclasses import dataclass, replace, asdict, FrozenInstanceError

@dataclass(frozen=True, slots=True)
class OrderLine:
    order_id: int
    quantity: int
    unit_price: float

    def __post_init__(self):
        if self.quantity <= 0:
            raise ValueError(f"quantity must be positive, got {self.quantity}")

    @property
    def total(self) -> float:
        return round(self.quantity * self.unit_price, 2)

line = OrderLine(1, 3, 24.99)
print(line, line.total)
print(asdict(line))
print(replace(line, quantity=5).total)
try:
    line.quantity = 10
except FrozenInstanceError:
    print("frozen: cannot modify")
try:
    OrderLine(2, 0, 5.0)
except ValueError as e:
    print("rejected:", e)
```
`__post_init__` runs after the generated `__init__`, so bad data cannot create an object. `replace` builds a new, modified copy instead of mutating.

## example: Mutable defaults need default_factory
```python
from dataclasses import dataclass, field

@dataclass
class Batch:
    name: str
    errors: list[str] = field(default_factory=list)

a, b = Batch("a"), Batch("b")
a.errors.append("bad row")
print(a.errors, b.errors)
```
With a plain `= []` Python refuses the class definition, because that single list would be shared by every instance (the classic mutable default bug).

## example: TypedDict and Literal describe a dict's shape
```python
from typing import Literal, TypedDict, get_type_hints

class OrderRow(TypedDict):
    order_id: int
    status: Literal["pending", "shipped", "delivered"]
    total: float

row: OrderRow = {"order_id": 1, "status": "shipped", "total": 49.5}
print(row["status"])
print(get_type_hints(OrderRow))

bad: OrderRow = {"order_id": "one", "status": "lost", "total": 1.0}   # a type checker flags this; Python runs it
print("runtime did not complain:", bad)
```
At runtime a TypedDict is just a dict. Its value is for static checkers (mypy/pyright) and for readers. If you need enforcement, validate with pydantic.

## example: pydantic validators for cleaning and business rules
```python
from datetime import date
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator, ValidationError

class Booking(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str
    start: date
    end: date
    guests: int = Field(ge=1, le=10)

    @field_validator("email")
    @classmethod
    def clean_email(cls, v):
        v = v.strip().lower()
        if "@" not in v:
            raise ValueError("not an email address")
        return v

    @model_validator(mode="after")
    def check_dates(self):
        if self.end < self.start:
            raise ValueError("end must not be before start")
        return self

ok = Booking(email="  Ana@Example.COM ", start="2024-05-01", end="2024-05-04", guests=2)
print(ok.email, (ok.end - ok.start).days, "nights")

for raw in [{"email": "x", "start": "2024-05-01", "end": "2024-05-02", "guests": 1},
            {"email": "a@b.c", "start": "2024-05-05", "end": "2024-05-02", "guests": 1},
            {"email": "a@b.c", "start": "2024-05-01", "end": "2024-05-02", "guests": 1, "coupon": "X"}]:
    try:
        Booking.model_validate(raw)
    except ValidationError as e:
        print([(".".join(map(str, x["loc"])) or "model", x["msg"]) for x in e.errors()])
```
The first row breaks the field validator, the second the cross-field rule, and the third has an unexpected `coupon` field (`extra="forbid"`).

## example: Strict mode refuses silent conversion
```python
from pydantic import BaseModel, ConfigDict, ValidationError

class Lax(BaseModel):
    qty: int

class Strict(BaseModel):
    model_config = ConfigDict(strict=True)
    qty: int

print(Lax(qty="7"))
try:
    Strict(qty="7")
except ValidationError as e:
    print("strict rejected:", e.errors()[0]["type"])
```
Lax mode is convenient for CSV-like text, strict mode is better when a string in an integer field means the source is broken.

## example: Validate a batch and summarise rejections
```python
from collections import Counter
from pydantic import BaseModel, ConfigDict, Field, ValidationError

class Sale(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sale_id: int
    amount: float = Field(ge=0)
    currency: str = Field(min_length=3, max_length=3)

rows = [
    {"sale_id": 1, "amount": 10.5, "currency": "USD"},
    {"sale_id": "2", "amount": -3, "currency": "USD"},
    {"sale_id": 3, "amount": 7, "currency": "EURO"},
    {"sale_id": 4, "amount": "n/a", "currency": "GBP"},
    {"sale_id": 5, "amount": 1, "currency": "USD", "note": "x"},
]
good, reasons = [], Counter()
for raw in rows:
    try:
        good.append(Sale.model_validate(raw))
    except ValidationError as e:
        for err in e.errors():
            reasons[(err["loc"][0], err["type"])] += 1

print(len(good), "valid;", len(rows) - len(good), "rejected")
for key, n in sorted(reasons.items()):
    print(key, n)
```
This summary is exactly what a data-quality dashboard or Slack alert should show.

## challenge: easy
Write a frozen, slotted dataclass `OrderLine` with fields `order_id: int`, `quantity: int`, `unit_price: float`, a property `total` (quantity × unit price, rounded to 2 decimals), and a `__post_init__` that raises `ValueError` if `quantity <= 0`.

### starter
```python
from dataclasses import dataclass

# define OrderLine here
```

### hint
`@dataclass(frozen=True, slots=True)`, then `def __post_init__(self): ...` and `@property def total(self): ...`.

### solution
```python
from dataclasses import dataclass

@dataclass(frozen=True, slots=True)
class OrderLine:
    order_id: int
    quantity: int
    unit_price: float

    def __post_init__(self):
        if self.quantity <= 0:
            raise ValueError("quantity must be positive")

    @property
    def total(self) -> float:
        return round(self.quantity * self.unit_price, 2)
```

### check
```python
line = OrderLine(1, 3, 24.99)
print(line.total)
try:
    line.quantity = 5
except Exception as e:
    print("frozen:", type(e).__name__)
try:
    OrderLine(2, 0, 9.99)
except ValueError:
    print("rejected quantity 0")
print(OrderLine(1, 3, 24.99) == line)
```

### explain
Frozen makes the object immutable (assignment raises `FrozenInstanceError`) and `__post_init__` makes sure an invalid line can never exist. The generated `__eq__` compares fields, so two equal lines are equal.

## challenge: medium
Write a pydantic model `Event` with `event_id: int`, `email: str`, `amount: float` (must be `>= 0`) that **forbids extra fields** and whose `email` is **stripped and lower-cased**, rejecting values without an `@`. Then write `validate_batch(rows)` returning a tuple `(good, bad)`: `good` is a list of `Event` objects and `bad` is a list of `(index, field_name)` pairs (the first failing field of each rejected row).

### starter
```python
from pydantic import BaseModel, ConfigDict, Field, field_validator, ValidationError

# class Event(BaseModel): ...
# def validate_batch(rows): ...
```

### hint
`model_config = ConfigDict(extra="forbid")`, a `@field_validator("email") @classmethod`, and in `validate_batch` use `e.errors()[0]["loc"][0]` for the field name.

### solution
```python
from pydantic import BaseModel, ConfigDict, Field, field_validator, ValidationError

class Event(BaseModel):
    model_config = ConfigDict(extra="forbid")
    event_id: int
    email: str
    amount: float = Field(ge=0)

    @field_validator("email")
    @classmethod
    def clean_email(cls, v):
        v = v.strip().lower()
        if "@" not in v:
            raise ValueError("not an email")
        return v

def validate_batch(rows):
    good, bad = [], []
    for i, raw in enumerate(rows):
        try:
            good.append(Event.model_validate(raw))
        except ValidationError as e:
            bad.append((i, e.errors()[0]["loc"][0]))
    return good, bad
```

### check
```python
rows = [
    {"event_id": 1, "email": "  A@X.com ", "amount": 5},
    {"event_id": "2", "email": "bad", "amount": 1},
    {"event_id": 3, "email": "c@x.com", "amount": -1},
    {"event_id": 4, "email": "d@x.com", "amount": 2, "extra": 1},
    {"event_id": 5, "email": "e@x.com", "amount": "7.5"},
]
good, bad = validate_batch(rows)
print([(g.event_id, g.email, g.amount) for g in good])
print(bad)
```

### explain
The indexes are 0-based. Row 0 is cleaned (`a@x.com`), row 1 is rejected on `email`, row 2 on `amount`, row 3 on the forbidden `extra` field, and row 4 is valid because `"7.5"` is coerced to a float in lax mode.

## challenge: hard
Write `summarize(rows)` that validates order rows with a pydantic model `Order(order_id: int, quantity: int >= 1, ship_date: date, order_date: date)` where **ship_date must not be before order_date** (use a `model_validator`). Return a dict `{"valid": n, "errors": {field_or_"model": count}}` where errors are counted by the first location of every error (use `"model"` for the cross-field rule), with keys sorted alphabetically.

### starter
```python
from datetime import date
from pydantic import BaseModel, Field, model_validator, ValidationError

# class Order(BaseModel): ...
# def summarize(rows): ...
```

### hint
Errors raised in a `model_validator` have an empty `loc` tuple, so use `e["loc"][0] if e["loc"] else "model"`. Build the result with `dict(sorted(counter.items()))`.

### solution
```python
from datetime import date
from collections import Counter
from pydantic import BaseModel, Field, model_validator, ValidationError

class Order(BaseModel):
    order_id: int
    quantity: int = Field(ge=1)
    order_date: date
    ship_date: date

    @model_validator(mode="after")
    def check_dates(self):
        if self.ship_date < self.order_date:
            raise ValueError("ship_date before order_date")
        return self

def summarize(rows):
    valid = 0
    errors = Counter()
    for raw in rows:
        try:
            Order.model_validate(raw)
            valid += 1
        except ValidationError as e:
            for err in e.errors():
                errors[err["loc"][0] if err["loc"] else "model"] += 1
    return {"valid": valid, "errors": dict(sorted(errors.items()))}
```

### check
```python
rows = [
    {"order_id": 1, "quantity": 2, "order_date": "2024-01-02", "ship_date": "2024-01-03"},
    {"order_id": 2, "quantity": 0, "order_date": "2024-01-02", "ship_date": "2024-01-03"},
    {"order_id": 3, "quantity": 1, "order_date": "2024-01-05", "ship_date": "2024-01-04"},
    {"order_id": "x", "quantity": 1, "order_date": "2024-01-05", "ship_date": "2024-01-06"},
    {"order_id": 5, "quantity": 1, "order_date": "not a date", "ship_date": "2024-01-06"},
]
print(summarize(rows))
```

### explain
Row 3 breaks only the cross-field rule (counted under `model`); rows 2, 4 and 5 each break one field. The per-field counts are what you would publish to a data-quality dashboard.

## quiz
### What happens at runtime if you annotate a parameter `x: int` and pass a string?
- [ ] A TypeError is raised
- [x] Nothing special: hints are not enforced unless you validate or use a type checker
- [ ] The string is converted
- [ ] A SyntaxError
> Static checkers (mypy, pyright) catch it before running; pydantic enforces at runtime for models.

### When should you choose pydantic over a dataclass?
- [ ] For every class
- [x] For untrusted external input that must be parsed, converted and validated with clear errors
- [ ] When you need slots
- [ ] When you need immutability
> Dataclasses trust their inputs; pydantic is designed to check them.

### What does `extra="forbid"` do?
- [ ] Makes the model immutable
- [x] Raises a validation error for fields that are not declared
- [ ] Removes null values
- [ ] Sorts the fields
> It surfaces schema drift immediately instead of silently dropping new columns.

### Why `field(default_factory=list)` instead of `= []` in a dataclass?
- [ ] It is faster
- [x] A literal mutable default would be shared by all instances (Python refuses it)
- [ ] Lists cannot be defaults
- [ ] default_factory validates the list
> Each instance should get its own new list.

## mistake: Validating inside the transformation code
Checks scattered through the pipeline are easy to miss. Validate once at the boundary, then trust the typed objects.

## mistake: Silently coercing everything
Lax mode turns `"7"` into `7` but also `True` into `1` in some settings. Where a wrong type signals a broken source, use strict mode and let it fail loudly.

## mistake: Stopping the whole run on the first bad row
A single malformed record should not block 10 million good ones. Collect errors, quarantine the rows, and fail the run only when the bad rate exceeds an agreed threshold.

## study
- Model one real API response with pydantic, validate a saved sample and print the error summary.
- Convert an internal record class to `@dataclass(frozen=True, slots=True)` and measure memory for 1 million instances with `sys.getsizeof` or `tracemalloc`.
- Install mypy and run it on a small module with deliberately wrong types.
- Do the Practice tasks.

## resources
- [dataclasses: Data Classes](https://docs.python.org/3/library/dataclasses.html) — official
- [typing: Support for type hints](https://docs.python.org/3/library/typing.html) — official
- [pydantic: Validators](https://docs.pydantic.dev/latest/concepts/validators/) — field and model validators
- [pydantic: Strict mode](https://docs.pydantic.dev/latest/concepts/strict_mode/) — official
- [mypy documentation](https://mypy.readthedocs.io/en/stable/) — static type checking
