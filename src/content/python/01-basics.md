id: py-basics
order: 1
title: Python Basics: Values, Variables & Types
level: beginner
icon: 🐣
keywords: variables types int float str bool none print type operators arithmetic division modulo f-string input casting
summary: Run your first Python, store values in variables, and understand numbers, text, booleans and None.

## explain
Python runs your code **top to bottom, one line at a time**. In the Python Lab (right panel), the value of the **last line** is shown automatically, and `print()` shows anything you ask it to.

### Variables are names for values
```python
city = "London"      # a str (text)
orders = 20          # an int (whole number)
price = 24.99        # a float (decimal number)
is_active = True     # a bool (True / False)
manager = None       # None means "no value"
```
A variable is a **name tag** attached to a value. `=` means "attach this name to this value" (it is not "equals" as in maths). You can re-attach a name to a different value at any time, even one of a different type: Python is **dynamically typed**.

Names use `snake_case`, are case-sensitive (`Price` ≠ `price`), and cannot start with a digit.

### The core types
| Type | Examples | Notes |
|---|---|---|
| `int` | `0`, `-7`, `1_000_000` | No size limit; `_` is only for readability |
| `float` | `3.14`, `1e6`, `0.1` | Binary floating point, so tiny rounding errors happen |
| `str` | `"hi"`, `'hi'`, `"""multi-line"""` | Text; immutable |
| `bool` | `True`, `False` | A subclass of `int`: `True + True == 2` |
| `NoneType` | `None` | "Nothing here"; compare with `is None` |

Use `type(x)` to see a value's type and `isinstance(x, int)` to test it.

### Arithmetic
| Operator | Meaning | Example | Result |
|---|---|---|---|
| `+ - *` | add, subtract, multiply | `7 * 3` | `21` |
| `/` | true division, **always a float** | `7 / 2` | `3.5` |
| `//` | floor division (rounds **down**) | `7 // 2`, `-7 // 2` | `3`, `-4` |
| `%` | remainder (modulo) | `7 % 2` | `1` |
| `**` | power | `2 ** 10` | `1024` |

Comparison operators (`== != < <= > >=`) return a bool. Combine conditions with `and`, `or`, `not`.

### Converting between types (casting)
`int("42")` → `42`, `float("3.5")` → `3.5`, `str(99)` → `"99"`, `bool(0)` → `False`. Converting bad input raises an error: `int("4.5")` and `int("abc")` both fail with `ValueError`. Data you read from files and APIs often arrives as **text**, so casting is something you do all the time as a data engineer.

### f-strings: the best way to build text
```python
name, total = "Alice", 1234.5
print(f"{name} spent ${total:,.2f}")   # Alice spent $1,234.50
```
Inside `{}` you can put any expression, plus a format after `:` (`,.2f` = thousands separator, 2 decimals; `>8` = right-align in 8 characters; `%` = percentage).

## analogy
Variables are **sticky labels**, not boxes. `a = [1, 2]` sticks the label `a` on a list; `b = a` sticks a second label on the **same** list. This matters later when you change lists and dictionaries.

## realWorld
Every pipeline starts by turning raw text into typed values: `"2024-01-05"` into a date, `"24.99"` into a number, an empty string into `None`. Mixing up `int`/`float`/`str` is behind many real bugs, such as `"10" + "5"` giving `"105"` instead of `15`, or an ID like `"007"` losing its zeros when cast to `int`.

## takeaways
- `=` attaches a name to a value; names can be re-attached to anything.
- `/` always returns a float; `//` rounds **down** (towards minus infinity).
- Floats are approximate: `0.1 + 0.2 == 0.3` is `False`. Use `round()`, `math.isclose()` or `decimal.Decimal` for money.
- Check for missing values with `x is None`, not `x == None`.
- f-strings (`f"{value:,.2f}"`) are the clearest way to format output.

## example: Your first variables
```python
customer = "Alice"
orders = 3
avg_order = 120.5
print(customer, "placed", orders, "orders")
print(type(customer), type(orders), type(avg_order))
orders * avg_order
```
`print()` separates its arguments with spaces. The last line is a bare expression, so the Lab shows its value: `361.5`.

## example: Division, floor division and remainder
```python
items = 17
box_size = 5
print(items / box_size)    # true division
print(items // box_size)   # full boxes
print(items % box_size)    # left over
print(-7 // 2)             # floor rounds DOWN, so -4, not -3
print(divmod(items, box_size))
```
`divmod(a, b)` returns both `a // b` and `a % b` as a pair. Floor division always rounds towards minus infinity, which surprises people with negative numbers.

## example: Float surprises
```python
print(0.1 + 0.2)
print(0.1 + 0.2 == 0.3)
print(round(0.1 + 0.2, 2) == 0.3)

import math
print(math.isclose(0.1 + 0.2, 0.3))

from decimal import Decimal
print(Decimal("0.10") + Decimal("0.20"))
```
Floats are stored in binary, and 0.1 has no exact binary form. For money, store integers (cents) or use `Decimal` built **from strings**.

