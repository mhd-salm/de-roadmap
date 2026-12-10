id: pandas-clean
order: 15
title: pandas: Cleaning Messy Data
level: tool
icon: 🧽
prereqs: pandas-basics
keywords: missing values isna fillna dropna duplicates drop_duplicates astype to_numeric to_datetime errors coerce str accessor strip lower replace rename categorical outliers validation
summary: Find and fix missing values, wrong types, duplicates and messy text, the way real ingestion code does.

## explain
Real data is messy. Cleaning usually follows the same checklist:

### 1. Missing values
pandas marks missing values as `NaN` (numbers, strings) or `NaT` (datetimes).
```python
df.isna().sum()                       # missing count per column
df["email"].fillna("unknown")         # fill
df.dropna(subset=["customer_id"])     # drop rows missing a key column
df["city"].notna()                    # mask of present values
```
An empty field in a CSV becomes missing automatically. Decide per column: drop the row, fill a default, or keep it missing and let downstream logic handle it. Never fill silently without knowing why values are missing.

### 2. Types
```python
pd.to_numeric(df["qty"], errors="coerce")       # bad values -> NaN instead of an error
pd.to_datetime(df["date"], errors="coerce", format="%Y-%m-%d")
df["zip"] = df["zip"].astype("string")          # keep leading zeros
df["status"] = df["status"].astype("category")  # few distinct values: less memory
df["qty"].astype("Int64")                       # nullable integer (capital I) allows missing values
```
`errors="coerce"` turns unparseable values into NaN/NaT so you can **count and inspect them** instead of crashing. A plain `int64` column cannot hold missing values; the nullable `Int64` type can.

### 3. Text clean-up with `.str`
Every string method has a vectorised version: `df["email"].str.strip().str.lower()`, `.str.replace(r"\s+", " ", regex=True)`, `.str.contains("@")`, `.str.split("@").str[1]`, `.str.extract(r"(\d+)")`, `.str.title()`, `.str.len()`.

### 4. Duplicates
`df.duplicated(subset=["email"], keep="first")` marks repeats; `df.drop_duplicates(subset=[...], keep="last")` removes them. Decide which copy wins (e.g. the latest `updated_at`): sort first, then keep `"last"`.

### 5. Standardise values and names
`df["country"].replace({"U.K.": "UK", "United Kingdom": "UK"})`, `df.rename(columns=str.lower)`, `df.columns.str.strip().str.replace(" ", "_")`.

### 6. Validate
After cleaning, **assert** what must be true: keys unique (`df["id"].is_unique`), no missing values in required columns, values in allowed sets, numbers in plausible ranges. Fail loudly if not.

## analogy
Cleaning data is like washing vegetables before cooking: skip it and everything you make afterwards tastes of dirt, no matter how good the recipe is.

## realWorld
Source systems send duplicates after retries, blanks instead of NULLs, `"N/A"` strings, mixed date formats, numbers with thousands separators, and countries spelled five ways. The staging layer of every pipeline exists to fix this consistently and to report how many values were fixed or rejected.

## takeaways
- `df.isna().sum()` first; decide per column how to handle missing values.
- `pd.to_numeric`/`pd.to_datetime(..., errors="coerce")` to convert safely, then inspect the NaNs it created.
- Use `.str` methods for vectorised text cleaning.
- Sort before `drop_duplicates(keep="last")` so the right record wins.
- Validate after cleaning with explicit assertions.

## example: Finding missing values
```python
import pandas as pd
customers = pd.read_csv("/data/customers.csv")
print(customers.isna().sum())
print(customers[customers["email"].isna() | customers["city"].isna()][["customer_id", "first_name", "email", "city"]])
print(customers["city"].fillna("(unknown)").value_counts().head(3))
```
Empty CSV fields became missing values. `fillna` replaces them only in the result; `customers` itself is unchanged unless you assign it back.

## example: Converting messy types safely
```python
import pandas as pd
raw = pd.DataFrame({
    "qty": ["3", "10", "two", "", "7"],
    "price": ["24.99", "1,299.00", "8.99", "12.5", "n/a"],
    "date": ["2024-01-05", "2024-13-01", "2024-02-30", "2024-03-15", None],
})
clean = pd.DataFrame({
    "qty": pd.to_numeric(raw["qty"], errors="coerce").astype("Int64"),
    "price": pd.to_numeric(raw["price"].str.replace(",", ""), errors="coerce"),
    "date": pd.to_datetime(raw["date"], errors="coerce", format="%Y-%m-%d"),
})
print(clean)
print(clean.dtypes)
print("unparseable qty values:", raw.loc[clean["qty"].isna() & raw["qty"].ne(""), "qty"].tolist())
```
Invalid values become `<NA>`/`NaN`/`NaT` instead of crashing. Month 13 and 30 February are not real dates. `Int64` keeps whole numbers while allowing missing values.

