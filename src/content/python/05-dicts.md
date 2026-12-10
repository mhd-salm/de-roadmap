id: py-dicts
order: 5
title: Dictionaries & Sets
level: beginner
icon: 🗂
prereqs: py-lists
keywords: dict dictionary keys values items get setdefault update pop in set union intersection difference dedupe lookup counting grouping nested json
summary: Look things up by key, count and group records, remove duplicates and compare collections with sets.

## explain
### Dictionaries map keys to values
```python
customer = {"id": 1, "name": "Alice", "city": "New York"}
customer["name"]               # 'Alice'
customer["email"] = "a@x.com"  # add or replace a key
customer.get("phone")          # None instead of KeyError
customer.get("phone", "n/a")   # with a default
"city" in customer             # True (checks keys)
del customer["city"]           # remove (KeyError if missing); .pop(key, default) is safer
```
Keys must be **hashable** (str, int, tuple…) and unique; values can be anything, including lists and other dicts. Since Python 3.7, dicts keep **insertion order**.

### Looping
```python
for key in d:                 # keys
for value in d.values():
for key, value in d.items():  # the most common form
```

### Useful methods
| Method | Purpose |
|---|---|
| `d.get(k, default)` | Read without risking `KeyError` |
| `d.setdefault(k, default)` | Return `d[k]`, inserting `default` first if missing |
| `d.update(other)`, or `{**d, **other}` | Merge (the right side wins on conflicts) |
| `d.pop(k, default)` | Remove and return |
| `dict(zip(keys, values))` | Build from two lists |

### Counting and grouping
Two patterns you will write constantly:
```python
counts = {}
for s in statuses:
    counts[s] = counts.get(s, 0) + 1        # counting

groups = {}
for name, dept in people:
    groups.setdefault(dept, []).append(name)  # grouping
```
`collections.Counter` and `collections.defaultdict` do the same more neatly (see the Standard Library lesson).

### Sets: unique items, fast membership
```python
seen = {"alice@x.com", "bob@x.com"}
seen.add("carla@x.com")
"bob@x.com" in seen        # very fast, even for millions of items
unique = set(["a", "b", "a"])  # {'a', 'b'}
```
Set operations compare collections: `a | b` (union), `a & b` (intersection), `a - b` (in a but not b), `a ^ b` (in exactly one). Sets are **unordered** and use `set()` for an empty set (`{}` is an empty dict).

### Membership speed
`x in some_list` checks items one by one (slow for big lists). `x in some_set` and `key in some_dict` use hashing and take about the same time no matter how big the collection is.

## analogy
A dictionary is a real dictionary: you jump straight to the word (key) to read its definition (value) instead of reading every page. A set is a guest list: each name appears once and checking "is this person on the list?" is instant.

## realWorld
JSON from APIs becomes nested dicts and lists in Python. Lookup tables (country code → name), deduplicating IDs, finding records that exist in the source but not the target (`source_ids - target_ids`), and counting rows per status are all dicts and sets.

## takeaways
- Use `d.get(key, default)` when a key might be missing.
- `for k, v in d.items():` is the standard way to loop.
- Count with `d[k] = d.get(k, 0) + 1`; group with `d.setdefault(k, []).append(x)`.
- Sets remove duplicates and make `in` checks fast; `-`, `&`, `|` compare collections.
- `{}` is an empty dict; an empty set is `set()`.

## example: Reading and updating a dict
```python
product = {"id": 4, "name": "27-inch Monitor", "price": 279.99, "stock": 25}
print(product["name"], product.get("color"), product.get("color", "unknown"))
product["stock"] -= 2
product["on_sale"] = True
print(product)
print(list(product.keys()))
for key, value in product.items():
    print(f"{key:>8}: {value}")
```
Reading a missing key with `[]` raises `KeyError`, but `.get` returns `None` or your default.

## example: Counting statuses
```python
statuses = ["delivered", "delivered", "cancelled", "delivered", "shipped", "delivered",
            "shipped", "delivered", "delivered", "shipped", "delivered", "pending"]
counts = {}
for s in statuses:
    counts[s] = counts.get(s, 0) + 1
print(counts)
print(max(counts, key=counts.get))
```
`max(counts, key=counts.get)` finds the key with the biggest value.

## example: Grouping records
```python
employees = [("Sarah", "Executive"), ("Michael", "Engineering"), ("Priya", "Sales"),
             ("Tom", "Engineering"), ("Sofia", "Sales"), ("Mia", "Support")]
by_dept = {}
for name, dept in employees:
    by_dept.setdefault(dept, []).append(name)
for dept, names in sorted(by_dept.items()):
    print(dept, names)
```
`setdefault` creates the empty list the first time a department is seen, then returns it for appending.

## example: Nested data like JSON
```python
order = {
    "order_id": 8,
    "customer": {"id": 7, "name": "Grace Kim", "city": "Seoul"},
    "items": [
        {"product": "Wireless Mouse", "qty": 1, "price": 24.99},
        {"product": "USB-C Hub", "qty": 2, "price": 39.00},
    ],
}
print(order["customer"]["city"])
total = 0
for item in order["items"]:
    total += item["qty"] * item["price"]
print(round(total, 2))
print(order.get("shipping", {}).get("carrier", "not shipped yet"))
```
Chaining `.get(..., {})` safely reaches into nested keys that may not exist.

