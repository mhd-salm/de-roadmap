id: pandas-transform
order: 16
title: pandas: Group, Join & Reshape
level: tool
icon: 🔧
prereqs: pandas-clean
keywords: groupby agg named aggregation merge join how left inner indicator validate concat pivot_table melt rolling cumsum rank transform resample datetime dt
summary: The SQL of pandas: groupby aggregations, merges (joins), concat, pivot/melt, window-style calculations and dates.

## explain
### groupby: split → apply → combine
```python
items.groupby("order_id")["line_total"].sum()
items.groupby("product_id").agg(
    units=("quantity", "sum"),
    orders=("order_id", "nunique"),
    avg_price=("unit_price", "mean"),
).reset_index()
```
**Named aggregation** (`new_name=(column, function)`) gives clean column names. Group by several columns with a list. `groupby` excludes missing keys by default (`dropna=False` keeps them).

| SQL | pandas |
|---|---|
| `GROUP BY a` + `SUM(x)` | `df.groupby("a")["x"].sum()` |
| `HAVING SUM(x) > 100` | filter the aggregated result: `g[g["x"] > 100]` |
| `COUNT(*)` | `.size()` |
| `COUNT(DISTINCT x)` | `("x", "nunique")` |

### merge = SQL JOIN
```python
orders.merge(customers, on="customer_id", how="left", validate="many_to_one")
```
- `how`: `"inner"` (default), `"left"`, `"right"`, `"outer"`, `"cross"`.
- `left_on` / `right_on` when key names differ; `suffixes=("_order", "_cust")` for clashing column names.
- `indicator=True` adds a `_merge` column (`left_only`, `right_only`, `both`), which is perfect for finding unmatched rows (an anti-join).
- `validate="one_to_one"` / `"many_to_one"` **raises an error** if keys are unexpectedly duplicated, protecting you from silent row explosions.

### concat = UNION ALL
`pd.concat([jan, feb], ignore_index=True)` stacks DataFrames with the same columns.

### Reshaping
- `pivot_table(index="month", columns="category", values="revenue", aggfunc="sum", fill_value=0)`: long → wide (like a spreadsheet pivot).
- `melt(id_vars=["month"], var_name="category", value_name="revenue")`: wide → long (tidy data).

### Window-style calculations
`transform` returns one value **per original row**, like a SQL window function:
```python
df["order_share"] = df["line_total"] / df.groupby("order_id")["line_total"].transform("sum")
df["running"] = df.groupby("customer_id")["amount"].cumsum()
df["rank"] = df.groupby("category")["price"].rank(ascending=False, method="dense")
df["prev"] = df.groupby("customer_id")["amount"].shift(1)       # like LAG
```

### Dates
The `.dt` accessor: `.dt.year`, `.dt.month`, `.dt.day_name()`, `.dt.to_period("M")` (calendar month), `.dt.floor("D")`. `df.resample("ME", on="order_date")` groups by time period ("ME" = month end, "W" = week, "D" = day; older aliases like `"M"` were removed in recent pandas).

## analogy
`groupby` is sorting receipts into piles by customer and adding each pile up. `merge` is stapling each receipt to the matching customer card. `pivot_table` is turning the pile totals into a grid of months × categories.

## realWorld
Most "transform" steps in Python pipelines are exactly these operations: join orders to customers and products, aggregate to daily/monthly metrics, deduplicate with window logic, and reshape for reporting. Knowing the SQL equivalent of each pandas operation lets you move logic between pandas, dbt, DuckDB and Spark easily.

## takeaways
- Use named aggregation in `agg` for readable output columns.
- `merge(..., how="left", validate="many_to_one")` catches duplicate-key bugs.
- `indicator=True` finds unmatched rows (anti-joins).
- `transform`, `cumsum`, `rank`, `shift` within groups = SQL window functions.
- `pivot_table` goes long → wide, `melt` wide → long.

## example: groupby with named aggregation
```python
import pandas as pd
items = pd.read_csv("/data/order_items.csv")
items["line_total"] = items["quantity"] * items["unit_price"]
per_product = (items.groupby("product_id")
                    .agg(units=("quantity", "sum"),
                         orders=("order_id", "nunique"),
                         revenue=("line_total", "sum"))
                    .round(2)
                    .sort_values("revenue", ascending=False)
                    .reset_index())
per_product.head(5)
```
One row per product, with clearly named columns. This is `SELECT product_id, SUM(quantity), COUNT(DISTINCT order_id), SUM(...) … GROUP BY product_id`.

