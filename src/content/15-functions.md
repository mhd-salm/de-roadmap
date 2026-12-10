id: functions
order: 15
title: String, Number & Date Functions
level: intermediate
icon: 🛠️
prereqs: types, select
keywords: upper lower trim substring replace split_part round ceil floor date_trunc extract age now to_char interval
summary: The built-in toolbox: clean and slice text, round numbers, and work with dates, times and intervals.

## explain
PostgreSQL ships with hundreds of built-in functions. These are the ones you'll reach for every day.

### Text functions
| Function | Example | Result |
|---|---|---|
| `UPPER(s)`, `LOWER(s)` | `UPPER('sql')` | `SQL` |
| `INITCAP(s)` | `INITCAP('hello world')` | `Hello World` |
| `LENGTH(s)` | `LENGTH('Postgres')` | `8` |
| `TRIM(s)`, `LTRIM`, `RTRIM` | `TRIM('  hi  ')` | `hi` |
| `SUBSTRING(s FROM start FOR len)` | `SUBSTRING('database' FROM 1 FOR 4)` | `data` |
| `LEFT(s, n)`, `RIGHT(s, n)` | `LEFT('Postgres', 4)` | `Post` |
| `POSITION(sub IN s)` | `POSITION('@' IN 'a@b.com')` | `2` |
| `REPLACE(s, from, to)` | `REPLACE('a-b-c', '-', '/')` | `a/b/c` |
| `SPLIT_PART(s, delim, n)` | `SPLIT_PART('a@b.com', '@', 2)` | `b.com` |
| `CONCAT(a, b, …)` | `CONCAT('a', NULL, 'b')` | `ab` (ignores NULL) |
| `CONCAT_WS(sep, …)` | `CONCAT_WS('-', '2024', '06')` | `2024-06` |
| `LPAD(s, n, fill)` | `LPAD('7', 3, '0')` | `007` |
| `REGEXP_REPLACE(s, pattern, repl)` | `REGEXP_REPLACE('a1b2', '[0-9]', '', 'g')` | `ab` |

String positions in SQL start at **1**, not 0.

### Number functions
| Function | Example | Result |
|---|---|---|
| `ROUND(x, d)` | `ROUND(2.567, 2)` | `2.57` |
| `CEIL(x)` / `FLOOR(x)` | `CEIL(2.1)`, `FLOOR(2.9)` | `3`, `2` |
| `TRUNC(x, d)` | `TRUNC(2.567, 1)` | `2.5` |
| `ABS(x)` | `ABS(-5)` | `5` |
| `MOD(a, b)` or `a % b` | `MOD(10, 3)` | `1` |
| `POWER(a, b)`, `SQRT(x)` | `POWER(2, 10)` | `1024` |
| `GREATEST(…)`, `LEAST(…)` | `GREATEST(3, 9, 4)` | `9` |
| `RANDOM()` | | a random number from 0 up to (not including) 1 |

### Date and time functions
| Function | What it does |
|---|---|
| `CURRENT_DATE`, `now()` / `CURRENT_TIMESTAMP` | today / the current moment (now() is fixed for the whole transaction) |
| `EXTRACT(field FROM d)` | pull out a part: `YEAR`, `MONTH`, `DAY`, `DOW` (0 = Sunday), `QUARTER`, `EPOCH`… |
| `date_trunc('month', d)` | round **down** to the start of the year/month/week/day/hour |
| `AGE(a, b)` | the difference as an interval in years/months/days |
| `d + INTERVAL '3 days'` | add or subtract intervals |
| `TO_CHAR(d, 'DD Mon YYYY')` | format a date or number as text |
| `TO_DATE('15/06/2024', 'DD/MM/YYYY')` | parse text into a date |
| `make_date(2024, 6, 15)` | build a date from parts |
| `generate_series(start, stop, step)` | produce a series of numbers or dates (a set-returning function) |