## example: Comparing ID sets
```python
source_ids = {1, 2, 3, 4, 5, 6}
loaded_ids = {1, 2, 4, 7}
print("missing in target:", source_ids - loaded_ids)
print("unexpected in target:", loaded_ids - source_ids)
print("in both:", source_ids & loaded_ids)
print("all:", source_ids | loaded_ids)
emails = ["a@x.com", "b@x.com", "a@x.com"]
print(len(emails), len(set(emails)))
```
This is a real reconciliation check between a source system and a warehouse table. (Small integer sets often print in order, but do not rely on sets being ordered.)

## challenge: easy
Create a dict named `stock` from the two lists, mapping each product name to its quantity.

### starter
```python
names = ["Mouse", "Keyboard", "USB-C Hub"]
quantities = [150, 60, 0]
```

### hint
`dict(zip(names, quantities))`

### solution
```python
names = ["Mouse", "Keyboard", "USB-C Hub"]
quantities = [150, 60, 0]
stock = dict(zip(names, quantities))
```

### check
```python
print(stock)
```

### explain
`zip` makes (name, quantity) pairs, and `dict()` turns pairs into key/value entries.

## challenge: medium
Count how many orders each customer placed. Create `orders_per_customer`, a dict mapping `customer_id` → number of orders, for the list of customer IDs below (one entry per order).

### starter
```python
order_customers = [1, 2, 1, 3, 4, 5, 6, 7, 2, 8, 9, 10, 11, 12, 1, 14, 5, 3, 7, 2]
```

### hint
Start with `{}` and use `d[c] = d.get(c, 0) + 1`.

### solution
```python
order_customers = [1, 2, 1, 3, 4, 5, 6, 7, 2, 8, 9, 10, 11, 12, 1, 14, 5, 3, 7, 2]
orders_per_customer = {}
for c in order_customers:
    orders_per_customer[c] = orders_per_customer.get(c, 0) + 1
```

### check
```python
print(sorted(orders_per_customer.items()))
```

### explain
Customers 1 and 2 each placed 3 orders. The checker sorts the items so the order of insertion does not matter.

## challenge: medium
Create `never_ordered`, a **sorted list** of the customer IDs in `all_customers` that do not appear in `order_customers`.

### starter
```python
all_customers = list(range(1, 16))
order_customers = [1, 2, 1, 3, 4, 5, 6, 7, 2, 8, 9, 10, 11, 12, 1, 14, 5, 3, 7, 2]
```

### hint
Set difference: `set(all_customers) - set(order_customers)`, then `sorted(...)`.

### solution
```python
all_customers = list(range(1, 16))
order_customers = [1, 2, 1, 3, 4, 5, 6, 7, 2, 8, 9, 10, 11, 12, 1, 14, 5, 3, 7, 2]
never_ordered = sorted(set(all_customers) - set(order_customers))
```

### check
```python
print(never_ordered)
```

### explain
This is the Python version of a SQL anti-join (`LEFT JOIN … WHERE o.id IS NULL`). Customers 13 and 15 never ordered.

## quiz
### What does `d.get("x")` return when `"x"` is not a key?
- [ ] It raises `KeyError`
- [x] `None`
- [ ] `""`
- [ ] `False`
> `.get` returns `None` (or the default you pass) instead of raising.

### What is `type({})`?
- [ ] `set`
- [x] `dict`
- [ ] `list`
- [ ] `tuple`
> `{}` is an empty dict. Use `set()` for an empty set.

### `{1, 2, 3} & {2, 3, 4}` is…
- [ ] `{1, 2, 3, 4}`
- [x] `{2, 3}`
- [ ] `{1, 4}`
- [ ] `{1}`
> `&` is intersection: items in both sets.

### Why is `x in my_set` faster than `x in my_list` for big collections?
- [ ] Sets are sorted
- [x] Sets use hashing to jump straight to where the item would be
- [ ] Lists cannot contain numbers
- [ ] It is not faster
> Hash-based lookups take roughly constant time; lists are scanned item by item.

## mistake: KeyError on missing keys
API records often lack optional fields. Use `record.get("field")` or check `if "field" in record` before reading with `[]`.

## mistake: Expecting sets to keep order
Sets are unordered. If you need unique values in their original order, use `list(dict.fromkeys(items))`.

## mistake: Mutating a dict while iterating over it
Adding or deleting keys inside `for k in d:` raises `RuntimeError`. Loop over `list(d)` or build a new dict.

## study
- Rebuild the counting and grouping patterns from memory until you can write them without thinking.
- Load a JSON response from any public API (or the nested example) and practise reaching values safely.
- Use sets to compare two lists of IDs you make up: missing, extra, common.

## resources
- [Dictionaries (tutorial)](https://docs.python.org/3/tutorial/datastructures.html#dictionaries) — official
- [Mapping Types: dict](https://docs.python.org/3/library/stdtypes.html#mapping-types-dict) — reference
- [Set Types](https://docs.python.org/3/library/stdtypes.html#set-types-set-frozenset) — reference