## example: Cleaning text with .str
```python
import pandas as pd
df = pd.DataFrame({"email": ["  Alice@Example.COM", "bob@example.com ", None, "carla AT example.com"],
                   "name": ["alice   johnson", "BOB smith", "farid khan", "Carla  Gomez"]})
df["email"] = df["email"].str.strip().str.lower()
df["valid_email"] = df["email"].str.contains(r"^[\w.+-]+@[\w-]+\.[\w.]+$", regex=True, na=False)
df["name"] = df["name"].str.replace(r"\s+", " ", regex=True).str.title()
df["domain"] = df["email"].str.split("@").str[1]
df
```
The `.str` methods skip missing values automatically. `na=False` makes `contains` return `False` instead of a missing value for missing emails.

## example: Removing duplicates (keep the latest)
```python
import pandas as pd
updates = pd.DataFrame({
    "customer_id": [1, 2, 1, 3, 2],
    "city": ["New York", "London", "Boston", "Madrid", "Leeds"],
    "updated_at": pd.to_datetime(["2024-01-01", "2024-01-03", "2024-02-10", "2024-01-05", "2024-01-02"]),
})
print(updates.duplicated(subset=["customer_id"]).sum(), "duplicate rows")
latest = (updates.sort_values("updated_at")
                 .drop_duplicates(subset=["customer_id"], keep="last")
                 .sort_values("customer_id"))
print(latest)
```
Sorting by `updated_at` before `keep="last"` guarantees that the newest record per customer wins. Customer 2's newest row is London (3 Jan), even though Leeds appears later in the file.

## example: Standardising values and column names
```python
import pandas as pd
df = pd.DataFrame({" Customer ID": [1, 2, 3, 4], "Country ": ["U.K.", "united kingdom", "UK", "Uae"]})
df.columns = df.columns.str.strip().str.lower().str.replace(" ", "_")
df["country"] = (df["country"].str.upper()
                 .replace({"U.K.": "UK", "UNITED KINGDOM": "UK"}))
print(df)
print(df["country"].value_counts())
```
Normalise case first, then map the known variants. The column names become `customer_id` and `country`, which are easier to use in code and SQL.

## example: Validation checks
```python
import pandas as pd
products = pd.read_csv("/data/products.csv")
checks = {
    "product_id unique": products["product_id"].is_unique,
    "no missing names": products["name"].notna().all(),
    "prices positive": (products["price"] > 0).all(),
    "stock not negative": (products["stock"] >= 0).all(),
    "known categories": products["category"].isin(["Electronics", "Home", "Furniture", "Stationery"]).all(),
}
for name, ok in checks.items():
    print(f"{'PASS' if ok else 'FAIL'}  {name}")
failed = [n for n, ok in checks.items() if not ok]
assert not failed, f"validation failed: {failed}"
print("all checks passed")
```
These are the same tests dbt and Great Expectations run: uniqueness, not-null, accepted values and ranges.

## challenge: easy
Load `/data/customers.csv` into `customers` and create `missing_report`: a dict mapping each column name to its number of missing values, **only for columns that have at least one** missing value.

### hint
`counts = customers.isna().sum()`, then `counts[counts > 0].to_dict()`.

### solution
```python
import pandas as pd
customers = pd.read_csv("/data/customers.csv")
counts = customers.isna().sum()
missing_report = counts[counts > 0].to_dict()
```

### check
```python
print({k: int(v) for k, v in missing_report.items()})
```

### explain
Farid has no email; Jack and Omar have no city.

## challenge: medium
Clean the `raw` DataFrame into `clean` with these rules:
- `email`: stripped and lower-cased
- `amount`: numeric (remove `$` and `,` first); unparseable values become NaN
- drop rows where `amount` is missing
- keep the columns `email` and `amount` only, and reset the index (`drop=True`)

### starter
```python
import pandas as pd
raw = pd.DataFrame({"email": [" A@X.com", "b@x.com", "C@X.COM ", "d@x.com"],
                    "amount": ["$1,200.50", "n/a", "$8.99", "40"]})
```

### hint
`raw["amount"].str.replace(r"[$,]", "", regex=True)` then `pd.to_numeric(..., errors="coerce")`; `dropna(subset=["amount"])`; `reset_index(drop=True)`.

