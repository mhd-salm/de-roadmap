id: py-control
order: 3
title: Control Flow: if, for, while
level: beginner
icon: 🔀
prereqs: py-strings
keywords: if elif else for while range break continue truthy falsy enumerate zip match case loop indentation
summary: Make decisions and repeat work with if/elif/else, for and while loops, range, enumerate and zip.

## explain
Python uses **indentation** (4 spaces) to group statements into blocks. A line ending with `:` starts a block; every line in it must be indented the same amount.

### if / elif / else
```python
if amount >= 500:
    tier = "large"
elif amount >= 100:     # checked only if the first condition was False
    tier = "medium"
else:
    tier = "small"
```
Only the **first** true branch runs. There is also a one-line form: `label = "paid" if paid else "unpaid"`.

### Truthiness
Any value can be used as a condition. These are **falsy**: `False`, `None`, `0`, `0.0`, `""`, `[]`, `{}`, `set()`, `()`. Everything else is **truthy**. So `if rows:` means "if the list is not empty".

### for loops iterate over anything iterable
```python
for status in ["delivered", "shipped", "pending"]:
    print(status)

for i in range(3):          # 0, 1, 2
    print(i)
```
`range(stop)`, `range(start, stop)`, `range(start, stop, step)`: the stop is excluded, just like slices.

### enumerate and zip
- `enumerate(items, start=1)` gives `(position, item)` pairs, so you never need `range(len(items))`.
- `zip(a, b)` walks several sequences **in parallel** and stops at the shortest (use `zip(a, b, strict=True)` to raise an error if lengths differ).

### while loops
`while condition:` repeats until the condition becomes false. Use it when you do not know the number of iterations in advance (e.g. "keep fetching pages until there is no next page"). Make sure something inside the loop eventually makes the condition false.

### break, continue, else
- `break` exits the loop immediately.
- `continue` skips to the next iteration.
- A loop's `else:` block runs only if the loop finished **without** `break` (useful for "searched everything and found nothing").

### match (structural pattern matching, Python 3.10+)
```python
match status:
    case "delivered" | "shipped":
        group = "fulfilled"
    case "cancelled":
        group = "lost"
    case _:
        group = "open"
```
`case _` is the catch-all. `match` can also destructure tuples and dicts, which is handy for parsing nested API records.

## analogy
A `for` loop is a conveyor belt: each item comes past once and you do something to it. `continue` waves an item through untouched; `break` stops the belt.

## realWorld
Pipelines loop over files in a folder, rows in a batch, or pages of an API (`while next_page:`). They branch on record types (`if record["type"] == "refund":`). Clear control flow with early `continue` for bad rows keeps processing code readable.

## takeaways
- Blocks are defined by indentation; be consistent (4 spaces).
- Empty containers, `0`, `""` and `None` are falsy.
- Prefer `for item in items` and `enumerate()` over index loops.
- `zip()` stops at the shortest input unless you pass `strict=True`.
- Always make sure a `while` loop can end.

## example: Classifying orders with if / elif / else
```python
amounts = [12.5, 89.5, 640.0, 230.0]
for amount in amounts:
    if amount >= 500:
        tier = "large"
    elif amount >= 100:
        tier = "medium"
    else:
        tier = "small"
    print(f"{amount:>7.2f} -> {tier}")
```
The conditions are checked top to bottom, so the order matters: checking `>= 100` first would put 640 in "medium".

## example: Truthy and falsy values
```python
values = [0, 1, "", "0", [], [0], None, 0.0, {}, {"a": 1}]
for v in values:
    print(repr(v).ljust(10), "truthy" if v else "falsy")
```
Note that `"0"` (a non-empty string) and `[0]` (a list with one item) are truthy.

## example: enumerate and zip
```python
products = ["Mouse", "Keyboard", "Hub"]
prices = [24.99, 89.50, 39.00]
for pos, (name, price) in enumerate(zip(products, prices), start=1):
    print(pos, name, price)

print(list(zip([1, 2, 3], ["a", "b"])))
```
`zip` pairs items up, and `enumerate` numbers the pairs. The last line shows that `zip` silently drops the extra item `3`.

## example: break, continue and loop else
```python
statuses = ["delivered", "shipped", "", "pending", "cancelled", "delivered"]
for i, s in enumerate(statuses):
    if not s:
        print(i, "skip empty value")
        continue
    if s == "cancelled":
        print(i, "found a cancellation, stopping")
        break
    print(i, s)

for s in ["delivered", "shipped"]:
    if s == "lost":
        break
else:
    print("no lost orders found")
```
`continue` skips the bad row; `break` stops the loop. The second loop never breaks, so its `else` block runs.

## example: A while loop over pages
```python
pages = {1: ["a", "b"], 2: ["c"], 3: []}
page = 1
collected = []
while True:
    rows = pages.get(page, [])
    if not rows:
        break
    collected.extend(rows)
    page += 1
print(collected, "pages read:", page - 1)
```
This is the shape of API pagination: keep requesting the next page until one comes back empty.

