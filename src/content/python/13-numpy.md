id: numpy
order: 13
title: NumPy: Fast Arrays
level: tool
icon: 🔢
prereqs: py-stdlib
keywords: numpy array ndarray vectorisation broadcasting dtype shape axis boolean mask where random mean std reshape
summary: The foundation of the Python data stack: typed arrays, vectorised maths, broadcasting, boolean masks and aggregations.

## explain
NumPy provides the **ndarray**: a grid of values that all have the **same type**, stored in one block of memory. Operations run in optimised C code over the whole array at once (**vectorisation**), which is typically 10–100× faster than a Python loop. pandas, scikit-learn and many other libraries are built on it.

```python
import numpy as np
a = np.array([24.99, 89.50, 39.00])
a * 2            # every element doubled, no loop
a.dtype          # dtype('float64')
a.shape          # (3,)
```

### Creating arrays
`np.array(list)`, `np.zeros(5)`, `np.ones((2, 3))`, `np.arange(0, 10, 2)`, `np.linspace(0, 1, 5)`, and random numbers with a reproducible generator: `rng = np.random.default_rng(42); rng.normal(size=5)`.

### dtype and shape
Every array has a `dtype` (`int64`, `float64`, `bool`, …) and a `shape` (`(rows, cols)` for 2-D). Mixing types upcasts everything (`np.array([1, 2.5])` is float). `reshape` changes the shape without copying data when possible.

### Vectorised operations and ufuncs
Arithmetic (`+ - * / **`), comparisons and functions like `np.sqrt`, `np.log`, `np.round`, `np.abs` work element-wise.

### Aggregations and axes
`a.sum()`, `a.mean()`, `a.std()`, `a.min()`, `a.max()`, `a.argmax()`. For 2-D arrays, `axis=0` aggregates **down the rows** (one result per column) and `axis=1` **across columns** (one result per row).

### Boolean masks
```python
prices[prices > 100]                 # filter
np.where(stock == 0, "out", "ok")    # vectorised if/else
(prices > 100).sum()                 # count matches (True counts as 1)
```
Combine conditions with `&`, `|`, `~` and **parentheses**: `(a > 1) & (a < 5)`. Python's `and`/`or` do not work on arrays.

### Broadcasting
Arrays of different shapes can combine when their trailing dimensions match or are 1: a `(3, 2)` array times a `(2,)` array multiplies every row by the same two numbers.

### Missing values
NumPy uses `np.nan` (a float) for missing numbers. Any arithmetic with `nan` gives `nan`, and `nan != nan`. Use `np.isnan`, and `np.nansum`/`np.nanmean` to ignore missing values.

## analogy
A Python list is a row of different-sized boxes, each with its own label. A NumPy array is an egg carton: every slot is the same size and type, so a machine can process the whole carton in one go.

## realWorld
Data engineers use NumPy mostly through pandas, Arrow and ML libraries, but you need it for vectorised calculations, generating test data, understanding dtypes (`int64`, `float64`, `datetime64`) and why vectorised code is fast while row-by-row loops are slow.

## takeaways
- Arrays hold one dtype; operations apply to all elements at once.
- Avoid Python loops over arrays; use vectorised operations and masks.
- `axis=0` → result per column; `axis=1` → result per row.
- Combine masks with `&`, `|`, `~` and parentheses, not `and`/`or`.
- `np.nan` propagates; use `nan`-aware functions or handle missing values first.

## example: Arrays and vectorised maths
```python
import numpy as np
prices = np.array([24.99, 89.50, 39.00, 279.99, 32.00])
qty = np.array([2, 1, 1, 1, 2])
print(prices.dtype, prices.shape, qty.dtype)
line_totals = prices * qty
print(line_totals)
print(line_totals.sum().round(2), np.round(prices * 1.2, 2))
```
`prices * qty` multiplies element by element: no loop needed. NumPy prints floats in a compact format.

## example: Aggregations along axes
```python
import numpy as np
# rows = months, columns = Electronics, Home, Furniture
sales = np.array([[500, 120, 199],
                  [320, 60, 0],
                  [810, 46, 449]])
print(sales.shape)
print(sales.sum())
print(sales.sum(axis=0))
print(sales.sum(axis=1))
print(sales.mean(axis=0).round(1), sales.argmax(axis=1))
```
`axis=0` collapses the rows, giving one total per column (category); `axis=1` gives one total per row (month). `argmax` gives the index of the biggest value.

## example: Boolean masks and np.where
```python
import numpy as np
names = np.array(["Mouse", "Keyboard", "Hub", "Monitor", "Lamp", "Plant Pot"])
stock = np.array([150, 60, 0, 25, 80, 0])
price = np.array([24.99, 89.50, 39.00, 279.99, 32.00, 18.75])

print(names[stock == 0])
print(names[(price > 30) & (stock > 0)])
print(np.where(stock == 0, "out", np.where(stock < 30, "low", "ok")))
print((stock == 0).sum(), (stock * price).sum().round(2))
```
A comparison produces an array of booleans, which you can use to select elements. `np.where` is a vectorised if/else.

## example: Broadcasting
```python
import numpy as np
prices = np.array([[24.99, 39.00],
                   [89.50, 32.00],
                   [279.99, 18.75]])
tax_by_column = np.array([1.2, 1.05])
print(np.round(prices * tax_by_column, 2))
print(prices - prices.mean(axis=0))
```
The `(2,)` array is stretched across every row of the `(3, 2)` array. Subtracting the column means centres each column, a common feature-engineering step.

