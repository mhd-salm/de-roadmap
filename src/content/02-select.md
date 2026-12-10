id: select
order: 2
title: SELECT Basics
level: beginner
icon: 🔍
prereqs: intro
keywords: columns alias as expression concatenation
summary: Pick columns, rename them with aliases, and compute new values with expressions.

## explain
`SELECT` is the statement for **reading data**. It never changes anything in the database, so you can experiment freely.

### Choosing columns
```sql
SELECT first_name, last_name FROM customers;
```
- List the columns you want, separated by commas, in the order you want them shown.
- `SELECT *` returns every column. It's handy for exploring, but avoid it in real applications: it fetches data you don't need, and your code can break when someone adds a column.

### Expressions
Each item in the select list can be any **expression**, not just a column:

- Arithmetic: `price * 1.2`, `quantity * unit_price`
- String concatenation with `||`: `first_name || ' ' || last_name`
- Function calls: `UPPER(name)`, `ROUND(price, 0)`, `LENGTH(email)`
- Literal values: `'fixed text'`, `42`, `TRUE`

### Aliases with AS
An **alias** gives an output column (or a table) a new name:
```sql
SELECT price * 1.2 AS price_with_tax FROM products;
```
- `AS` is optional (`price * 1.2 price_with_tax` also works), but writing it is clearer.
- If the alias has spaces or capitals, double-quote it: `AS "Price With Tax"`.
- Without an alias PostgreSQL makes up a name such as `?column?`.
- **Table aliases** make long queries shorter: `FROM customers AS c` and then `c.first_name`.

### Logical order of evaluation
You *write* `SELECT … FROM …`, but the database logically processes **FROM first**, then `WHERE`, `GROUP BY`, `HAVING`, then `SELECT`, then `ORDER BY`, then `LIMIT`. This explains several rules you'll meet later. For example, a column alias defined in `SELECT` can be used in `ORDER BY` but **not** in `WHERE`.

### Type casts
PostgreSQL lets you convert a value's type with `::` or the standard `CAST(... AS ...)`:
```sql
SELECT '42'::integer, CAST(3.7 AS integer);   -- 42, 4  (rounds)
```

## analogy
Think of a table as a big filing cabinet. `SELECT` lets you take a **photocopy** of just the columns you care about, and you can write new calculated columns on the photocopy. The original files are never touched.

## syntax
```sql
SELECT expression [AS alias], ...
FROM table_name [AS table_alias];
```

## realWorld
Reports and dashboards are built from SELECTs that compute things like *full name*, *line total* (`quantity * unit_price`) or *price incl. tax*. APIs often select only the columns a screen needs, so pages load quickly.

## takeaways
- `SELECT` only reads; it never modifies data.
- Items in the select list can be columns, literals, or expressions.
- `||` joins strings together; `AS` renames output columns.
- `::type` casts a value to another type.
- `SELECT` is evaluated *after* `FROM` and `WHERE`, so aliases aren't visible in `WHERE`.

## example: Pick specific columns
```sql
SELECT name, category, price
FROM products;
```
Only three columns, in the order listed.

## example: Build a full name with ||
```sql
SELECT first_name || ' ' || last_name AS full_name, country
FROM customers;
```
`||` concatenates text. The `' '` adds a space between the two names.

## example: Calculated column
```sql
SELECT name,
       price,
       ROUND(price * 1.20, 2) AS price_with_vat
FROM products;
```
`ROUND(value, 2)` keeps two decimal places.

## example: Line totals in order_items
```sql
SELECT order_id, product_id, quantity, unit_price,
       quantity * unit_price AS line_total
FROM order_items;
```
Multiplying an integer by a numeric value gives a numeric result.

## example: Table alias and qualified columns
```sql
SELECT p.name, p.stock, p.stock * p.price AS stock_value
FROM products AS p;
```
`p.` says the column comes from the table aliased as `p`. This becomes essential once you join several tables.

## example: Functions on text
```sql
SELECT UPPER(last_name) AS shout, LOWER(email) AS mail, LENGTH(first_name) AS name_len
FROM customers;
```
For a NULL email, `LOWER(email)` is also NULL. Most functions return NULL when given NULL.

## challenge: easy
Show the `name` and `price` of every product.

### solution
```sql
SELECT name, price FROM products;
```

## challenge: easy
For every employee, show their `name` and their **monthly** salary (salary divided by 12), rounded to 2 decimals.

### hint
`ROUND(salary / 12, 2)`

### solution
```sql
SELECT name, ROUND(salary / 12, 2) AS monthly_salary FROM employees;
```

## challenge: medium
Show one column called `label` for each product in the format `Wireless Mouse (Electronics)`.

### hint
Concatenate with `||`: name, then `' ('`, then category, then `')'`.

### solution
```sql
SELECT name || ' (' || category || ')' AS label FROM products;
```

## challenge: medium
For every product show `name`, `stock`, and `stock_value` = `price * stock`.

### solution
```sql
SELECT name, stock, price * stock AS stock_value FROM products;
```

## quiz
### What does `SELECT *` do?
- [ ] Selects all rows that match a condition
- [x] Returns all columns of the table
- [ ] Multiplies every column
- [ ] Selects the first row only
> `*` in the select list is shorthand for **every column**. It has nothing to do with filtering rows.

### Which operator concatenates two strings in PostgreSQL?
- [ ] +
- [ ] &
- [x] ||
- [ ] .
> `||` is the SQL-standard concatenation operator. `'a' + 'b'` is an error in Postgres.

### Why does `SELECT price * 2 AS doubled FROM products WHERE doubled > 100;` fail?
- [ ] AS is not allowed in SELECT
- [x] WHERE is evaluated before SELECT, so the alias doesn't exist yet
- [ ] You cannot multiply prices
- [ ] Aliases must be in double quotes
> Logically, `FROM` → `WHERE` → … → `SELECT`. Repeat the expression in WHERE (`price * 2 > 100`) or use a subquery.

### What is the result of `SELECT 'abc' || NULL;`?
- [ ] 'abc'
- [ ] 'abcNULL'
- [x] NULL
- [ ] An error
> With `||`, any NULL makes the whole result NULL. Use `CONCAT('abc', NULL)`, which ignores NULLs, if you want `'abc'`.

## mistake: Using + to join text
`first_name + ' ' + last_name` works in SQL Server, but in PostgreSQL it's an error (*operator does not exist: text + unknown*). Use `||` or `CONCAT()`.

## mistake: Missing commas between columns
`SELECT name price FROM products` doesn't fail. It treats `price` as an **alias** for `name`! You get one column called *price* that contains names. Always check your commas.

## mistake: Ambiguous columns
Once you have more than one table, an unqualified `customer_id` may exist in both, giving *column reference is ambiguous*. Prefix it with the table name or alias: `o.customer_id`.

## study
- Run each example and then change it: add a column, rename an alias, use a different function.
- Rewrite the full-name example using `CONCAT(first_name, ' ', last_name)` and compare it with `||` when a value is NULL.
- Do all 4 Practice tasks without hints.
- Read the docs page on select lists and column labels.
- Write on a sticky note the logical order of a query: FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT.

## resources
- [Select Lists (official docs)](https://www.postgresql.org/docs/current/queries-select-lists.html) — column labels, expressions
- [SELECT reference](https://www.postgresql.org/docs/current/sql-select.html) — the complete syntax
- [String Functions](https://www.postgresql.org/docs/current/functions-string.html) — `||`, UPPER, LENGTH, CONCAT…
- [Type Casts](https://www.postgresql.org/docs/current/sql-expressions.html#SQL-SYNTAX-TYPE-CASTS) — `::` and CAST
