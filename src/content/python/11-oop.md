id: py-oop
order: 11
title: Classes, Objects & Dataclasses
level: intermediate
icon: 🏗
prereqs: py-modules
keywords: class object self __init__ method attribute instance inheritance dataclass property __repr__ dunder composition enum
summary: Model records and components with classes, use dataclasses for clean data containers, and know when OOP helps.

## explain
A **class** is a blueprint; an **object** (instance) is one thing built from it, with its own data (**attributes**) and behaviour (**methods**).

```python
class Order:
    def __init__(self, order_id, status="pending"):
        self.order_id = order_id     # instance attribute
        self.status = status
        self.items = []

    def add_item(self, name, qty, price):   # method
        self.items.append((name, qty, price))

    def total(self):
        return round(sum(q * p for _, q, p in self.items), 2)

o = Order(1)
o.add_item("Mouse", 2, 24.99)
o.total()            # 49.98
```
- `__init__` runs when you create an object and sets its starting attributes.
- `self` is the object the method is called on; Python passes it automatically (`o.total()` is `Order.total(o)`).

### Special ("dunder") methods
`__repr__` controls how an object prints in the console and in logs; `__eq__` defines `==`; `__len__`, `__iter__`, `__lt__` make objects work with `len()`, loops and sorting.

### Dataclasses: classes for data, with less typing
```python
from dataclasses import dataclass, field

@dataclass
class Product:
    product_id: int
    name: str
    price: float
    tags: list[str] = field(default_factory=list)
```
`@dataclass` writes `__init__`, `__repr__` and `__eq__` for you from the annotated fields. Options: `frozen=True` (immutable and hashable), `order=True` (sortable). Use `field(default_factory=list)` for mutable defaults. Note that the type hints are **not enforced** at runtime: `Product("x", 1, "free")` is accepted (pydantic, in a later lesson, validates types).

### Properties
`@property` makes a method look like an attribute, which is useful for computed values (`order.total` without parentheses) or validation.

### Inheritance and composition
A subclass reuses and extends a parent: `class CsvSource(Source):`. Call the parent with `super().__init__(...)`. Prefer **composition** (an object *has* another object) over deep inheritance trees; keep hierarchies shallow.

### When to use classes
- Data containers → dataclasses (or pydantic models).
- Components with state and configuration (a database client, an API client with a session and retry settings, a pipeline step).
- Plain functions are perfectly fine for stateless transformations. Do not wrap everything in classes.

## analogy
A class is a cookie cutter; objects are the cookies. Each cookie has its own toppings (attributes), but all share the same shape and the same things you can do with them (methods).

## realWorld
Airflow operators, Dagster resources, SQLAlchemy models, pydantic schemas and API clients are all classes. You will often write small classes like `ApiClient(base_url, token)` with a `fetch_page()` method, or a dataclass describing one record type flowing through a pipeline.

## takeaways
- `__init__` sets up attributes; `self` is the instance.
- Define `__repr__` (or use a dataclass) so objects print usefully in logs.
- `@dataclass` removes boilerplate for data containers; use `field(default_factory=list)` for mutable defaults.
- Dataclass type hints are documentation only; they do not validate.
- Prefer composition and simple functions over deep inheritance.

## example: A simple class
```python
class Order:
    def __init__(self, order_id, status="pending"):
        self.order_id = order_id
        self.status = status
        self.items = []

    def add_item(self, name, qty, price):
        self.items.append((name, qty, price))

    def total(self):
        return round(sum(q * p for _, q, p in self.items), 2)

    def __repr__(self):
        return f"Order({self.order_id}, {self.status!r}, items={len(self.items)})"

o = Order(8, "delivered")
o.add_item("Wireless Mouse", 1, 24.99)
o.add_item("USB-C Hub", 2, 39.00)
print(o, o.total())
other = Order(9)
print(other, other.items is o.items)
```
Each instance has its own `items` list because it is created inside `__init__`.

## example: Dataclasses
```python
from dataclasses import dataclass, field, asdict

@dataclass
class Product:
    product_id: int
    name: str
    price: float
    tags: list[str] = field(default_factory=list)

a = Product(1, "Wireless Mouse", 24.99)
b = Product(1, "Wireless Mouse", 24.99)
print(a)
print(a == b, a is b)
a.tags.append("electronics")
print(asdict(a))
print(Product(2, "Pen", "free"))
```
The dataclass generated `__init__`, a readable `__repr__` and value-based `==`. `asdict` converts it to a dict (handy before writing JSON). The last line shows that type hints are not enforced.

## example: frozen and order
```python
from dataclasses import dataclass

@dataclass(frozen=True, order=True)
class Version:
    major: int
    minor: int

versions = [Version(2, 1), Version(1, 9), Version(2, 0)]
print(sorted(versions))
print({Version(1, 0): "first"})
try:
    versions[0].major = 3
except Exception as e:
    print(type(e).__name__)
```
`order=True` compares field by field in order; `frozen=True` makes instances immutable and hashable, so they can be dict keys.

## example: Properties
```python
class Account:
    def __init__(self, owner, balance=0):
        self.owner = owner
        self._balance = balance

    @property
    def balance(self):
        return self._balance

    def deposit(self, amount):
        if amount <= 0:
            raise ValueError("deposit must be positive")
        self._balance += amount

acc = Account("Alice", 100)
acc.deposit(50)
print(acc.balance)
try:
    acc.balance = 1_000_000
except AttributeError as e:
    print("AttributeError:", e)
```
A property without a setter is read-only. The leading underscore in `_balance` is a convention meaning "internal, do not touch".

