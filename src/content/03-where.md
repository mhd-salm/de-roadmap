id: where
order: 3
title: Filtering with WHERE
level: beginner
icon: 🧹
prereqs: select
keywords: and or not in between like ilike comparison filter
summary: Keep only the rows you want using comparisons, AND/OR/NOT, IN, BETWEEN and pattern matching.

## explain
`WHERE` filters rows **before** they reach the output. For each row the condition is evaluated, and only rows where it is **TRUE** are kept. Rows where it is FALSE *or NULL* are thrown out (more on NULL in the next topic).

### Comparison operators
| Operator | Meaning |
|---|---|
| `=` | equal (just one `=`, not `==`) |
| `<>` or `!=` | not equal |
| `<`, `>`, `<=`, `>=` | less / greater than (or equal) |

They work on numbers, text (alphabetical order), and dates: `order_date >= '2024-06-01'`.

### Combining conditions: AND, OR, NOT
- `a AND b`: both must be true
- `a OR b`: at least one must be true
- `NOT a`: flips true and false

**Precedence:** `NOT` is applied first, then `AND`, then `OR`. So
```sql
WHERE category = 'Home' OR category = 'Furniture' AND price > 100
```
means `Home OR (Furniture AND price > 100)`. **Use parentheses** to say what you mean.

### IN: match any value in a list
```sql
WHERE country IN ('UK', 'Ireland', 'France')
```
This is shorter than three ORs. `NOT IN (...)` excludes values (but be careful with NULLs, see the Mistakes tab).

### BETWEEN: an inclusive range
```sql
WHERE price BETWEEN 20 AND 100     -- same as price >= 20 AND price <= 100
```
Both ends are **included**. For timestamps, prefer `>= start AND < next_day` so you don't miss times later in the last day.

### LIKE and ILIKE: pattern matching
- `%` matches **any sequence** of characters (including none)
- `_` matches **exactly one** character
- `LIKE` is case-sensitive; `ILIKE` (PostgreSQL-specific) ignores case

```sql
WHERE name LIKE 'Desk%'        -- starts with "Desk"
WHERE email LIKE '%@example.com'
WHERE name ILIKE '%mouse%'     -- contains "mouse" in any case
WHERE first_name LIKE '_a%'    -- second letter is "a"
```
For powerful patterns PostgreSQL also has regular expressions: `name ~ '^[A-M]'` (case-sensitive) and `~*` (case-insensitive).

## analogy
`WHERE` is a **bouncer at the door** with a checklist. Each row walks up, the bouncer checks the condition, and only rows that clearly pass get in. "Maybe" (NULL) doesn't get in either.

## syntax
```sql
SELECT columns
FROM table
WHERE condition [AND|OR condition ...];
```

## realWorld
Every search box, filter panel and "orders from last month" report is a WHERE clause. Filtering early, in the database rather than in your app, means less data moves around and queries are faster, especially when indexes support the filter.

## takeaways
- Only rows where the condition is **TRUE** are returned.
- `AND` binds tighter than `OR`. Use parentheses.
- `IN (...)` is a neat list of ORs; `BETWEEN` includes both ends.
- `%` = any characters, `_` = one character; `ILIKE` ignores case.
- Text comparisons are case-sensitive: `'london' = 'London'` is false.

## example: Simple comparison
```sql
SELECT name, price
FROM products
WHERE price > 100;
```

## example: AND with dates
```sql
SELECT order_id, order_date, status
FROM orders
WHERE status = 'delivered'
  AND order_date >= '2024-06-01';
```
Date literals are written as strings in ISO format `'YYYY-MM-DD'`, and PostgreSQL converts them for the comparison.

## example: Parentheses change the answer
```sql
-- Home products of any price, plus Furniture over 300:
SELECT name, category, price FROM products
WHERE category = 'Home' OR category = 'Furniture' AND price > 300;

-- Home or Furniture, but only if over 300:
SELECT name, category, price FROM products
WHERE (category = 'Home' OR category = 'Furniture') AND price > 300;
```
"Run here" shows only the last result; "Open in Lab" shows both, one after the other. This is the most common WHERE bug.

## example: IN list
```sql
SELECT first_name, last_name, country
FROM customers
WHERE country IN ('UK', 'Ireland', 'France');
```

## example: BETWEEN is inclusive
```sql
SELECT name, price
FROM products
WHERE price BETWEEN 14 AND 32;
```
Products priced exactly 14.00 and 32.00 are included.

## example: Pattern matching
```sql
SELECT name FROM products WHERE name ILIKE '%desk%';
```
Matches "Standing Desk" and "Desk Lamp", whatever the capitalization.

