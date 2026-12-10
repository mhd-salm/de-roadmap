id: py-comprehensions
order: 7
title: Comprehensions, Iterators & Generators
level: beginner
icon: ⚡
prereqs: py-functions
keywords: list comprehension dict comprehension set comprehension generator expression yield iterator lazy memory any all sum map filter
summary: Transform and filter collections in one readable line, and process huge data lazily with generators.

## explain
### List comprehensions
```python
squares = [n * n for n in range(5)]                 # [0, 1, 4, 9, 16]
big = [p for p in prices if p > 100]                 # filter
labels = ["high" if p > 100 else "low" for p in prices]  # transform with if/else
```
The pattern is `[expression for item in iterable if condition]`. Note the two different `if`s: a **filter** goes at the end; a **choice** (`a if cond else b`) goes at the start.

### Dict and set comprehensions
```python
price_by_name = {p["name"]: p["price"] for p in products}
countries = {c["country"] for c in customers}        # unique values
```

### Nested loops
`[(c, s) for c in colors for s in sizes]` reads left to right like nested `for` loops. Keep comprehensions short; if it needs more than one line of logic, write a normal loop.

### Iterators and laziness
Anything you can loop over is **iterable**. An **iterator** produces items one at a time when asked (`next(it)`), remembers where it is, and is used up after one pass. Files, `zip`, `map` and `enumerate` are iterators, and `range` is a lazy sequence: none of them builds a full list in memory.

### Generators
A **generator expression** looks like a list comprehension with parentheses and is lazy:
```python
total = sum(q * p for q, p in lines)   # no intermediate list is built
```
A **generator function** uses `yield` instead of `return`. Each `yield` hands out one value and pauses the function until the next value is requested:
```python
def read_batches(rows, size):
    for i in range(0, len(rows), size):
        yield rows[i:i + size]
```
Generators let you process files and API results far larger than memory, one record or one batch at a time.

### any() and all()
`any(x > 100 for x in prices)` stops at the first match; `all(...)` stops at the first failure. Both are perfect for validation checks.

## analogy
A list comprehension cooks the whole pot at once. A generator is a chef who makes one plate each time a waiter asks: you never need a pot big enough for every plate.

## realWorld
Comprehensions are everywhere in cleaning code (`[clean(r) for r in rows if r["id"]]`). Generators are how you stream a 50 GB file line by line, read an API page by page, or load a database in batches of 10,000 rows without running out of memory.

## takeaways
- `[expr for x in items if cond]`: filter at the end, `a if c else b` at the start.
- Dict/set comprehensions build lookups and unique sets in one line.
- Generators (`(…)` or `yield`) are lazy: they produce values on demand and save memory.
- An iterator/generator can be consumed only **once**.
- Prefer a normal loop when a comprehension gets hard to read.

## example: Transform and filter
```python
prices = [24.99, 89.50, 39.00, 279.99, 32.00, 199.00, 449.00, 12.50]
print([round(p * 1.2, 2) for p in prices if p < 40])
print(["premium" if p >= 199 else "standard" for p in prices])
print(sum(1 for p in prices if p > 100))
```
The first line filters and transforms; the second chooses a label for every item; the third counts matches using a generator expression.

## example: Dict and set comprehensions
```python
products = [("Mouse", "Electronics", 24.99), ("Lamp", "Home", 32.0), ("Mug", "Home", 14.0), ("Hub", "Electronics", 39.0)]
price_by_name = {name: price for name, _, price in products}
categories = {cat for _, cat, _ in products}
expensive = {name: price for name, price in price_by_name.items() if price > 30}
print(price_by_name)
print(sorted(categories))
print(expensive)
```
`_` is a conventional name for a value you do not need.

## example: Flattening nested lists
```python
orders = [["Mouse", "Notebook Pack"], ["Keyboard"], [], ["Hub", "Monitor"]]
items = [item for order in orders for item in order]
print(items)
pairs = [(size, color) for size in ["S", "M"] for color in ["red", "blue"]]
print(pairs)
```
Read the `for` clauses left to right, as if they were nested loops.

## example: Generators are lazy and single-use
```python
def numbers():
    print("start")
    for n in range(3):
        print("yielding", n)
        yield n
    print("done")

gen = numbers()
print("created generator")
print(next(gen))
print(list(gen))
print(list(gen))
```
Nothing runs until the first `next()`. `list(gen)` consumes the rest, and the second `list(gen)` is empty because the generator is used up.

## example: Processing in batches
```python
def batches(rows, size):
    for i in range(0, len(rows), size):
        yield rows[i:i + size]

order_ids = list(range(1, 21))
for batch in batches(order_ids, 8):
    print(len(batch), batch)
```
This is the shape of a bulk loader: send rows to the database 8 (or 10,000) at a time instead of all at once or one by one.

## example: Memory: list vs generator
```python
import sys
as_list = [n * 2 for n in range(100_000)]
as_gen = (n * 2 for n in range(100_000))
print(sys.getsizeof(as_list) > 100_000, sys.getsizeof(as_gen) < 1_000)
print(sum(as_gen) == sum(as_list))
```
The list holds 100,000 references; the generator object stays tiny no matter how many items it will produce. (`getsizeof` exact values vary by Python version, so we only compare sizes.)

