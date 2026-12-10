id: null
order: 4
title: Working with NULL
level: beginner
icon: ❓
prereqs: where
keywords: is null coalesce nullif three-valued logic unknown
summary: NULL means "unknown or missing". Learn three-valued logic, IS NULL, COALESCE and NULLIF.

## explain
`NULL` is a special marker meaning **"no value / unknown"**. It is *not* zero, *not* an empty string `''`, and *not* false. In our sample data, some customers have a NULL `city` or `email`.

### Three-valued logic
Because NULL means *unknown*, any comparison with NULL gives **NULL (unknown)**, not TRUE or FALSE:

| Expression | Result |
|---|---|
| `NULL = NULL` | NULL |
| `NULL <> 5` | NULL |
| `NULL + 10` | NULL |
| `TRUE AND NULL` | NULL |
| `FALSE AND NULL` | FALSE (false whatever the unknown is) |
| `TRUE OR NULL` | TRUE (true whatever the unknown is) |
| `NOT NULL` | NULL |

`WHERE` only keeps rows where the condition is **TRUE**, so `WHERE city = NULL` returns *nothing*, ever.

### Testing for NULL
```sql
WHERE city IS NULL
WHERE city IS NOT NULL
```
PostgreSQL also has `IS DISTINCT FROM`, a NULL-safe "not equal": `a IS DISTINCT FROM b` is TRUE when exactly one is NULL, and FALSE when both are NULL.

### COALESCE: first non-NULL value
```sql
COALESCE(city, 'Unknown')            -- city, or 'Unknown' if city is NULL
COALESCE(phone, email, 'no contact') -- first one that isn't NULL
```

### NULLIF: turn a value into NULL
`NULLIF(a, b)` returns NULL if `a = b`, otherwise `a`. A classic use is avoiding division by zero:
```sql
SELECT total / NULLIF(count, 0)   -- NULL instead of an error when count = 0
```

### NULL in other places
- **Aggregates** like `SUM`, `AVG`, `COUNT(column)` *ignore* NULLs. `COUNT(*)` counts rows, NULLs included.
- **Sorting**: in ascending order, PostgreSQL puts NULLs **last** (they sort as larger than any value). You can control this with `NULLS FIRST` / `NULLS LAST`.
- **DISTINCT and GROUP BY** treat all NULLs as one group.
- **UNIQUE constraints** allow many NULLs by default, because NULLs are not considered equal to each other.

## analogy
NULL is a **sealed envelope**: something might be inside, but you don't know what. Is the envelope equal to 5? *Unknown.* Are two sealed envelopes equal? *Unknown.* You can only ask "is it sealed?", which is what `IS NULL` does.

## syntax
```sql
expr IS NULL | expr IS NOT NULL
expr IS DISTINCT FROM expr
COALESCE(value1, value2, ...)
NULLIF(value1, value2)
```

## realWorld
Real data is messy: optional form fields, unknown birthdays, products without a discount. Reports use `COALESCE` to show friendly defaults, data-quality checks count NULLs (`WHERE email IS NULL`), and `NULLIF` protects calculations from dividing by zero.

## takeaways
- NULL = unknown. It is not 0, not `''`, not false.
- Any comparison with NULL using `=`, `<>`, `<`… gives NULL, so the row is filtered out.
- Always use `IS NULL` / `IS NOT NULL`.
- `COALESCE` supplies a fallback; `NULLIF` turns a value into NULL.
- Aggregates ignore NULLs, except `COUNT(*)`.

## example: Find missing data
```sql
SELECT first_name, last_name, city
FROM customers
WHERE city IS NULL;
```

## example: The trap: = NULL returns nothing
```sql
SELECT first_name FROM customers WHERE city = NULL;
```
Zero rows, even though some cities are NULL, because `city = NULL` is never TRUE.

## example: Friendly defaults with COALESCE
```sql
SELECT first_name,
       COALESCE(city, '(unknown city)') AS city,
       COALESCE(email, 'no email on file') AS email
FROM customers;
```

## example: NULL arithmetic and logic
```sql
SELECT NULL + 1        AS plus,
       NULL = NULL     AS equals,
       NULL IS NULL    AS is_null,
       TRUE OR NULL    AS t_or_null,
       FALSE AND NULL  AS f_and_null;
```
An empty cell shows as `NULL` in the results grid.

