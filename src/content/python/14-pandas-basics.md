id: pandas-basics
order: 14
title: pandas Basics: DataFrames
level: tool
icon: 🐼
prereqs: numpy
keywords: pandas dataframe series read_csv head info describe dtypes loc iloc filter query sort_values columns select assign value_counts
summary: Load tables into DataFrames, inspect them, select rows and columns, filter, sort and add new columns.

## explain
pandas is the most used Python library for working with tables. A **DataFrame** is a table with named columns; each column is a **Series** (a 1-D array with an index).

```python
import pandas as pd
orders = pd.read_csv("/data/orders.csv", parse_dates=["order_date"])
orders.head()        # first 5 rows
orders.shape         # (rows, columns)
orders.dtypes        # type of each column
orders.info()        # columns, non-null counts, dtypes, memory
orders.describe()    # statistics for numeric columns
```

### Selecting
| Code | Gives you |
|---|---|
| `df["status"]` | one column as a Series |
| `df[["order_id", "status"]]` | several columns as a DataFrame |
| `df.loc[row_labels, col_labels]` | by **label** (index values, column names); slices **include** the end |
| `df.iloc[row_pos, col_pos]` | by **position** (0, 1, 2…); slices exclude the end, like Python |

### Filtering with boolean masks
```python
df[df["status"] == "delivered"]
df[(df["price"] > 100) & (df["stock"] > 0)]        # & | ~ with parentheses, like NumPy
df[df["status"].isin(["shipped", "pending"])]
df.query("price > 100 and stock > 0")                # string alternative
```

### Sorting, new columns, counting
- `df.sort_values("price", ascending=False)`, or several columns: `sort_values(["category", "price"], ascending=[True, False])`.
- New columns: `df["total"] = df["quantity"] * df["unit_price"]`, or `df.assign(total=...)`, which returns a new DataFrame and chains nicely.
- `df["status"].value_counts()`, `df["country"].nunique()`, `df["price"].mean()`.

### The index
Every DataFrame has an **index** (row labels, by default 0, 1, 2…). `set_index("order_id")` makes a column the index; `reset_index()` turns it back into a column.

### pandas 3 notes
This Lab runs **pandas 3**. Two important changes from older tutorials:
- **Copy-on-Write** is always on: selecting a subset gives you something that behaves like a copy, so `df[df.x > 1]["y"] = 0` ("chained assignment") never changes `df`. Use `df.loc[df.x > 1, "y"] = 0`.
- Text columns use a dedicated **string dtype** (shown as `str`) instead of `object`.

## analogy
A DataFrame is a spreadsheet you control with code: every step is written down, repeatable and reviewable, and it works the same on 20 rows or 20 million.

## realWorld
pandas is the everyday tool for exploring a new source, cleaning extracts, small-to-medium transformations, and validating data before loading it. For data bigger than memory or for production at scale, the same ideas carry over to Polars, DuckDB and PySpark.

## takeaways
- `read_csv(..., parse_dates=[...])` to load; `head`, `shape`, `dtypes`, `info`, `describe` to inspect.
- `loc` is label-based (end included); `iloc` is position-based (end excluded).
- Filter with masks combined by `&`/`|` in parentheses, `isin`, or `query`.
- Add columns with vectorised expressions or `assign`; avoid loops.
- In pandas 3, assign with `df.loc[mask, "col"] = value`, never chained indexing.

## example: Loading and inspecting
```python
import pandas as pd
orders = pd.read_csv("/data/orders.csv", parse_dates=["order_date"])
print(orders.shape)
print(orders.dtypes)
orders.head()
```
`parse_dates` turns the text column into real datetimes (`datetime64`). The last line's DataFrame is shown as a table.

## example: describe and value_counts
```python
import pandas as pd
products = pd.read_csv("/data/products.csv")
print(products.describe().round(2))
print(products["category"].value_counts())
print(products["price"].mean().round(2), products["category"].nunique())
```
`describe` summarises numeric columns: count, mean, std, min, quartiles and max.

## example: Selecting columns and rows
```python
import pandas as pd
products = pd.read_csv("/data/products.csv")
print(products[["name", "price"]].head(3))
p = products.set_index("product_id")
print(p.loc[4, "name"])
print(p.loc[2:4, ["name", "price"]])
print(products.iloc[0:2, 1:3])
```
With `set_index`, `loc[2:4]` selects labels 2, 3 **and 4**. `iloc[0:2]` selects positions 0 and 1 only.

## example: Filtering
```python
import pandas as pd
products = pd.read_csv("/data/products.csv")
in_stock_pricey = products[(products["price"] > 100) & (products["stock"] > 0)]
print(in_stock_pricey[["name", "price", "stock"]])
print(products[products["category"].isin(["Home", "Stationery"])]["name"].tolist())
products.query("stock == 0")[["name", "category"]]
```
Each condition is wrapped in parentheses and combined with `&`. `isin` checks membership in a list, and `query` accepts a readable string expression.