### Formatting with TO_CHAR
Common patterns: `YYYY` year, `MM` month number, `Mon`/`Month` month name, `DD` day, `Dy`/`Day` weekday, `HH24:MI:SS` time. Numbers too: `TO_CHAR(1234.5, 'FM9,999.00')` → `1,234.50`.

## analogy
Functions are the **tools on a workbench**: scissors for text (SUBSTRING, SPLIT_PART), a ruler for numbers (ROUND, CEIL), and a calendar for dates (date_trunc, AGE). You put a value in, and a shaped value comes out.

## syntax
```sql
SELECT function_name(arguments) AS alias FROM table;
-- functions can be nested:
SELECT UPPER(LEFT(TRIM(name), 3)) FROM products;
```

## realWorld
Cleaning imported data (TRIM, LOWER, REGEXP_REPLACE), extracting email domains, monthly reports (date_trunc), customer age or tenure (AGE), formatting invoices (TO_CHAR) and filling date gaps in charts (generate_series). These come up constantly in analytics and data-engineering work.

## takeaways
- Text positions start at 1; `CONCAT` ignores NULLs, but `||` doesn't.
- `ROUND`, `CEIL`, `FLOOR` and `TRUNC` behave differently. Know which one you need.
- `date_trunc` is the go-to for grouping by period.
- `EXTRACT` pulls out parts; `TO_CHAR` formats as text.
- `generate_series` creates rows of numbers or dates.

## example: Cleaning and slicing text
```sql
SELECT email,
       SPLIT_PART(email, '@', 1) AS username,
       SPLIT_PART(email, '@', 2) AS domain,
       UPPER(LEFT(first_name, 1)) || '.' AS initial,
       LENGTH(first_name || last_name) AS name_chars
FROM customers
WHERE email IS NOT NULL;
```

## example: Replace and pad
```sql
SELECT name,
       REPLACE(name, ' ', '_')          AS slug,
       'P-' || LPAD(product_id::text, 4, '0') AS sku,
       INITCAP(LOWER(category))         AS category_nice
FROM products;
```

## example: Rounding family
```sql
SELECT x,
       ROUND(x)    AS round,
       ROUND(x, 1) AS round_1,
       CEIL(x)     AS ceil,
       FLOOR(x)    AS floor,
       TRUNC(x, 1) AS trunc_1
FROM (VALUES (2.45), (-2.45), (7.5)) AS t(x);
```
Notice how CEIL and FLOOR handle negative numbers.

## example: EXTRACT and date_trunc
```sql
SELECT order_date,
       EXTRACT(YEAR FROM order_date)    AS year,
       EXTRACT(QUARTER FROM order_date) AS quarter,
       EXTRACT(DOW FROM order_date)     AS day_of_week,
       date_trunc('month', order_date)::date AS month_start
FROM orders
ORDER BY order_date
LIMIT 6;
```

## example: Age and tenure
```sql
SELECT name, hire_date,
       AGE(DATE '2025-01-01', hire_date) AS tenure,
       EXTRACT(YEAR FROM AGE(DATE '2025-01-01', hire_date))::int AS full_years
FROM employees
ORDER BY hire_date;
```
A fixed date is used instead of `CURRENT_DATE` so the result never changes.

## example: Formatting with TO_CHAR
```sql
SELECT order_id,
       TO_CHAR(order_date, 'Dy, DD Mon YYYY') AS pretty_date,
       TO_CHAR(order_date, 'YYYY-"Q"Q')      AS year_quarter
FROM orders
LIMIT 5;
```

## example: generate_series to fill gaps
```sql
SELECT m::date AS month,
       COUNT(o.order_id) AS orders
FROM generate_series(DATE '2024-01-01', DATE '2024-12-01', INTERVAL '1 month') AS m
LEFT JOIN orders o ON date_trunc('month', o.order_date) = m
GROUP BY m
ORDER BY m;
```
Months with no orders still appear, with 0. This is perfect for charts.

## challenge: easy
Show each customer's `email` **domain** (the part after `@`) as `domain`, for customers who have an email.

