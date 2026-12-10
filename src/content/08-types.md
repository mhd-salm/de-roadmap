id: types
order: 8
title: Data Types
level: intermediate
icon: 🔢
prereqs: dml
keywords: integer numeric text varchar boolean date timestamp timestamptz interval uuid serial identity cast
summary: Choose the right type for every column: numbers, text, booleans, dates/times, UUIDs and more.

## explain
Every column has a **data type**. The type decides which values are allowed, how much space they take, which operators work on them, and how they sort. Picking good types is the first step to a reliable database.

### Numbers
| Type | Use for | Notes |
|---|---|---|
| `smallint` | small whole numbers | 2 bytes, −32,768 to 32,767 |
| `integer` / `int` | most whole numbers | 4 bytes, about ±2.1 billion |
| `bigint` | very large counts/ids | 8 bytes |
| `numeric(p, s)` / `decimal` | **money**, exact values | exact; *p* total digits, *s* after the point |
| `real`, `double precision` | scientific measurements | **approximate** floating point |

Never store money in `real`/`double precision`: `0.1 + 0.2` isn't exactly `0.3` in floating point. Use `numeric(10,2)`.

### Text
| Type | Notes |
|---|---|
| `text` | any length. The usual choice in PostgreSQL |
| `varchar(n)` | text with a maximum length *n* (an error if longer) |
| `char(n)` | fixed length, padded with spaces. Rarely useful |

In PostgreSQL, `text` and `varchar` perform the same; use `varchar(n)` only when a maximum length is a real business rule.

### Boolean
`boolean` holds `TRUE`, `FALSE` or NULL. PostgreSQL also accepts input like `'yes'`, `'no'`, `'t'`, `'f'`, `'1'`, `'0'`.

### Date and time
| Type | Example | Notes |
|---|---|---|
| `date` | `2024-06-15` | calendar date only |
| `time` | `14:30:00` | time of day only |
| `timestamp` | `2024-06-15 14:30:00` | date + time, **no time zone** |
| `timestamptz` | `2024-06-15 14:30:00+00` | date + time, stored as UTC, shown in the session time zone |
| `interval` | `'3 days 2 hours'` | a length of time |

Recommendation: use **`timestamptz`** for real events (when something happened). Date arithmetic is natural: `order_date + 7` (date + integer days), `now() - interval '1 month'`, `date2 - date1` (an integer number of days).

### Other useful types
- `uuid`: globally unique identifiers (`gen_random_uuid()`).
- `jsonb`: JSON documents (covered in the Expert section).
- Arrays: any type can be an array, e.g. `text[]`.
- `bytea`: binary data.

### Auto-incrementing ids
- `SERIAL` / `BIGSERIAL`: the classic shortcut. It creates an integer column with a sequence default.
- `GENERATED ALWAYS AS IDENTITY`: the **modern SQL-standard** way. Prefer it in new tables.

### Casting
Convert between types with `::type` or `CAST(x AS type)`:
```sql
SELECT '2024-06-15'::date, '42'::int, 3.99::int, 10::numeric / 3;
```
Casting invalid input (`'abc'::int`) raises an error.

## analogy
Data types are like **containers in a kitchen**: you keep soup in a pot, eggs in a carton and spices in jars. Putting soup in the egg carton (text in a date column) makes a mess, so the database refuses. The right container also keeps things fresh and easy to find.

## syntax
```sql
CREATE TABLE example (
  id         INTEGER GENERATED ALWAYS AS IDENTITY,
  title      TEXT,
  code       VARCHAR(10),
  price      NUMERIC(10,2),
  in_stock   BOOLEAN,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

## realWorld
Choosing `numeric` for money prevents rounding errors in invoices; `timestamptz` keeps timestamps correct for users in different countries; `uuid` ids are used when records are created on many servers at once. Type mistakes are among the hardest bugs to fix later, because the data has to be migrated.

## takeaways
- Use `integer`/`bigint` for whole numbers, and `numeric` for money and exact decimals.
- `text` is the default string type in PostgreSQL.
- Prefer `timestamptz` for moments in time; `date` for calendar dates.
- `GENERATED ALWAYS AS IDENTITY` is the modern auto-increment.
- Cast with `::type`; dividing two integers gives an integer.

## example: Inspect the types of a table
```sql
SELECT column_name, data_type, numeric_precision, numeric_scale
FROM information_schema.columns
WHERE table_name = 'products'
ORDER BY ordinal_position;
```

## example: Floating point vs numeric
```sql
SELECT 0.1::double precision + 0.2::double precision = 0.3 AS float_equal,
       0.1::numeric + 0.2::numeric = 0.3            AS numeric_equal;
