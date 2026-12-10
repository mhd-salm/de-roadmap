id: py-functions
order: 6
title: Functions
level: beginner
icon: 🧩
prereqs: py-dicts
keywords: def return parameters arguments default keyword args kwargs scope lambda docstring pure function first-class closure
summary: Package logic into reusable, testable functions with parameters, defaults, return values and docstrings.

## explain
A function is a named, reusable block of code. Good pipelines are built from small functions that each do one thing.

```python
def order_total(quantity, unit_price, discount=0.0):
    """Return the line total after an optional discount (0.1 = 10%)."""
    return round(quantity * unit_price * (1 - discount), 2)

order_total(2, 24.99)                  # positional arguments
order_total(2, 24.99, discount=0.1)    # keyword argument
```
- `def name(parameters):` defines it; the indented body runs only when you **call** it.
- `return` sends a value back and ends the function. A function without `return` returns `None`.
- The string right under `def` is a **docstring**; tools and `help()` show it.

### Kinds of parameters
```python
def f(a, b=2, *args, key=None, **kwargs): ...
```
| Kind | Meaning |
|---|---|
| `a` | required (positional or keyword) |
| `b=2` | optional, with a default |
| `*args` | any extra positional arguments, collected in a **tuple** |
| `key=None` (after `*args` or a bare `*`) | **keyword-only** argument |
| `**kwargs` | any extra keyword arguments, collected in a **dict** |

You can also **unpack** when calling: `f(*my_list)` and `f(**my_dict)`.

### Default values are created once
Defaults are evaluated **once, when the function is defined**. A mutable default (`def f(x, seen=[])`) is shared by every call. Use `None` and create the list inside.

### Scope
Variables assigned inside a function are **local** to it. A function can read global variables, but assigning to a name inside a function creates a new local name unless you declare `global` (avoid this; pass values in and return results instead).

### Functions are values
You can pass functions as arguments (`sorted(rows, key=get_price)`), store them in dicts, and return them from other functions. A `lambda` is a small anonymous function for one expression: `lambda row: row["price"]`.

### Pure functions
A **pure** function's output depends only on its inputs and it changes nothing outside itself. Pure transformation functions are easy to test and safe to re-run, which matters a lot in data pipelines.

## analogy
A function is a recipe card: parameters are the ingredients you hand over, the body is the steps, and `return` is the dish you get back. You can cook it again any time with different ingredients.

## realWorld
Pipeline code is organised as functions like `extract_orders(since)`, `clean_customer(record)`, `load_table(df, name)`. Small pure functions can be unit-tested with pytest, reused across jobs, and called from orchestrators like Airflow or Dagster.

## takeaways
- `return` gives back a value; no `return` means `None`.
- Use keyword arguments for clarity (`load(df, table="orders", mode="append")`).
- Never use a mutable object (list, dict) as a default; use `None`.
- `*args` collects extra positional arguments, `**kwargs` extra keyword arguments.
- Prefer small pure functions: input in, output out, no hidden side effects.

## example: Defining and calling a function
```python
def order_total(quantity, unit_price, discount=0.0):
    """Return the line total after an optional discount (0.1 = 10%)."""
    return round(quantity * unit_price * (1 - discount), 2)

print(order_total(2, 24.99))
print(order_total(2, 24.99, discount=0.1))
print(order_total(unit_price=12.5, quantity=10))
print(order_total.__doc__)
```
Keyword arguments can be given in any order. The docstring is stored on the function.

## example: Returning several values
```python
def min_max_avg(values):
    return min(values), max(values), sum(values) / len(values)

prices = [24.99, 89.50, 39.00, 279.99, 32.00]
low, high, avg = min_max_avg(prices)
print(low, high, round(avg, 2))
print(min_max_avg([1, 2, 3]))
```
`return a, b, c` returns a tuple, which you can unpack straight into variables.

## example: *args and **kwargs
```python
def log(message, *values, level="INFO", **context):
    extra = " ".join(f"{k}={v}" for k, v in context.items())
    print(f"[{level}] {message}", *values, extra)

log("loaded rows", 120)
log("table done", "orders", 20, level="DEBUG", run_id=7, source="shop")

params = {"level": "WARN", "table": "customers"}
log("missing emails", 1, **params)
```
`*values` collects the extra positional arguments into a tuple, and `**context` collects unknown keyword arguments into a dict. `**params` unpacks a dict into keyword arguments.

## example: The mutable default trap
```python
def add_bad(item, bucket=[]):
    bucket.append(item)
    return bucket

print(add_bad("a"))
print(add_bad("b"))

def add_good(item, bucket=None):
    if bucket is None:
        bucket = []
    bucket.append(item)
    return bucket

print(add_good("a"))
print(add_good("b"))
```
The default list in `add_bad` is created once, so the second call still contains `"a"`. The `None` pattern creates a fresh list on each call.