### solution
```python
import pandas as pd
raw = pd.DataFrame({"email": [" A@X.com", "b@x.com", "C@X.COM ", "d@x.com"],
                    "amount": ["$1,200.50", "n/a", "$8.99", "40"]})
clean = pd.DataFrame({
    "email": raw["email"].str.strip().str.lower(),
    "amount": pd.to_numeric(raw["amount"].str.replace(r"[$,]", "", regex=True), errors="coerce"),
}).dropna(subset=["amount"]).reset_index(drop=True)
```

### check
```python
print(clean.to_string())
print(clean["amount"].dtype)
```

### explain
`[$,]` is a regex character set matching either `$` or `,`. After coercion `"n/a"` becomes NaN and that row is dropped.

## challenge: hard
`events` contains duplicated events for the same `event_id`. Create `deduped`: one row per `event_id`, keeping the row with the **latest** `received_at`, sorted by `event_id`, with a fresh index (`reset_index(drop=True)`).

### starter
```python
import pandas as pd
events = pd.DataFrame({
    "event_id": [10, 11, 10, 12, 11, 10],
    "status": ["created", "created", "paid", "created", "cancelled", "shipped"],
    "received_at": pd.to_datetime(["2024-05-01 10:00", "2024-05-01 10:05", "2024-05-01 11:00",
                                   "2024-05-01 12:00", "2024-05-01 09:00", "2024-05-02 08:00"]),
})
```

### hint
`events.sort_values("received_at").drop_duplicates("event_id", keep="last").sort_values("event_id").reset_index(drop=True)`

### solution
```python
import pandas as pd
events = pd.DataFrame({
    "event_id": [10, 11, 10, 12, 11, 10],
    "status": ["created", "created", "paid", "created", "cancelled", "shipped"],
    "received_at": pd.to_datetime(["2024-05-01 10:00", "2024-05-01 10:05", "2024-05-01 11:00",
                                   "2024-05-01 12:00", "2024-05-01 09:00", "2024-05-02 08:00"]),
})
deduped = (events.sort_values("received_at")
                 .drop_duplicates("event_id", keep="last")
                 .sort_values("event_id")
                 .reset_index(drop=True))
```

### check
```python
print(deduped.to_string())
```

### explain
For event 11, the "cancelled" row arrived **earlier** (09:00) than "created" (10:05), so "created" is the latest. Order of arrival in the file does not matter; the timestamp does. This is the pandas version of SQL's `ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY received_at DESC) = 1`.

## quiz
### What does `pd.to_numeric(s, errors="coerce")` do with `"abc"`?
- [ ] Raises ValueError
- [x] Turns it into NaN
- [ ] Turns it into 0
- [ ] Leaves it as "abc"
> Coercion lets you count and inspect bad values instead of crashing.

### Why use the `Int64` dtype instead of `int64`?
- [ ] It is faster
- [x] It can hold missing values while staying integer
- [ ] It uses less memory always
- [ ] It allows decimals
> Plain `int64` cannot represent missing values; columns with NaN become float.

### To keep the newest record per key with `drop_duplicates`, you should…
- [ ] Use `keep="first"` without sorting
- [x] Sort by the timestamp, then `keep="last"`
- [ ] Use `dropna()` first
- [ ] Sort by the key only
> Without sorting, "first/last" refer to file order, not time.

### What does `df["email"].isna().sum()` return?
- [ ] The emails that are missing
- [x] The number of missing emails
- [ ] True or False
- [ ] The percentage of missing emails
> `True` counts as 1 when summed. Use `.mean()` for the fraction.

## mistake: Filling missing values without thinking
`df.fillna(0)` turns "unknown price" into "free". Fill only when you know what the missing value means.

## mistake: Not checking what coercion removed
`errors="coerce"` hides problems if you never count the new NaNs. Always compare missing counts before and after and log the rejected values.

## mistake: Dropping duplicates on all columns
`drop_duplicates()` with no `subset` only removes rows identical in **every** column, so two updates of the same customer both survive. Choose the key columns.

## study
- Build a messy copy of `customers.csv` (spaces, case, duplicates, bad dates) and write a `clean_customers(df)` function that fixes it.
- Write validation checks for every sample table.
- Read the pandas guide on missing data.

## resources
- [Working with missing data](https://pandas.pydata.org/docs/user_guide/missing_data.html) — official
- [Working with text data](https://pandas.pydata.org/docs/user_guide/text.html) — official
- [Duplicate labels and drop_duplicates](https://pandas.pydata.org/docs/reference/api/pandas.DataFrame.drop_duplicates.html) — reference