```
Floating point gives `false`; numeric gives `true`. This is why money uses numeric.

## example: Casting
```sql
SELECT '2024-06-15'::date      AS a_date,
       '42'::integer + 1       AS a_number,
       3.7::integer            AS rounded,
       10 / 3                  AS int_div,
       10::numeric / 3         AS numeric_div,
       pg_typeof(10::numeric / 3) AS its_type;
```
`pg_typeof()` tells you the type of any expression.

## example: Date arithmetic
```sql
SELECT order_id, order_date,
       order_date + 7                    AS expected_delivery,
       DATE '2024-12-31' - order_date    AS days_until_new_year,
       order_date + INTERVAL '1 month'   AS one_month_later
FROM orders
LIMIT 5;
```
date + integer = date; date − date = integer days; date + interval = timestamp.

## example: Booleans and UUIDs
```sql
SELECT 'yes'::boolean AS yes_value,
       'f'::boolean   AS f_value,
       gen_random_uuid() AS random_uuid;
```

## example: varchar length limit
```sql
SELECT 'hello'::varchar(3) AS cast_truncates;
```
An explicit *cast* to `varchar(3)` silently cuts the value to `'hel'`, but **inserting** a value that's too long into a `varchar(3)` column raises an error.

## challenge: easy
Return the type of the expression `price * stock` from the products table, using `pg_typeof`. Return one row only.

### hint
`SELECT pg_typeof(price * stock) FROM products LIMIT 1;`

### solution
```sql
SELECT pg_typeof(price * stock) FROM products LIMIT 1;
```

## challenge: medium
For each order show `order_id`, `order_date` and `days_since_order`: the number of days between `order_date` and **2025-01-01**.

### hint
Subtracting two dates gives an integer: `DATE '2025-01-01' - order_date`.

### solution
```sql
SELECT order_id, order_date, DATE '2025-01-01' - order_date AS days_since_order FROM orders;
```

## challenge: medium
Show each employee's `name` and their `salary` cast to an **integer**, plus the year they were hired as an integer column `hire_year`.

### hint
`salary::integer` and `EXTRACT(YEAR FROM hire_date)::int`.

### solution
```sql
SELECT name, salary::integer, EXTRACT(YEAR FROM hire_date)::int AS hire_year FROM employees;
```

## quiz
### Which type should store prices like 19.99?
- [ ] real
- [ ] double precision
- [x] numeric(10,2)
- [ ] integer
> `numeric` is exact. Floating-point types can't represent most decimal fractions exactly.

### What is `DATE '2024-03-10' - DATE '2024-03-01'`?
- [x] 9 (an integer)
- [ ] '9 days' (an interval)
- [ ] An error
- [ ] 2024-00-09
> Subtracting two `date` values gives the number of days as an integer.

### What is the modern, SQL-standard way to auto-generate ids?
- [ ] AUTO_INCREMENT
- [ ] SERIAL
- [x] GENERATED ALWAYS AS IDENTITY
- [ ] IDENTITY(1,1)
> `SERIAL` still works but is PostgreSQL-specific; identity columns are standard. AUTO_INCREMENT is MySQL; IDENTITY(1,1) is SQL Server.

### Which type stores a moment in time correctly across time zones?
- [ ] timestamp
- [x] timestamptz
- [ ] date
- [ ] time
> `timestamptz` normalises to UTC and converts to the session time zone when displayed.

## mistake: Storing dates as text
`'15/06/2024'` in a text column can't be sorted, compared or used in date maths correctly. Use `date`/`timestamptz`.

## mistake: Integer division surprises
`SELECT 5 / 2` gives `2`. For averages and ratios, cast one side: `5::numeric / 2` or `5 * 1.0 / 2`.

## mistake: Using float for money
Totals drift by fractions of a cent. Use `numeric`.

## study
- Run `pg_typeof()` on lots of expressions to build intuition (`1/2`, `1.0/2`, `now()`, `'a' || 'b'`).
- Create a table in the playground with one column of each main type, then insert valid and invalid values.
- Practise date maths: days between dates, adding intervals, `date_trunc` (next topics).
- Read the Data Types chapter overview table in the docs.
- Write a cheat sheet on a sticky note: "Which type for…" (money, name, birthday, event time, flag, id).

## resources
- [Data Types (overview table)](https://www.postgresql.org/docs/current/datatype.html) — official docs
- [Numeric Types](https://www.postgresql.org/docs/current/datatype-numeric.html) — integer, numeric, float
- [Date/Time Types](https://www.postgresql.org/docs/current/datatype-datetime.html) — official docs
- [Identity Columns](https://www.postgresql.org/docs/current/ddl-identity-columns.html) — GENERATED AS IDENTITY
- [Don't Do This (PostgreSQL wiki)](https://wiki.postgresql.org/wiki/Don%27t_Do_This) — common type mistakes, explained