## example: Functions as arguments
```python
products = [{"name": "Mouse", "price": 24.99}, {"name": "Desk", "price": 449.0}, {"name": "Pen", "price": 8.99}]

def by_price(p):
    return p["price"]

print([p["name"] for p in sorted(products, key=by_price)])
print(max(products, key=lambda p: p["price"])["name"])

cleaners = {"upper": str.upper, "strip": str.strip}
print(cleaners["upper"]("london"), repr(cleaners["strip"]("  x  ")))
```
`key=` takes any function. Storing functions in a dict lets you pick a transformation by name, which is how configurable pipelines often work.

## example: Local scope
```python
rate = 0.2

def add_tax(amount):
    tax = amount * rate      # reads the global 'rate'
    return amount + tax

print(add_tax(100))
try:
    print(tax)
except NameError as e:
    print("NameError:", e)
```
`tax` only exists inside the function while it runs. Reading the global `rate` works, but passing it as a parameter would make the function easier to test.

## challenge: easy
Write a function `celsius_to_f(c)` that returns the temperature in Fahrenheit (`c * 9 / 5 + 32`).

### starter
```python
def celsius_to_f(c):
    ...
```

### hint
`return c * 9 / 5 + 32`

### solution
```python
def celsius_to_f(c):
    return c * 9 / 5 + 32
```

### check
```python
print(celsius_to_f(0), celsius_to_f(100), celsius_to_f(-40))
```

### explain
-40 is the same in both scales, which is a handy test value.

## challenge: medium
Write `clean_name(name, title_case=True)` that strips surrounding spaces, collapses any run of inner whitespace to a single space, and (only if `title_case` is true) converts the result to title case.

### starter
```python
def clean_name(name, title_case=True):
    ...
```

### hint
`" ".join(name.split())` collapses whitespace. Then `.title()` if requested.

### solution
```python
def clean_name(name, title_case=True):
    result = " ".join(name.split())
    if title_case:
        result = result.title()
    return result
```

### check
```python
print(repr(clean_name("  grace    kim ")))
print(repr(clean_name("  grace    kim ", title_case=False)))
print(repr(clean_name("MATEO\trossi")))
```

### explain
`split()` with no arguments splits on any whitespace (spaces, tabs, newlines) and drops empty pieces, so joining with one space normalises it.

## challenge: hard
Write `summarize(*amounts, currency="USD")` that returns a dict with keys `count`, `total` (rounded to 2 decimals) and `currency`. With no amounts, `total` must be `0`.

### starter
```python
def summarize(*amounts, currency="USD"):
    ...
```

### hint
`amounts` is a tuple. `sum(())` is `0`. Return `{"count": len(amounts), "total": round(sum(amounts), 2), "currency": currency}`.

### solution
```python
def summarize(*amounts, currency="USD"):
    return {"count": len(amounts), "total": round(sum(amounts), 2), "currency": currency}
```

### check
```python
print(summarize(24.99, 12.5, 12.5))
print(summarize(currency="EUR"))
print(summarize(*[1.111, 2.222]))
```

### explain
Because `currency` comes after `*amounts`, it can only be passed by keyword, so `summarize(10, "EUR")` would treat `"EUR"` as an amount, not a currency.

## quiz
### What does a function return if it has no `return` statement?
- [ ] `0`
- [ ] `""`
- [x] `None`
- [ ] It raises an error
> Every function returns something; without `return` it is `None`.

### In `def f(*args, **kwargs)`, what type is `kwargs`?
- [ ] tuple
- [ ] list
- [x] dict
- [ ] set
> `**kwargs` collects extra keyword arguments into a dict; `*args` is a tuple.

### Why is `def f(x, items=[])` risky?
- [ ] Lists cannot be defaults
- [x] The same list is reused across all calls
- [ ] It is a syntax error
- [ ] `items` will always be empty
> Defaults are evaluated once at definition time, so mutations persist between calls.

### What is a pure function?
- [ ] A function with no parameters
- [ ] A function written as a lambda
- [x] A function whose result depends only on its inputs and has no side effects
- [ ] A function without a docstring
> Pure functions are predictable and easy to test.

## mistake: Printing instead of returning
A function that `print`s its result cannot be reused: the caller gets `None`. Return the value and print it where needed.

## mistake: Mutable default arguments
Use `None` as the default and create the list/dict inside the function.

## mistake: Functions that do too much
A 200-line `run_pipeline()` is impossible to test. Split it into `extract`, `transform`, `load`, each with clear inputs and outputs.

## study
- Rewrite code from earlier lessons as functions with docstrings.
- For each function you write, call it with at least three inputs, including an edge case (empty list, zero, missing value).
- Read the "Defining Functions" section of the tutorial, including keyword-only arguments.

## resources
- [Defining Functions](https://docs.python.org/3/tutorial/controlflow.html#defining-functions) — official tutorial
- [More on Defining Functions](https://docs.python.org/3/tutorial/controlflow.html#more-on-defining-functions) — defaults, keyword arguments, *args, **kwargs
