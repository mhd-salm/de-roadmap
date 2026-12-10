id: py-lists
order: 4
title: Lists & Tuples
level: beginner
icon: 📋
prereqs: py-control
keywords: list tuple append extend insert pop remove sort sorted key reverse slicing copy mutable immutable unpacking in len min max sum
summary: Store ordered collections, change them, sort them by any key, and know when to use an immutable tuple.

## explain
### Lists: ordered and mutable
```python
prices = [24.99, 89.50, 39.00]
prices.append(279.99)      # add one item at the end
prices.extend([32.0, 8.99])  # add several items
prices.insert(0, 12.5)     # insert at a position
last = prices.pop()        # remove and return the last item (pop(i) for position i)
prices.remove(39.00)       # remove the first item equal to 39.00 (ValueError if missing)
prices[0] = 13.0           # replace by index
```
Lists support the same indexing and slicing as strings, plus `len()`, `in`, `min()`, `max()`, `sum()`, `.index(x)` and `.count(x)`.

### Sorting
- `items.sort()` sorts **in place** and returns `None`.
- `sorted(items)` returns a **new** sorted list and works on any iterable.
- Both accept `reverse=True` and `key=` (a function that computes what to sort by): `sorted(products, key=lambda p: p[1])` sorts pairs by their second element.
- Python's sort is **stable**: items with equal keys keep their original order, so you can sort by a secondary key first and then by the main key.

### Tuples: ordered and immutable
```python
point = (51.5, -0.12)
row = ("Alice", "London", 3)
name, city, orders = row     # unpacking
single = (42,)               # a one-item tuple needs the comma
```
Use tuples for fixed records (a row, coordinates, a pair returned from a function). They cannot be changed after creation, they are slightly faster and lighter, and they can be dictionary keys or set members (lists cannot).

### Unpacking
`first, *rest = [1, 2, 3, 4]` gives `first = 1`, `rest = [2, 3, 4]`. `a, b = b, a` swaps two variables.

### References and copies
`b = a` does **not** copy a list; both names point to the same list. Copy with `a.copy()`, `list(a)` or `a[:]`. These are **shallow** copies: nested lists inside are still shared (use `copy.deepcopy` for nested structures).

## analogy
A list is a whiteboard of items you can erase and rewrite; a tuple is a printed receipt: fixed once issued.

## realWorld
Batches of records, lists of file paths to process, column names, and rows returned by database drivers (usually tuples) are everyday lists and tuples. Sorting by a key (latest file first, biggest table first) and unpacking database rows (`order_id, total = row`) are constant tasks.

## takeaways
- `list.sort()` changes the list and returns `None`; `sorted()` returns a new list.
- `key=` lets you sort by anything; sorting is stable.
- Tuples are immutable records and can be dict keys; lists cannot.
- `b = a` shares the same list; use `.copy()` to copy.
- Unpacking (`a, b = pair`, `first, *rest = items`) makes code clearer.

## example: Building and changing a list
```python
cart = ["Mouse", "Notebook Pack"]
cart.append("Coffee Mug")
cart.extend(["Desk Lamp", "Gel Pens (10)"])
cart.insert(1, "Keyboard")
print(cart)
removed = cart.pop()
cart.remove("Notebook Pack")
print(removed, cart)
print(len(cart), "Mouse" in cart, cart.index("Coffee Mug"))
```
`append` adds one item; `extend` adds each item of another list. `pop()` returns what it removed.

## example: sort vs sorted, with key
```python
products = [("Mouse", 24.99), ("Monitor", 279.99), ("Pen", 8.99), ("Chair", 199.0)]
by_price = sorted(products, key=lambda p: p[1])
print(by_price)
print(sorted(products, key=lambda p: p[1], reverse=True)[:2])
result = products.sort()
print(result, products[0])
```
`sorted` leaves `products` unchanged and returns a new list. `products.sort()` sorts in place and returns `None`; after it, the list is sorted alphabetically by name because tuples compare item by item.

## example: Stable multi-key sorting
```python
orders = [("Bob", "2024-02-01"), ("Alice", "2024-03-05"), ("Bob", "2024-01-12"), ("Alice", "2024-01-05")]
by_customer_then_date = sorted(orders, key=lambda o: (o[0], o[1]))
print(by_customer_then_date)
latest_first = sorted(orders, key=lambda o: o[1], reverse=True)
print(latest_first[0])
```
A tuple as the key sorts by the first item, then the second. ISO dates (`YYYY-MM-DD`) sort correctly as strings.

## example: Tuples and unpacking
```python
row = (7, "Grace", "Kim", "Seoul")
customer_id, first, last, city = row
print(customer_id, first, city)

first_item, *middle, last_item = [10, 20, 30, 40, 50]
print(first_item, middle, last_item)

a, b = 1, 2
a, b = b, a
print(a, b)

location = {("Seoul", "KR"): 1, ("Tokyo", "JP"): 2}
print(location[("Tokyo", "JP")])
```
Tuples work as dictionary keys because they are immutable. The starred name collects "everything else" into a list.