## example: merge (join) three tables
```python
import pandas as pd
orders = pd.read_csv("/data/orders.csv")
customers = pd.read_csv("/data/customers.csv")
items = pd.read_csv("/data/order_items.csv")
items["line_total"] = items["quantity"] * items["unit_price"]

order_totals = items.groupby("order_id", as_index=False)["line_total"].sum()
report = (orders.merge(order_totals, on="order_id", how="left", validate="one_to_one")
                .merge(customers[["customer_id", "first_name", "country"]], on="customer_id", how="left", validate="many_to_one"))
print(report.head(6).round(2).to_string(index=False))
print(report.groupby("country")["line_total"].sum().round(2).sort_values(ascending=False).head(3))
```
Aggregating items first and then joining keeps one row per order. `validate=` would raise an error if a key were duplicated where we do not expect it.

## example: Finding unmatched rows with indicator
```python
import pandas as pd
customers = pd.read_csv("/data/customers.csv")
orders = pd.read_csv("/data/orders.csv")
m = customers.merge(orders[["customer_id"]].drop_duplicates(), on="customer_id", how="left", indicator=True)
print(m["_merge"].value_counts())
print(m.loc[m["_merge"] == "left_only", ["customer_id", "first_name"]].to_string(index=False))
```
`left_only` rows are customers with no orders: an anti-join, like `LEFT JOIN … WHERE o.customer_id IS NULL`.

## example: The row explosion that validate prevents
```python
import pandas as pd
orders = pd.DataFrame({"order_id": [1, 2], "customer_id": [1, 2]})
customers_dupes = pd.DataFrame({"customer_id": [1, 1, 2], "city": ["New York", "NYC", "London"]})
joined = orders.merge(customers_dupes, on="customer_id")
print(len(orders), "->", len(joined), "rows")
try:
    orders.merge(customers_dupes, on="customer_id", validate="many_to_one")
except Exception as e:
    print(type(e).__name__, ":", str(e)[:60])
```
A duplicated key on the "one" side multiplies rows and double-counts revenue. `validate` turns that silent bug into a loud `MergeError`.

## example: pivot_table and melt
```python
import pandas as pd
orders = pd.read_csv("/data/orders.csv", parse_dates=["order_date"])
items = pd.read_csv("/data/order_items.csv")
products = pd.read_csv("/data/products.csv")
df = (items.merge(orders, on="order_id").merge(products[["product_id", "category"]], on="product_id"))
df["revenue"] = df["quantity"] * df["unit_price"]
df["quarter"] = df["order_date"].dt.to_period("Q").astype(str)
wide = df.pivot_table(index="quarter", columns="category", values="revenue", aggfunc="sum", fill_value=0).round(2)
print(wide)
long = wide.reset_index().melt(id_vars="quarter", var_name="category", value_name="revenue")
print(long.head(4))
```
`pivot_table` makes one column per category; `melt` turns it back into one row per (quarter, category).

## example: Window functions with transform, cumsum, rank, shift
```python
import pandas as pd
orders = pd.read_csv("/data/orders.csv", parse_dates=["order_date"])
items = pd.read_csv("/data/order_items.csv")
items["line_total"] = items["quantity"] * items["unit_price"]
o = orders.merge(items.groupby("order_id", as_index=False)["line_total"].sum(), on="order_id")
o = o.sort_values(["customer_id", "order_date"])
o["order_number"] = o.groupby("customer_id").cumcount() + 1
o["running_spend"] = o.groupby("customer_id")["line_total"].cumsum().round(2)
o["prev_order_date"] = o.groupby("customer_id")["order_date"].shift(1)
o["share_of_customer"] = (o["line_total"] / o.groupby("customer_id")["line_total"].transform("sum")).round(3)
print(o[o["customer_id"].isin([1, 2])][["customer_id", "order_date", "line_total", "order_number", "running_spend", "prev_order_date", "share_of_customer"]].to_string(index=False))
```
`cumcount` ≈ `ROW_NUMBER()`, `cumsum` ≈ running `SUM() OVER`, `shift(1)` ≈ `LAG()`, and `transform("sum")` ≈ `SUM() OVER (PARTITION BY …)`.

## example: Monthly metrics with dates
```python
import pandas as pd
orders = pd.read_csv("/data/orders.csv", parse_dates=["order_date"])
orders["month"] = orders["order_date"].dt.to_period("M")
print(orders.groupby("month").size().head(4))
monthly = orders.resample("ME", on="order_date")["order_id"].count()
print(monthly.head(4))
print(orders["order_date"].dt.day_name().value_counts().head(3))
```
`to_period("M")` labels each row with its calendar month; `resample("ME")` groups by month and includes months with no orders.

## challenge: easy
Load `/data/employees.csv` into `employees` and create `dept_stats`: one row per `department` with columns `headcount` (number of employees) and `avg_salary` (mean salary, rounded to 0 decimals), sorted by `avg_salary` descending, with `department` as a normal column (not the index).

### hint
`employees.groupby("department").agg(headcount=("employee_id", "count"), avg_salary=("salary", "mean")).round(0).sort_values("avg_salary", ascending=False).reset_index()`

### solution
```python
import pandas as pd
employees = pd.read_csv("/data/employees.csv")
dept_stats = (employees.groupby("department")
                       .agg(headcount=("employee_id", "count"), avg_salary=("salary", "mean"))
                       .round(0)
                       .sort_values("avg_salary", ascending=False)
                       .reset_index())
```

