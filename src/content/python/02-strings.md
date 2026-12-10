id: py-strings
order: 2
title: Strings & Text Processing
level: beginner
icon: 🔤
prereqs: py-basics
keywords: str string slicing index split join strip replace upper lower startswith find in format f-string escape raw
summary: Index, slice, clean, split and join text, which is most of the work when parsing raw data.

## explain
A string (`str`) is an **immutable sequence of characters**. Immutable means string methods never change the original: they always **return a new string**.

### Indexing and slicing
```python
s = "PostgreSQL"
s[0]      # 'P'      first character
s[-1]     # 'L'      last character
s[0:4]    # 'Post'   start included, end excluded
s[4:]     # 'greSQL' from index 4 to the end
s[::-1]   # 'LQSergtsoP' reversed (step -1)
len(s)    # 10
```
Slices never raise errors when they go past the end; indexing past the end raises `IndexError`.

### The methods you will use every day
| Method | What it does |
|---|---|
| `s.strip()` / `lstrip()` / `rstrip()` | Remove whitespace (or given characters) from the ends |
| `s.lower()` / `upper()` / `title()` | Change case (`casefold()` for caseless matching) |
| `s.split(sep)` | Split into a **list** (no argument = split on any run of whitespace) |
| `sep.join(list)` | Join a list of strings with `sep` between them |
| `s.replace(old, new)` | Replace every occurrence |
| `s.startswith(x)` / `endswith(x)` | Test prefix/suffix (accepts a tuple of options) |
| `s.find(x)` | Index of first match, or `-1` (`index()` raises instead) |
| `s.count(x)` | Number of non-overlapping matches |
| `x in s` | Substring test |
| `s.isdigit()`, `isalpha()`, `isspace()` | Character tests |
| `s.removeprefix(p)` / `removesuffix(p)` | Remove an exact prefix/suffix (Python 3.9+) |
| `s.zfill(n)`, `ljust(n)`, `rjust(n)` | Padding |

### Quotes, escapes and raw strings
`'single'` and `"double"` quotes are the same. Inside strings, `\n` is a newline and `\t` a tab. A **raw string** `r"C:\new\data"` keeps backslashes literally, which you want for Windows paths and regular expressions. Triple quotes `"""..."""` span several lines.

### Strings are sequences
You can loop over characters (`for ch in s:`), use `in`, and compare strings (alphabetically, by Unicode code point, so `"Z" < "a"`).

## analogy
A string is like text carved in stone: you cannot change a letter in place, but you can carve a new stone with the change. `s.upper()` hands you a new stone; `s` itself is untouched unless you write `s = s.upper()`.

## realWorld
Raw data is full of messy text: `"  alice@Example.COM "`, `"London, UK"`, `"EUR 1.234,50"`, codes with prefixes like `"SKU-00042"`. Cleaning with `strip`, `lower`, `split`, `replace` and slicing is the first step of almost every ingestion job, and the same methods exist on pandas columns as `df["col"].str.strip()` and friends.

## takeaways
- Strings are immutable: methods **return** new strings, so assign the result.
- Slices are `[start:stop:step]`, with `stop` excluded; negative indexes count from the end.
- `split()` turns text into a list; `"sep".join(list)` turns a list back into text.
- `strip()` and `lower()` before comparing values from different sources.
- Use raw strings (`r"..."`) for Windows paths and regex patterns.

## example: Slicing
```python
order_code = "ORD-2024-000123"
print(order_code[:3])
print(order_code[4:8])
print(order_code[-6:])
print(int(order_code[-6:]))
print(order_code[::-1])
```
Fixed-width codes are easy to cut with slices. `int("000123")` drops the leading zeros, so keep IDs as strings if the zeros matter.

## example: Cleaning messy values
```python
raw_email = "   Alice.Johnson@Example.COM  "
clean = raw_email.strip().lower()
print(repr(raw_email))
print(repr(clean))
print(clean.endswith("@example.com"))
user, domain = clean.split("@")
print(user, "|", domain)
```
Methods can be **chained** because each returns a new string. `repr()` shows the quotes, so you can see the hidden spaces. Unpacking `a, b = s.split("@")` works when there are exactly two parts.

## example: split and join
```python
line = "1,Alice,Johnson,alice@example.com,New York,USA"
fields = line.split(",")
print(fields)
print(len(fields), fields[1])
print(" | ".join(fields[1:3]))
print("  many   spaces here ".split())
print("a,b,,c".split(","))
```
`split()` with no argument splits on any run of whitespace and ignores the ends; `split(",")` keeps empty fields (`''`). Real CSV can contain commas **inside quotes**, so use the `csv` module (later lesson) for real CSV files.