## example: Sorting and new columns
```python
import pandas as pd
items = pd.read_csv("/data/order_items.csv")
items["line_total"] = items["quantity"] * items["unit_price"]
top = items.sort_values(["line_total", "order_id"], ascending=[False, True]).head(5)
print(top)
summary = items.assign(big=items["line_total"] > 200)["big"].value_counts()
print(summary)
```
New columns are computed for all rows at once. Sorting on a second column (`order_id`) makes the order deterministic when totals tie.

## example: Updating values correctly (pandas 3)
```python
import pandas as pd
products = pd.read_csv("/data/products.csv")
products.loc[products["stock"] == 0, "name"] = products["name"] + " (sold out)"
print(products.loc[products["stock"] == 0, ["product_id", "name"]])

subset = products[products["category"] == "Home"]
subset["price"] = 0
print(products.loc[products["category"] == "Home", "price"].tolist())
```
`df.loc[mask, column] = value` updates the original. Changing `subset` does not change `products`: with Copy-on-Write, a filtered result behaves like an independent copy.

## challenge: easy
Load `/data/products.csv` into `products`, then create `electronics`: a DataFrame of only the Electronics products with the columns `name` and `price`, sorted by price from highest to lowest.

### hint
Filter with `products["category"] == "Electronics"`, select `[["name", "price"]]`, then `sort_values("price", ascending=False)`.

### solution
```python
import pandas as pd
products = pd.read_csv("/data/products.csv")
electronics = products[products["category"] == "Electronics"][["name", "price"]].sort_values("price", ascending=False)
```

### check
```python
print(electronics.to_string(index=False))
```

### explain
Selecting columns after filtering is fine for reading. (It is only *assigning* through a chain that does not work.)

## challenge: medium
Load `/data/order_items.csv` into `items`, add a column `line_total` (quantity × unit_price), and create `big_lines`: the rows where `line_total` is greater than 150, sorted by `order_id` then `product_id`.

### hint
`items["line_total"] = items["quantity"] * items["unit_price"]`, then filter and `sort_values(["order_id", "product_id"])`.

### solution
```python
import pandas as pd
items = pd.read_csv("/data/order_items.csv")
items["line_total"] = items["quantity"] * items["unit_price"]
big_lines = items[items["line_total"] > 150].sort_values(["order_id", "product_id"])
```

### check
```python
print(big_lines[["order_id", "product_id", "line_total"]].round(2).to_string(index=False))
```

### explain
Vectorised arithmetic computes the column for every row at once.

## challenge: medium
Load `/data/customers.csv` into `customers`. Set `n_countries` to the number of distinct countries and `top_country` to the country with the most customers (a string).

### hint
`customers["country"].nunique()` and `customers["country"].value_counts().idxmax()`.

### solution
```python
import pandas as pd
customers = pd.read_csv("/data/customers.csv")
n_countries = customers["country"].nunique()
top_country = customers["country"].value_counts().idxmax()
```

### check
```python
print(n_countries, top_country)
```

### explain
USA has 3 customers, more than any other country. `idxmax` returns the index label (the country) of the largest count.

## quiz
### What is the difference between `loc` and `iloc`?
- [ ] There is none
- [x] `loc` uses labels, `iloc` uses integer positions
- [ ] `loc` is for rows, `iloc` for columns
- [ ] `iloc` is faster and newer
> Also: `loc` slices include the end label, `iloc` slices exclude the end position.

### Which filter is correct?
- [ ] `df[df.price > 100 and df.stock > 0]`
- [x] `df[(df.price > 100) & (df.stock > 0)]`
- [ ] `df[df.price > 100 & df.stock > 0]`
- [ ] `df.filter(price > 100)`
> Use `&` with parentheses around each condition.

### In pandas 3, what does `df[df.x > 1]["y"] = 0` do to `df`?
- [ ] Sets y to 0 where x > 1
- [x] Nothing: it modifies a temporary copy
- [ ] Deletes the rows
- [ ] Raises a SyntaxError
> With Copy-on-Write, use `df.loc[df.x > 1, "y"] = 0`.

### What does `parse_dates=["order_date"]` do in `read_csv`?
- [ ] Sorts by date
- [x] Converts that column from text to datetime
- [ ] Removes invalid dates
- [ ] Sets the date as the index
> Without it, dates stay as strings.

## mistake: Chained assignment
`df[mask]["col"] = value` does not change `df` in pandas 3. Always use `df.loc[mask, "col"] = value`.

## mistake: Looping over rows
`for i, row in df.iterrows():` is very slow and usually unnecessary. Use vectorised column operations, `np.where`, `map`, or merges.

## mistake: Forgetting parse_dates and dtypes
Dates read as strings sort and compare as text, and IDs with leading zeros become numbers. Specify `parse_dates=` and `dtype={"zip": "string"}` when loading.

## study
- Load every sample CSV and run `info()`, `describe()` and `head()` on each.
- Re-answer five SQL lesson questions (filters, sorts) with pandas and compare the results.
- Read "10 minutes to pandas".

## resources
- [10 minutes to pandas](https://pandas.pydata.org/docs/user_guide/10min.html) — official
- [Indexing and selecting data](https://pandas.pydata.org/docs/user_guide/indexing.html) — official
- [Copy-on-Write](https://pandas.pydata.org/docs/user_guide/copy_on_write.html) — what changed in pandas 3