## example: Inheritance for pipeline sources
```python
class Source:
    def __init__(self, name):
        self.name = name

    def read(self):
        raise NotImplementedError

    def describe(self):
        rows = self.read()
        return f"{self.name}: {len(rows)} rows"

class ListSource(Source):
    def __init__(self, name, rows):
        super().__init__(name)
        self.rows = rows

    def read(self):
        return self.rows

class CsvTextSource(Source):
    def __init__(self, name, text):
        super().__init__(name)
        self.text = text

    def read(self):
        lines = self.text.strip().splitlines()
        header = lines[0].split(",")
        return [dict(zip(header, l.split(","))) for l in lines[1:]]

sources = [ListSource("memory", [1, 2, 3]), CsvTextSource("csv", "id,city\n1,Seoul\n2,Tokyo")]
for s in sources:
    print(s.describe())
print(sources[1].read())
```
Both subclasses provide `read()`, so `describe()` works for any source. Code that uses sources does not need to know which kind it has.

## challenge: easy
Create a dataclass `Customer` with fields `customer_id: int`, `name: str` and `country: str = "Unknown"`. Then create `c = Customer(5, "Emma Brown", "UK")`.

### starter
```python
from dataclasses import dataclass
```

### hint
Decorate the class with `@dataclass` and list the fields with type hints; give `country` a default.

### solution
```python
from dataclasses import dataclass

@dataclass
class Customer:
    customer_id: int
    name: str
    country: str = "Unknown"

c = Customer(5, "Emma Brown", "UK")
```

### check
```python
print(c)
print(Customer(15, "Omar Saleh"))
print(c == Customer(5, "Emma Brown", "UK"))
```

### explain
Fields with defaults must come after fields without defaults.

## challenge: medium
Write a class `Counter` with:
- `__init__` that starts an empty dict `self.counts`
- `add(key)` that increases the count for `key` by 1
- `most_common()` that returns the `(key, count)` pair with the highest count

### starter
```python
class Counter:
    ...
```

### hint
In `add`: `self.counts[key] = self.counts.get(key, 0) + 1`. In `most_common`: `max(self.counts.items(), key=lambda kv: kv[1])`.

### solution
```python
class Counter:
    def __init__(self):
        self.counts = {}

    def add(self, key):
        self.counts[key] = self.counts.get(key, 0) + 1

    def most_common(self):
        return max(self.counts.items(), key=lambda kv: kv[1])
```

### check
```python
c = Counter()
for s in ["delivered", "shipped", "delivered", "pending", "delivered", "shipped"]:
    c.add(s)
print(c.counts)
print(c.most_common())
```

### explain
The standard library has a better `collections.Counter`; building your own is good practice for state + methods.

## challenge: hard
Create a dataclass `LineItem(product: str, qty: int, unit_price: float)` with a **property** `total` returning `round(qty * unit_price, 2)`. Then a dataclass `Invoice` with a field `items: list` (default: empty list, via `field(default_factory=list)`) and a method `grand_total()` returning the rounded sum of the items' totals.

### starter
```python
from dataclasses import dataclass, field
```

### hint
Properties work inside dataclasses too: `@property def total(self): ...`. For the sum: `round(sum(i.total for i in self.items), 2)`.

### solution
```python
from dataclasses import dataclass, field

@dataclass
class LineItem:
    product: str
    qty: int
    unit_price: float

    @property
    def total(self):
        return round(self.qty * self.unit_price, 2)

@dataclass
class Invoice:
    items: list = field(default_factory=list)

    def grand_total(self):
        return round(sum(i.total for i in self.items), 2)
```

### check
```python
inv = Invoice()
inv.items.append(LineItem("Coffee Mug", 4, 14.00))
inv.items.append(LineItem("Noise-Cancelling Headphones", 1, 189.00))
print(inv.items[0].total, inv.grand_total())
print(Invoice().items, Invoice().items is Invoice().items)
```

### explain
`default_factory=list` gives every invoice its own list, which the last line of the checker verifies.

## quiz
### What is `self` in a method?
- [ ] The class itself
- [x] The instance the method was called on
- [ ] A keyword that must be typed when calling
- [ ] The parent class
> `obj.method()` passes `obj` as `self` automatically.

### What does `@dataclass` generate for you?
- [ ] Type checking of fields at runtime
- [x] `__init__`, `__repr__` and `__eq__` from the fields
- [ ] A database table
- [ ] JSON serialisation
> Type hints are not enforced; use pydantic for validation.

### How do you give a dataclass field a list default safely?
- [ ] `tags: list = []`
- [x] `tags: list = field(default_factory=list)`
- [ ] `tags: list = list`
- [ ] `tags: list = None` always
> Dataclasses actually refuse `= []` with a ValueError, to protect you from shared mutable defaults.

### When is a plain function better than a class?
- [x] For a stateless transformation like cleaning one record
- [ ] Never
- [ ] When you need methods
- [ ] When code is longer than 10 lines
> Classes help when you combine state and behaviour. Stateless logic is clearest as functions.

## mistake: Forgetting self
Defining `def total():` inside a class, or using `items` instead of `self.items`, leads to `TypeError` or `NameError`. Every instance method takes `self` first.

## mistake: Class attributes shared by accident
`class Order: items = []` creates **one** list shared by all orders. Create per-instance data inside `__init__`.

## mistake: Deep inheritance trees
Five levels of subclasses make code hard to follow. Prefer small classes composed together, or plain functions.

## study
- Model the shop data (Customer, Product, Order, LineItem) as dataclasses and load a few rows from the CSV files into them.
- Add a `__repr__` to every class you write and see how much easier debugging becomes.
- Read the dataclasses documentation, especially `field`, `frozen` and `asdict`.

## resources
- [Classes](https://docs.python.org/3/tutorial/classes.html) — official tutorial
- [dataclasses](https://docs.python.org/3/library/dataclasses.html) — reference