## example: Searching and replacing
```python
text = "Order shipped. Order delivered. Order closed."
print(text.count("Order"))
print(text.find("delivered"), text.find("lost"))
print("shipped" in text)
print(text.replace("Order", "Parcel", 1))
print("SKU-00042".removeprefix("SKU-"))
print("report_2024.csv".endswith((".csv", ".tsv")))
```
`find` returns `-1` when there is no match. `replace` takes an optional maximum count. `endswith` accepts a tuple to test several options at once.

## example: Padding and alignment
```python
rows = [("Mouse", 24.99), ("Monitor", 279.99), ("Pen", 8.99)]
for name, price in rows:
    print(name.ljust(10, "."), str(price).rjust(8))
print("42".zfill(6))
```
`ljust`/`rjust` pad to a width, which is useful for quick text reports. `zfill` pads numbers with zeros.

## challenge: easy
Clean the variable `raw` so that a new variable `email` holds the address with surrounding spaces removed and everything in lower case.

### starter
```python
raw = "  Grace.Kim@Example.com "
```

### hint
Chain `.strip()` and `.lower()`.

### solution
```python
raw = "  Grace.Kim@Example.com "
email = raw.strip().lower()
```

### check
```python
print(repr(email))
```

### explain
Methods return new strings, so the result must be stored in `email`.

## challenge: medium
`line` is one row of a pipe-separated file. Create:
- `name`: the first and last name joined by one space (`"Hiro Tanaka"`)
- `country`: the last field, in UPPER case

### starter
```python
line = "8|Hiro|Tanaka|hiro@example.com|Tokyo|Japan"
```

### hint
`parts = line.split("|")`, then use indexes `1`, `2` and `-1`.

### solution
```python
line = "8|Hiro|Tanaka|hiro@example.com|Tokyo|Japan"
parts = line.split("|")
name = parts[1] + " " + parts[2]
country = parts[-1].upper()
```

### check
```python
print(name)
print(country)
```

### explain
`split("|")` gives a list of 6 strings. Negative index `-1` is the last one.

## challenge: medium
Write a function `mask_email(email)` that keeps the first character of the part before `@`, replaces the rest of that part with `***`, and keeps the domain. For example `mask_email("alice@example.com")` returns `"a***@example.com"`.

### starter
```python
def mask_email(email):
    ...
```

### hint
Split once on `"@"`: `user, domain = email.split("@", 1)`, then return `user[0] + "***@" + domain`.

### solution
```python
def mask_email(email):
    user, domain = email.split("@", 1)
    return user[0] + "***@" + domain
```

### check
```python
print(mask_email("alice@example.com"))
print(mask_email("bob@shop.co.uk"))
```

### explain
Masking personal data like emails is common before sharing data. `split("@", 1)` splits at most once.

## quiz
### What does `"PostgreSQL"[1:4]` return?
- [ ] `"Pos"`
- [x] `"ost"`
- [ ] `"ostg"`
- [ ] `"o"`
> Index 1 is included and index 4 is excluded: characters 1, 2, 3.

### After `s = " hi "; s.strip()`, what is `s`?
- [x] `" hi "`
- [ ] `"hi"`
- [ ] `None`
- [ ] An error
> Strings are immutable. `strip()` returns a new string; `s` is unchanged unless you assign `s = s.strip()`.

### What does `"a,b,,c".split(",")` return?
- [ ] `['a', 'b', 'c']`
- [x] `['a', 'b', '', 'c']`
- [ ] `['a,b,,c']`
- [ ] `['a', 'b', None, 'c']`
> With an explicit separator, empty fields are kept as empty strings.

### How do you join `["a", "b", "c"]` into `"a-b-c"`?
- [ ] `["a", "b", "c"].join("-")`
- [x] `"-".join(["a", "b", "c"])`
- [ ] `join("-", ["a", "b", "c"])`
- [ ] `"a" + "b" + "c"`
> `join` is a method of the **separator** string.

## mistake: Forgetting to assign the result
`name.strip()` on its own line does nothing useful. Write `name = name.strip()`.

## mistake: Splitting real CSV with split(",")
A field like `"Gel Pens, 10 pack"` contains a comma inside quotes, so `split(",")` breaks it into two fields. Use `csv.reader` or pandas for real CSV files.

## mistake: Windows paths without raw strings
In `"C:\new\table.csv"`, `\n` and `\t` become a newline and a tab. Use `r"C:\new\table.csv"`, forward slashes, or `pathlib`.

## study
- Practise slicing on your own name and on a date string like `"2024-07-04"` (get the year, month and day).
- Take 5 messy example emails/names and write the cleaning code for each.
- Open the official list of string methods and try 5 methods you have not used yet.

## resources
- [String methods](https://docs.python.org/3/library/stdtypes.html#string-methods) — official reference
- [Text Sequence Type: str](https://docs.python.org/3/library/stdtypes.html#text-sequence-type-str)