## example: Shared references vs copies
```python
a = [1, 2, 3]
b = a
c = a.copy()
a.append(4)
print(a, b, c)
print(b is a, c is a)

nested = [[1, 2], [3, 4]]
shallow = nested.copy()
nested[0].append(99)
print(shallow)
```
`b` is just another name for `a`, so it sees the change. `c` is a real copy. The last line shows that a shallow copy still shares the inner lists.

## challenge: easy
Create `top3`, a list of the three highest prices in `prices`, from highest to lowest. Do not change `prices`.

### starter
```python
prices = [24.99, 89.50, 39.00, 279.99, 32.00, 199.00, 449.00]
```

### hint
`sorted(prices, reverse=True)[:3]`

### solution
```python
prices = [24.99, 89.50, 39.00, 279.99, 32.00, 199.00, 449.00]
top3 = sorted(prices, reverse=True)[:3]
```

### check
```python
print(top3)
print(prices[0])
```

### explain
`sorted` returns a new list, so `prices` keeps its original order (the checker prints its first item to make sure).

## challenge: medium
Sort the `employees` list (name, department, salary) by **department alphabetically**, and within each department by **salary from highest to lowest**. Store the result in `ordered`.

### starter
```python
employees = [("Tom", "Engineering", 120000), ("Sofia", "Sales", 90000), ("Aisha", "Engineering", 125000), ("Noah", "Sales", 85000), ("Mia", "Support", 70000)]
```

### hint
Use a key tuple with a negative salary: `key=lambda e: (e[1], -e[2])`.

### solution
```python
employees = [("Tom", "Engineering", 120000), ("Sofia", "Sales", 90000), ("Aisha", "Engineering", 125000), ("Noah", "Sales", 85000), ("Mia", "Support", 70000)]
ordered = sorted(employees, key=lambda e: (e[1], -e[2]))
```

### check
```python
for e in ordered:
    print(e)
```

### explain
Negating a number reverses its order inside an otherwise ascending sort. An alternative is two stable sorts: first by salary descending, then by department.

## challenge: medium
`row` is a database row. Use unpacking to create `order_id`, `customer_id` and `items`, where `items` is a **list** of everything after the first two values.

### starter
```python
row = (6, 5, "Coffee Mug", "Noise-Cancelling Headphones")
```

### hint
`order_id, customer_id, *items = row`

### solution
```python
row = (6, 5, "Coffee Mug", "Noise-Cancelling Headphones")
order_id, customer_id, *items = row
```

### check
```python
print(order_id, customer_id, items, type(items).__name__)
```

### explain
Starred unpacking always produces a list, even when unpacking a tuple.

## quiz
### What does `x = [3, 1, 2].sort()` set `x` to?
- [ ] `[1, 2, 3]`
- [x] `None`
- [ ] `[3, 1, 2]`
- [ ] An error
> `list.sort()` sorts in place and returns `None`. Use `sorted()` to get a new list.

### Which of these can be a dictionary key?
- [ ] `[1, 2]`
- [x] `(1, 2)`
- [ ] `{1, 2}`
- [ ] `{"a": 1}`
> Keys must be hashable (immutable). Tuples of immutable values are.

### After `a = [1]; b = a; b.append(2)`, what is `a`?
- [ ] `[1]`
- [x] `[1, 2]`
- [ ] `[2]`
- [ ] An error
> `b` and `a` refer to the same list object.

### How do you write a tuple containing only the number 5?
- [ ] `(5)`
- [x] `(5,)`
- [ ] `tuple(5)`
- [ ] `[5]`
> The comma makes the tuple; `(5)` is just the number 5 in parentheses.

## mistake: Assigning the result of .sort()
`items = items.sort()` sets `items` to `None`. Either call `items.sort()` alone or use `items = sorted(items)`.

## mistake: Modifying a list while looping over it
Removing items from a list inside `for x in items:` skips elements. Build a new list instead (e.g. with a comprehension, next lessons) or loop over a copy.

## mistake: Using a list as a default argument
`def add(item, bucket=[])` reuses the same list across calls. Use `bucket=None` and create the list inside the function (see the Functions lesson).

## study
- Practise the list methods on a shopping cart: add, insert, remove, pop, sort.
- Sort the sample `products` data by category, then by price descending.
- Draw boxes and arrows for `b = a` vs `b = a.copy()` until it feels obvious.

## resources
- [Data Structures: More on Lists](https://docs.python.org/3/tutorial/datastructures.html) — official tutorial
- [Sorting Techniques](https://docs.python.org/3/howto/sorting.html) — official HOWTO on key functions and stability