## example: NaN and random data
```python
import numpy as np
values = np.array([10.0, np.nan, 30.0])
print(values.sum(), np.nansum(values), np.nanmean(values))
print(np.nan == np.nan, np.isnan(values))

rng = np.random.default_rng(seed=42)
fake_amounts = rng.normal(loc=100, scale=15, size=5).round(2)
print(fake_amounts)
print(rng.integers(1, 7, size=10))
```
`nan` poisons ordinary sums. A seeded generator produces the same "random" numbers every run, which is essential for reproducible tests.

## example: Why vectorisation matters
```python
import numpy as np, time
n = 1_000_000
a = np.arange(n, dtype=np.float64)

t0 = time.perf_counter()
loop_total = 0.0
for x in a.tolist():
    loop_total += x * 1.1
t_loop = time.perf_counter() - t0

t0 = time.perf_counter()
vec_total = (a * 1.1).sum()
t_vec = time.perf_counter() - t0

print(np.isclose(loop_total, vec_total), t_vec < t_loop)
```
Both give the same answer, but the vectorised version is many times faster (exact timings depend on your machine, so we only compare them).

## challenge: easy
Using NumPy, create `revenue` = `prices * qty` and `total` = the sum of `revenue` rounded to 2 decimals (as a Python float via `float(...)`).

### starter
```python
import numpy as np
prices = np.array([12.50, 8.99, 14.00])
qty = np.array([10, 5, 4])
```

### hint
`revenue = prices * qty` and `total = float(revenue.sum().round(2))`.

### solution
```python
import numpy as np
prices = np.array([12.50, 8.99, 14.00])
qty = np.array([10, 5, 4])
revenue = prices * qty
total = float(revenue.sum().round(2))
```

### check
```python
print(revenue.tolist(), total)
```

### explain
125 + 44.95 + 56 = 225.95.

## challenge: medium
Create `expensive_in_stock`: the names of products whose price is **at least 30** and whose stock is **greater than 0**, as a Python list.

### starter
```python
import numpy as np
names = np.array(["Mouse", "Keyboard", "Hub", "Monitor", "Lamp", "Chair", "Desk", "Pot"])
price = np.array([24.99, 89.50, 39.00, 279.99, 32.00, 199.00, 449.00, 18.75])
stock = np.array([150, 60, 0, 25, 80, 15, 8, 0])
```

### hint
`names[(price >= 30) & (stock > 0)].tolist()`. Remember the parentheses.

### solution
```python
import numpy as np
names = np.array(["Mouse", "Keyboard", "Hub", "Monitor", "Lamp", "Chair", "Desk", "Pot"])
price = np.array([24.99, 89.50, 39.00, 279.99, 32.00, 199.00, 449.00, 18.75])
stock = np.array([150, 60, 0, 25, 80, 15, 8, 0])
expensive_in_stock = names[(price >= 30) & (stock > 0)].tolist()
```

### check
```python
print(expensive_in_stock)
```

### explain
Without parentheses, `price >= 30 & stock > 0` is evaluated as `price >= (30 & stock) > 0` because `&` binds tighter than comparisons.

## challenge: hard
`sales` has one row per store and one column per day. Create `best_day_per_store` (index of the day with the highest sales for each store, as a list) and `share_by_store` (each store's share of total sales, rounded to 3 decimals, as a list).

### starter
```python
import numpy as np
sales = np.array([[120, 340, 90, 410],
                  [300, 280, 310, 150],
                  [50, 60, 55, 70]])
```

### hint
`sales.argmax(axis=1)` and `sales.sum(axis=1) / sales.sum()`.

### solution
```python
import numpy as np
sales = np.array([[120, 340, 90, 410],
                  [300, 280, 310, 150],
                  [50, 60, 55, 70]])
best_day_per_store = sales.argmax(axis=1).tolist()
share_by_store = (sales.sum(axis=1) / sales.sum()).round(3).tolist()
```

### check
```python
print(best_day_per_store)
print(share_by_store)
```

### explain
`axis=1` works across each row (store). The shares add up to 1 (apart from rounding).

## quiz
### What does `np.array([1, 2.5, 3]).dtype` give?
- [ ] `int64`
- [x] `float64`
- [ ] `object`
- [ ] Mixed types
> Arrays have one dtype; integers are upcast to float.

### For a 2-D array, what does `a.sum(axis=0)` return?
- [x] One total per column
- [ ] One total per row
- [ ] The grand total
- [ ] The first row
> `axis=0` collapses the rows dimension.

### How do you combine two masks with AND?
- [ ] `m1 and m2`
- [x] `(m1) & (m2)`
- [ ] `m1 + m2`
- [ ] `m1 && m2`
> `and` tries to turn a whole array into one bool and raises an error.

### What is `np.nan == np.nan`?
- [ ] `True`
- [x] `False`
- [ ] `nan`
- [ ] It raises an error
> NaN is not equal to anything, including itself. Use `np.isnan`.

## mistake: Looping over arrays in Python
`for i in range(len(a)): out[i] = a[i] * 2` throws away NumPy's speed. Use `a * 2`.

## mistake: Using and/or with arrays
`(a > 1) and (a < 5)` raises "The truth value of an array … is ambiguous". Use `&` and `|`.

## mistake: Integer overflow
NumPy integers have fixed sizes: an `int8` holds -128 to 127 and wraps around silently in array arithmetic. Python ints never overflow, NumPy ints can. Use `int64` (the usual default) or larger types for big counts.

## study
- Redo the Lists lesson exercises with NumPy arrays and compare the code.
- Generate 1 million fake orders with `default_rng` and compute statistics with masks and aggregations.
- Read "NumPy: the absolute basics for beginners".

## resources
- [NumPy: the absolute basics for beginners](https://numpy.org/doc/stable/user/absolute_beginners.html) — official
- [Broadcasting](https://numpy.org/doc/stable/user/basics.broadcasting.html) — official guide