### solution
```sql
SELECT SPLIT_PART(email, '@', 2) AS domain FROM customers WHERE email IS NOT NULL;
```

## challenge: medium
Show each product's `name` and its `price` rounded **up** to the next whole number as `price_ceiling`.

### solution
```sql
SELECT name, CEIL(price) AS price_ceiling FROM products;
```

## challenge: medium
Show `order_id` and the **month name** of each order's date (e.g. `January`), as `month_name`. Use TO_CHAR with the `FMMonth` pattern (`FM` removes padding spaces).

### solution
```sql
SELECT order_id, TO_CHAR(order_date, 'FMMonth') AS month_name FROM orders;
```

## challenge: hard ordered
How many customers signed up in each **quarter of 2023**? Show `quarter` (an integer 1–4) and `signups`, ordered by quarter.

### hint
Filter `EXTRACT(YEAR FROM signup_date) = 2023`, then group by `EXTRACT(QUARTER FROM signup_date)::int`.

### solution
```sql
SELECT EXTRACT(QUARTER FROM signup_date)::int AS quarter, COUNT(*) AS signups
FROM customers
WHERE EXTRACT(YEAR FROM signup_date) = 2023
GROUP BY quarter
ORDER BY quarter;
```

## quiz
### What does `SUBSTRING('PostgreSQL' FROM 1 FOR 4)` return?
- [ ] 'ostg'
- [x] 'Post'
- [ ] 'Postg'
- [ ] 'SQL'
> Positions start at 1; take 4 characters.

### `FLOOR(-2.5)` is…
- [ ] -2
- [x] -3
- [ ] -2.5
- [ ] 2
> FLOOR rounds **down** toward negative infinity, so −2.5 becomes −3. (TRUNC would give −2.)

### Which function rounds a timestamp down to the start of its month?
- [ ] EXTRACT(MONTH FROM ts)
- [x] date_trunc('month', ts)
- [ ] TO_CHAR(ts, 'MM')
- [ ] ROUND(ts, 'month')
> `date_trunc` returns a timestamp at the start of the period. EXTRACT returns just the number.

### `CONCAT('a', NULL, 'b')` returns…
- [x] 'ab'
- [ ] NULL
- [ ] 'aNULLb'
- [ ] An error
> CONCAT treats NULL as an empty string. `'a' || NULL || 'b'` would be NULL.

## mistake: Grouping by EXTRACT(MONTH) across years
`GROUP BY EXTRACT(MONTH FROM d)` merges January 2023 with January 2024. Use `date_trunc('month', d)` or group by year *and* month.

## mistake: Using functions on indexed columns in WHERE
`WHERE LOWER(email) = 'x'` can't use a normal index on `email`. Create an expression index (`CREATE INDEX ON customers (LOWER(email))`) or compare differently. More in the Indexes topic.

## mistake: Formatting too early
`TO_CHAR` returns **text**, so sorting by it sorts alphabetically ("April" before "January"). Sort by the real date and format only for display.

## study
- Keep the tables from the Learn tab open and try each function on real columns.
- Clean a messy string in the Lab: `SELECT TRIM(LOWER('  HeLLo@Mail.COM  '))`.
- Build a monthly calendar report with generate_series + LEFT JOIN.
- Do the Practice tasks.
- Bookmark the docs function chapters; you'll look things up there forever.

## resources
- [String Functions and Operators](https://www.postgresql.org/docs/current/functions-string.html) — official reference
- [Mathematical Functions](https://www.postgresql.org/docs/current/functions-math.html) — official reference
- [Date/Time Functions](https://www.postgresql.org/docs/current/functions-datetime.html) — EXTRACT, date_trunc, AGE…
- [Formatting Functions (TO_CHAR)](https://www.postgresql.org/docs/current/functions-formatting.html) — all the patterns
- [Set Returning Functions (generate_series)](https://www.postgresql.org/docs/current/functions-srf.html) — official docs