## example: match / case
```python
events = [("order", 101), ("refund", 101, 24.99), ("login",), ("order", 102)]
for event in events:
    match event:
        case ("order", order_id):
            print("new order", order_id)
        case ("refund", order_id, amount):
            print(f"refund {amount} on order {order_id}")
        case _:
            print("ignored", event)
```
Each `case` pattern checks the shape of the tuple and binds its parts to names in one step.

## challenge: easy
Create a list named `labels` with one label per value in `amounts`: `"high"` if the amount is at least 100, otherwise `"low"`. Use a `for` loop and `append`.

### starter
```python
amounts = [24.99, 279.99, 100, 8.99]
labels = []
```

### hint
Inside the loop: `if amount >= 100: labels.append("high")` … `else: labels.append("low")`.

### solution
```python
amounts = [24.99, 279.99, 100, 8.99]
labels = []
for amount in amounts:
    if amount >= 100:
        labels.append("high")
    else:
        labels.append("low")
```

### check
```python
print(labels)
```

### explain
`100` counts as high because the condition is `>=`.

## challenge: medium
`rows` contains raw quantity strings, some of them empty or not numbers. Compute `total`, the sum of all valid whole-number quantities (use `str.isdigit()` to test), and `skipped`, the number of rows you skipped.

### starter
```python
rows = ["3", "", "10", "abc", "2", " ", "5"]
total = 0
skipped = 0
```

### hint
Loop over `rows`; `if not r.isdigit(): skipped += 1; continue`; otherwise `total += int(r)`.

### solution
```python
rows = ["3", "", "10", "abc", "2", " ", "5"]
total = 0
skipped = 0
for r in rows:
    if not r.isdigit():
        skipped += 1
        continue
    total += int(r)
```

### check
```python
print(total, skipped)
```

### explain
`"".isdigit()` and `" ".isdigit()` are both `False`, so empty and blank rows are skipped too. Valid rows sum to 3 + 10 + 2 + 5 = 20.

## challenge: medium
Find the **first** product in `stock` whose quantity is 0 and store its name in `first_out`. If no product is out of stock, `first_out` must be `None`. Use a loop with `break`.

### starter
```python
stock = [("Mouse", 150), ("Keyboard", 60), ("USB-C Hub", 0), ("Plant Pot", 0)]
first_out = None
```

### hint
`for name, qty in stock:` … `if qty == 0: first_out = name; break`.

### solution
```python
stock = [("Mouse", 150), ("Keyboard", 60), ("USB-C Hub", 0), ("Plant Pot", 0)]
first_out = None
for name, qty in stock:
    if qty == 0:
        first_out = name
        break
```

### check
```python
print(first_out)
```

### explain
`break` stops at the first match, so "Plant Pot" is never reached.

## quiz
### What does `list(range(2, 8, 2))` produce?
- [ ] `[2, 4, 6, 8]`
- [x] `[2, 4, 6]`
- [ ] `[2, 3, 4, 5, 6, 7]`
- [ ] `[4, 6, 8]`
> Start 2, step 2, and the stop value 8 is excluded.

### Which of these values is truthy?
- [ ] `0`
- [ ] `""`
- [x] `"0"`
- [ ] `[]`
> `"0"` is a non-empty string, so it is truthy.

### When does a `for` loop's `else` block run?
- [ ] Always, after the loop
- [x] Only when the loop ends without `break`
- [ ] Only when the loop body never runs
- [ ] When an exception happens
> The `else` runs if no `break` happened (including when the loop had zero iterations).

### What does `zip([1, 2, 3], "ab")` produce when turned into a list?
- [x] `[(1, 'a'), (2, 'b')]`
- [ ] `[(1, 'a'), (2, 'b'), (3, None)]`
- [ ] An error because the lengths differ
- [ ] `[1, 'a', 2, 'b', 3]`
> `zip` stops at the shortest input. Use `strict=True` to get an error instead.

## mistake: Mixing tabs and spaces
Python raises `IndentationError` or `TabError` when indentation is inconsistent. Configure your editor to insert 4 spaces.

## mistake: Infinite while loops
Forgetting `page += 1` means the loop never ends. In the Lab, press **Stop** to kill a stuck program.

## mistake: Looping with range(len(...))
`for i in range(len(items)): print(items[i])` works but is harder to read. Use `for item in items` or `enumerate(items)`.

## study
- Rewrite each example from memory, then change one condition and predict the new output.
- Write FizzBuzz (1 to 30), then a version using `match`.
- Practise `enumerate` and `zip` until you never write `range(len(x))` again.

## resources
- [More Control Flow Tools](https://docs.python.org/3/tutorial/controlflow.html) — official tutorial
- [PEP 636: Structural Pattern Matching tutorial](https://peps.python.org/pep-0636/)