## example: Regular expression
```sql
SELECT first_name FROM customers WHERE first_name ~ '^[A-E]';
```
`^` means "start of string" and `[A-E]` means one letter from A to E.

## challenge: easy
List the `name` and `stock` of products that are **out of stock** (stock is 0).

### solution
```sql
SELECT name, stock FROM products WHERE stock = 0;
```

## challenge: easy
Show `first_name`, `last_name` of customers from the **USA**.

### solution
```sql
SELECT first_name, last_name FROM customers WHERE country = 'USA';
```

## challenge: medium
List `order_id`, `order_date`, `status` for orders that are **pending or shipped** and were placed **in 2024 on or after April 1st**.

### hint
Use `IN ('pending','shipped')` and a date comparison, joined with AND.

### solution
```sql
SELECT order_id, order_date, status
FROM orders
WHERE status IN ('pending', 'shipped')
  AND order_date >= '2024-04-01';
```

## challenge: medium
Find products (`name`, `category`, `price`) in the **Electronics** category priced **between 30 and 200** (inclusive).

### solution
```sql
SELECT name, category, price
FROM products
WHERE category = 'Electronics' AND price BETWEEN 30 AND 200;
```

## challenge: hard
Find the `first_name` and `email` of customers whose email address **starts with a vowel** (a, e, i, o, u). Ignore customers without an email.

### hint
Either `email ~ '^[aeiou]'` or several `LIKE 'a%' OR ...` conditions. Rows with a NULL email are dropped automatically. Why?

### solution
```sql
SELECT first_name, email
FROM customers
WHERE email ~ '^[aeiou]';
```

## quiz
### `WHERE a OR b AND c` is evaluated as…
- [ ] (a OR b) AND c
- [x] a OR (b AND c)
- [ ] Left to right, no precedence
- [ ] An error without parentheses
> `AND` has higher precedence than `OR`, just like × before + in maths.

### Which rows does `price BETWEEN 10 AND 20` include?
- [ ] 10 < price < 20
- [x] 10 ≤ price ≤ 20
- [ ] 10 ≤ price < 20
- [ ] 10 < price ≤ 20
> BETWEEN is **inclusive** on both ends.

### Which pattern matches exactly 3-letter names?
- [ ] LIKE '%%%'
- [x] LIKE '___'
- [ ] LIKE '3%'
- [ ] LIKE '%_%'
> Each `_` matches exactly one character, so three underscores match exactly three characters.

### How do you search case-insensitively for "mouse" anywhere in a name?
- [ ] name LIKE '%mouse%'
- [x] name ILIKE '%mouse%'
- [ ] name = 'mouse'
- [ ] name IN ('mouse')
> `ILIKE` is PostgreSQL's case-insensitive LIKE. `LOWER(name) LIKE '%mouse%'` is the portable alternative.

## mistake: Using == for equality
SQL uses a single `=`. `WHERE price == 10` is a syntax error.

## mistake: Forgetting parentheses with OR
`WHERE status = 'pending' OR status = 'shipped' AND customer_id = 1` returns *all* pending orders, from every customer. Write `(status = 'pending' OR status = 'shipped') AND customer_id = 1`, or use `IN`.

## mistake: NOT IN with a NULL in the list
`WHERE x NOT IN (1, 2, NULL)` returns **no rows at all**, because `x <> NULL` is NULL (unknown), never TRUE. Avoid NULLs inside NOT IN lists and subqueries, or use `NOT EXISTS`.

## mistake: BETWEEN with timestamps
`created_at BETWEEN '2024-01-01' AND '2024-01-31'` misses everything after midnight on Jan 31. Use `created_at >= '2024-01-01' AND created_at < '2024-02-01'`.

## study
- Predict how many rows each example returns before running it.
- Write the same filter three ways: with OR, with IN, and (for ranges) with BETWEEN versus >= and <=.
- Play with `LIKE` patterns on product names: starts with, ends with, contains, exactly N letters.
- Read the docs on comparison operators and pattern matching.
- In your own database, create a small table and practise filters on it.

## resources
- [Comparison Functions and Operators](https://www.postgresql.org/docs/current/functions-comparison.html) — =, <>, BETWEEN, IS DISTINCT FROM
- [Pattern Matching](https://www.postgresql.org/docs/current/functions-matching.html) — LIKE, ILIKE, SIMILAR TO, regex
- [Logical Operators](https://www.postgresql.org/docs/current/functions-logical.html) — AND, OR, NOT truth tables
- [Operator Precedence](https://www.postgresql.org/docs/current/sql-syntax-lexical.html#SQL-PRECEDENCE) — official table