### check
```python
print(dept_stats.to_string(index=False))
```

### explain
Named aggregation produces the exact column names requested.

## challenge: medium
Create `revenue_by_category`: total revenue (quantity × unit_price) per product **category**, rounded to 2 decimals, as a Series sorted from highest to lowest, using `/data/order_items.csv` and `/data/products.csv`.

### hint
Merge items with products on `product_id`, compute revenue, then `groupby("category")["revenue"].sum().round(2).sort_values(ascending=False)`.

### solution
```python
import pandas as pd
items = pd.read_csv("/data/order_items.csv")
products = pd.read_csv("/data/products.csv")
df = items.merge(products[["product_id", "category"]], on="product_id", how="left", validate="many_to_one")
df["revenue"] = df["quantity"] * df["unit_price"]
revenue_by_category = df.groupby("category")["revenue"].sum().round(2).sort_values(ascending=False)
```

### check
```python
print(revenue_by_category.to_string())
```

### explain
Revenue uses the `unit_price` stored on each order line (the price actually paid), not the current product price.

## challenge: hard
For each order in `/data/orders.csv` that has items, compute the order total, then create `top_per_country`: for every customer **country**, the single order with the highest total. Columns: `country`, `order_id`, `total` (rounded to 2), sorted by `country`, with a fresh index.

### hint
Build order totals with groupby, merge with orders and customers, then sort by total descending and `drop_duplicates("country")` (or use `idxmax` per group). Finally sort by country and `reset_index(drop=True)`.

### solution
```python
import pandas as pd
orders = pd.read_csv("/data/orders.csv")
customers = pd.read_csv("/data/customers.csv")
items = pd.read_csv("/data/order_items.csv")
items["line_total"] = items["quantity"] * items["unit_price"]
totals = items.groupby("order_id", as_index=False)["line_total"].sum().rename(columns={"line_total": "total"})
df = totals.merge(orders, on="order_id").merge(customers[["customer_id", "country"]], on="customer_id")
top_per_country = (df.sort_values(["total", "order_id"], ascending=[False, True])
                     .drop_duplicates("country")
                     [["country", "order_id", "total"]]
                     .sort_values("country")
                     .reset_index(drop=True))
top_per_country["total"] = top_per_country["total"].round(2)
```

### check
```python
print(top_per_country.to_string())
```

### explain
"Top N per group" is a classic interview question. In SQL you would use `ROW_NUMBER() OVER (PARTITION BY country ORDER BY total DESC) = 1`. Sorting by `order_id` as a tie-breaker keeps the answer deterministic.

## quiz
### Which merge keeps all rows from the left DataFrame?
- [ ] `how="inner"`
- [x] `how="left"`
- [ ] `how="right"`
- [ ] `how="cross"`
> Unmatched left rows get missing values in the right-side columns.

### What does `validate="many_to_one"` do?
- [ ] Removes duplicate keys
- [x] Raises an error if the right side has duplicate keys
- [ ] Converts the join to an inner join
- [ ] Sorts the result
> It protects against silent row multiplication.

### What is the pandas equivalent of `SUM(x) OVER (PARTITION BY g)`?
- [ ] `df.groupby("g")["x"].sum()`
- [x] `df.groupby("g")["x"].transform("sum")`
- [ ] `df["x"].cumsum()`
- [ ] `df.pivot_table(index="g", values="x")`
> `transform` returns one value per original row; `sum()` returns one row per group.

### What does `melt` do?
- [x] Turns wide columns into long rows
- [ ] Turns long rows into wide columns
- [ ] Removes missing values
- [ ] Joins two DataFrames
> `melt` is the inverse of `pivot`.

## mistake: Joining before aggregating
Joining order items to orders and then summing order-level columns double-counts them. Aggregate to the right grain first, then join.

## mistake: Forgetting validate on merges
A duplicate in a dimension table silently multiplies fact rows. Add `validate=` to every important merge.

## mistake: groupby dropping missing keys
Rows whose group key is missing disappear from the result by default. Use `groupby(..., dropna=False)` when you need them.

## study
- Rewrite five SQL lesson queries (GROUP BY, JOINs, window functions) in pandas and compare the results with the SQL Lab.
- Build a monthly revenue report by country and category with `pivot_table`.
- Read the pandas "Comparison with SQL" page.

## resources
- [Comparison with SQL](https://pandas.pydata.org/docs/getting_started/comparison/comparison_with_sql.html) — official
- [Group by: split-apply-combine](https://pandas.pydata.org/docs/user_guide/groupby.html) — official
- [Merge, join, concatenate](https://pandas.pydata.org/docs/user_guide/merging.html) — official
- [Reshaping and pivot tables](https://pandas.pydata.org/docs/user_guide/reshaping.html) — official