## example: Casting text from a file
```python
raw_qty = "3"
raw_price = "24.99"
print(raw_qty + raw_qty)                 # text joins: "33"
print(int(raw_qty) * float(raw_price))   # numbers multiply
print(str(42) + " items")
print(int(float("4.0")))                 # "4.0" -> 4.0 -> 4
print(bool(""), bool("no"), bool(0), bool(0.0001))
```
Values from CSV files and APIs are often strings. `bool()` of a string is `True` for **any** non-empty string, even `"no"` or `"False"`, so never use `bool()` to parse yes/no text.

## example: f-string formatting
```python
product = "Standing Desk"
price = 449
stock_ratio = 0.0533
print(f"{product} costs ${price:,.2f}")
print(f"[{product:<15}] [{price:>8}]")
print(f"Stock left: {stock_ratio:.1%}")
print(f"{price * 3 = }")
```
`:<15` left-aligns in 15 characters, `:>8` right-aligns, `.1%` multiplies by 100 and adds `%`. The `=` form (`{expr = }`) prints the expression and its value, which is handy for debugging.

## challenge: easy
An order has `quantity = 4` and `unit_price = 14.00`. Create a variable named `total` holding the quantity times the unit price, and then **print** exactly:

`Total: 56.00`

(use an f-string with 2 decimals).

### starter
```python
quantity = 4
unit_price = 14.00
```

### hint
`total = quantity * unit_price`, then `print(f"Total: {total:.2f}")`.

### solution
```python
quantity = 4
unit_price = 14.00
total = quantity * unit_price
print(f"Total: {total:.2f}")
```

### explain
The `:.2f` format always shows exactly two decimals, so `56.0` prints as `56.00`.

## challenge: easy
You have `items = 47` and each box holds `6`. Create two variables: `full_boxes` (how many boxes are completely filled) and `left_over` (how many items do not fit in a full box).

### starter
```python
items = 47
```

### hint
Use floor division `//` and the remainder operator `%`.

### solution
```python
items = 47
full_boxes = items // 6
left_over = items % 6
```

### check
```python
print(full_boxes, left_over)
```

### explain
47 // 6 is 7 (7 × 6 = 42), and 47 % 6 is 5.

## challenge: medium
These values came from a CSV file, so they are all text: `qty = "3"`, `price = "12.50"`, `discount = "0.1"`. Create a variable `final` holding the total after discount, as a float: quantity × price × (1 − discount), **rounded to 2 decimals** with `round()`.

### starter
```python
qty = "3"
price = "12.50"
discount = "0.1"
```

### hint
Convert each one: `int(qty)`, `float(price)`, `float(discount)`, then `round(..., 2)`.

### solution
```python
qty = "3"
price = "12.50"
discount = "0.1"
final = round(int(qty) * float(price) * (1 - float(discount)), 2)
```

### check
```python
print(type(final).__name__, final)
```

### explain
3 × 12.5 × 0.9 = 33.75. Without casting, `"3" * "12.50"` would raise a `TypeError`.

## quiz
### What does `7 / 2` evaluate to in Python 3?
- [ ] `3`
- [x] `3.5`
- [ ] `4`
- [ ] `3.0`
> `/` is true division and always returns a float. Use `//` for floor division (`7 // 2 == 3`).

### What is `-7 // 2`?
- [ ] `-3`
- [x] `-4`
- [ ] `-3.5`
- [ ] `3`
> Floor division rounds **down** towards minus infinity, so -3.5 becomes -4.

### What is `bool("False")`?
- [x] `True`
- [ ] `False`
- [ ] It raises an error
- [ ] `None`
> Any non-empty string is truthy. Only `""` is falsy among strings.

### How should you test whether `x` has no value?
- [ ] `x == None`
- [x] `x is None`
- [ ] `x = None`
- [ ] `not x`
> `is None` checks identity with the single `None` object. `not x` is also true for `0`, `""` and `[]`, which are real values.

## mistake: Adding text that looks like numbers
`"10" + "5"` is `"105"`, not `15`. Values read from files, user input and many APIs are strings. Cast with `int()` / `float()` before doing maths.

## mistake: Comparing floats with ==
`0.1 + 0.2 == 0.3` is `False`. Compare with `math.isclose(a, b)` or round both sides, and use integer cents or `Decimal` for money.

## mistake: Using `bool()` to parse yes/no text
`bool("no")` is `True`. Parse explicitly: `value.strip().lower() in {"yes", "true", "1"}`.

## study
- Type every example into the Lab yourself instead of copy-pasting; typos teach you error messages.
- Predict each output before running. Be especially careful with `/`, `//`, `%` and negative numbers.
- Write a tiny "receipt" program: three products with quantities and prices, printed as an aligned table with f-strings.
- Read the first three sections of the official Python tutorial.

## resources
- [The Python Tutorial: An Informal Introduction](https://docs.python.org/3/tutorial/introduction.html) — official
- [Built-in Types](https://docs.python.org/3/library/stdtypes.html) — reference for int, float, str, bool
- [Format Specification Mini-Language](https://docs.python.org/3/library/string.html#formatspec) — everything after the `:` in f-strings