## example: any() and all() for validation
```python
rows = [{"id": 1, "email": "a@x.com"}, {"id": 2, "email": ""}, {"id": 3, "email": "c@x.com"}]
print(all(r["id"] > 0 for r in rows))
print(any(not r["email"] for r in rows))
print([r["id"] for r in rows if not r["email"]])
```
These read almost like English: "all ids are positive", "any email is missing".

## challenge: easy
Create `emails`, a list of the lower-cased emails from `customers`, **skipping** customers whose email is empty.

### starter
```python
customers = [{"name": "Alice", "email": "Alice@Example.com"}, {"name": "Farid", "email": ""}, {"name": "Grace", "email": "GRACE@example.com"}]
```

### hint
`[c["email"].lower() for c in customers if c["email"]]`

### solution
```python
customers = [{"name": "Alice", "email": "Alice@Example.com"}, {"name": "Farid", "email": ""}, {"name": "Grace", "email": "GRACE@example.com"}]
emails = [c["email"].lower() for c in customers if c["email"]]
```

### check
```python
print(emails)
```

### explain
An empty string is falsy, so `if c["email"]` filters it out.

## challenge: medium
Build `stock_status`, a dict mapping each product name to `"out"` if its stock is 0, `"low"` if it is below 20, and `"ok"` otherwise. Use a dict comprehension (you may write a small helper function).

### starter
```python
stock = {"Mouse": 150, "USB-C Hub": 0, "Standing Desk": 8, "Office Chair": 15, "Plant Pot": 0, "Lamp": 80}
```

### hint
Write `def status(q): ...` returning the label, then `{name: status(q) for name, q in stock.items()}`.

### solution
```python
stock = {"Mouse": 150, "USB-C Hub": 0, "Standing Desk": 8, "Office Chair": 15, "Plant Pot": 0, "Lamp": 80}

def status(q):
    if q == 0:
        return "out"
    if q < 20:
        return "low"
    return "ok"

stock_status = {name: status(q) for name, q in stock.items()}
```

### check
```python
print(stock_status)
```

### explain
A helper function keeps the comprehension readable. A nested conditional expression (`"out" if q == 0 else "low" if q < 20 else "ok"`) also works, but is harder to read.

## challenge: hard
Write a generator function `running_total(amounts)` that yields the cumulative sum after each amount (rounded to 2 decimals). For `[10, 5.5, 4.5]` it yields `10, 15.5, 20.0`.

### starter
```python
def running_total(amounts):
    ...
```

### hint
Keep a `total = 0` variable; in the loop add each amount and `yield round(total, 2)`.

### solution
```python
def running_total(amounts):
    total = 0
    for a in amounts:
        total += a
        yield round(total, 2)
```

### check
```python
gen = running_total([10, 5.5, 4.5])
print(type(gen).__name__)
print(list(gen))
print(list(running_total([24.99, 12.5, 12.5, 0.01])))
```

### explain
The checker confirms it is a real generator (`type(gen).__name__ == "generator"`). A running total is the Python version of SQL's `SUM(...) OVER (ORDER BY ...)`.

## quiz
### Where does a filtering `if` go in a list comprehension?
- [ ] Before the `for`
- [x] After the `for … in …` part
- [ ] Inside the expression
- [ ] Comprehensions cannot filter
> `[x for x in items if x > 0]`. A conditional *expression* `a if c else b` goes before the `for`.

### What is `(x * 2 for x in range(3))`?
- [ ] A tuple
- [ ] A list
- [x] A generator
- [ ] A syntax error
> Parentheses around a comprehension create a lazy generator expression.

### What happens when you loop over the same generator twice?
- [ ] It restarts automatically
- [x] The second loop gets nothing
- [ ] It raises an error
- [ ] It returns the same values again
> Generators are single-use iterators.

### What does `yield` do?
- [ ] Ends the function like `return`
- [x] Produces a value and pauses the function until the next value is requested
- [ ] Prints a value
- [ ] Imports a module
> A function containing `yield` returns a generator when called.

## mistake: Reusing an exhausted iterator
`rows = map(clean, raw)` can be looped over once. If you need the data twice, convert it with `list(...)` first.

## mistake: Unreadable comprehensions
Three nested `for`s and two conditions on one line help nobody. Use a loop with clear variable names.

## mistake: Building a list just to sum it
`sum([x for x in big])` builds a whole list first. `sum(x for x in big)` does not.

## study
- Convert every `for` + `append` loop from earlier lessons into a comprehension, then decide which version reads better.
- Write a generator that yields lines from a multi-line string one at a time and counts them.
- Read about generators in the official tutorial.

## resources
- [List Comprehensions](https://docs.python.org/3/tutorial/datastructures.html#list-comprehensions) — official tutorial
- [Generators](https://docs.python.org/3/tutorial/classes.html#generators) — official tutorial
- [Functional Programming HOWTO](https://docs.python.org/3/howto/functional.html) — iterators, generators, itertools