## example: COUNT(*) vs COUNT(column)
```sql
SELECT COUNT(*)     AS all_customers,
       COUNT(city)  AS with_city,
       COUNT(email) AS with_email
FROM customers;
```
`COUNT(column)` skips NULLs. This is a quick way to measure missing data.

## example: Safe division with NULLIF
```sql
SELECT name, price, stock,
       price / NULLIF(stock, 0) AS price_per_unit_in_stock
FROM products;
```
For products with 0 stock, the result is NULL instead of a *division by zero* error.

## example: IS DISTINCT FROM
```sql
SELECT first_name, city
FROM customers
WHERE city IS DISTINCT FROM 'London';
```
Unlike `city <> 'London'`, this **also** returns customers whose city is NULL.

## challenge: easy
List the `first_name` and `last_name` of customers who have **no email address**.

### solution
```sql
SELECT first_name, last_name FROM customers WHERE email IS NULL;
```

## challenge: medium
Show every customer's `first_name` and a column `location` that holds their `city`, or their `country` when the city is missing.

### hint
`COALESCE(city, country)`

### solution
```sql
SELECT first_name, COALESCE(city, country) AS location FROM customers;
```

## challenge: medium
List `first_name`, `city` for all customers whose city is **not 'London'**, *including* customers whose city is unknown.

### hint
`city <> 'London'` drops the NULLs. Either add `OR city IS NULL` or use `IS DISTINCT FROM`.

### solution
```sql
SELECT first_name, city FROM customers WHERE city IS DISTINCT FROM 'London';
```

## challenge: hard
In a single row, return how many customers have a city (`with_city`) and how many don't (`without_city`).

### hint
`COUNT(city)` counts non-NULLs; `COUNT(*) - COUNT(city)` gives the NULLs.

### solution
```sql
SELECT COUNT(city) AS with_city, COUNT(*) - COUNT(city) AS without_city FROM customers;
```

## quiz
### What does `SELECT NULL = NULL;` return?
- [ ] TRUE
- [ ] FALSE
- [x] NULL
- [ ] An error
> Comparing two unknowns gives an unknown. Use `IS NOT DISTINCT FROM` for a NULL-safe equality.

### What is `COALESCE(NULL, NULL, 'c', 'd')`?
- [ ] NULL
- [x] 'c'
- [ ] 'd'
- [ ] 'cd'
> COALESCE returns the **first** argument that isn't NULL.

### A table has 10 rows; 3 have a NULL `phone`. What does `COUNT(phone)` return?
- [ ] 10
- [x] 7
- [ ] 3
- [ ] NULL
> `COUNT(column)` counts only non-NULL values. `COUNT(*)` would return 10.

### `FALSE AND NULL` evaluates to…
- [x] FALSE
- [ ] TRUE
- [ ] NULL
- [ ] An error
> If one side of AND is FALSE, the result is FALSE no matter what the unknown value is.

### What does `NULLIF(5, 5)` return?
- [ ] 5
- [ ] 0
- [x] NULL
- [ ] TRUE
> NULLIF returns NULL when both arguments are equal.

## mistake: Writing = NULL or <> NULL
These never match anything. Use `IS NULL` / `IS NOT NULL`.

## mistake: Thinking '' and NULL are the same
An empty string `''` is a known value (text of length 0). `WHERE email IS NULL` won't find `''`, and `WHERE email = ''` won't find NULLs.

## mistake: Losing rows with <>
`WHERE city <> 'London'` silently drops rows where city is NULL. Decide whether you want them, and add `OR city IS NULL` if you do.

## mistake: AVG over NULLs
`AVG(discount)` ignores NULL discounts. If NULL really means "no discount = 0", use `AVG(COALESCE(discount, 0))`. The two give different answers!

## study
- Fill in a truth table on paper for AND / OR / NOT with TRUE, FALSE, NULL, then check it in the Lab.
- Run the `= NULL` trap example and explain to yourself why it returns nothing.
- Find every column in the sample data that contains NULLs, using COUNT(*) - COUNT(col).
- Do the Practice tasks, then rewrite the third task using `OR city IS NULL`.
- Read the docs on comparison predicates and COALESCE/NULLIF.

## resources
- [Comparison Predicates (IS NULL, IS DISTINCT FROM)](https://www.postgresql.org/docs/current/functions-comparison.html) — official docs
- [Conditional Expressions (COALESCE, NULLIF)](https://www.postgresql.org/docs/current/functions-conditional.html) — official docs
- [Logical Operators truth tables](https://www.postgresql.org/docs/current/functions-logical.html) — official docs
