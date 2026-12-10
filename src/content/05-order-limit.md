id: order-limit
order: 5
title: Sorting & Limiting
level: beginner
icon: ↕️
prereqs: where
keywords: order by asc desc limit offset fetch nulls first last pagination top-n
summary: Sort results with ORDER BY, pick the top N with LIMIT, and page through data with OFFSET.

## explain
### ORDER BY
Without `ORDER BY` the order of rows is **not defined**. Add it whenever order matters:
```sql
SELECT name, price FROM products ORDER BY price;        -- ascending (default)
SELECT name, price FROM products ORDER BY price DESC;   -- descending
```
- `ASC` (ascending, the default): smallest → largest, A → Z, oldest → newest.
- `DESC`: the reverse.

### Sorting by several columns
```sql
ORDER BY category ASC, price DESC
```
Rows are sorted by `category` first; **within the same category**, they are sorted by price, highest first. Each column has its own direction.

### What you can sort by
- A column, even one that isn't in the SELECT list.
- An **output alias**: `SELECT price * stock AS value … ORDER BY value DESC`.
- An expression: `ORDER BY LENGTH(name)`.
- A column position: `ORDER BY 2` (the second output column). It works, but it's fragile, so avoid it in real code.

### NULLs in sorting
In PostgreSQL, NULLs sort as if **larger than every value**: last in `ASC`, first in `DESC`. Override that with `NULLS FIRST` / `NULLS LAST`:
```sql
ORDER BY city ASC NULLS FIRST
```

### LIMIT and OFFSET
```sql
SELECT ... ORDER BY price DESC LIMIT 3;            -- top 3
SELECT ... ORDER BY customer_id LIMIT 5 OFFSET 10; -- rows 11–15
```
- `LIMIT n` returns at most *n* rows.
- `OFFSET m` skips the first *m* rows.
- The SQL-standard spelling is `OFFSET 10 ROWS FETCH FIRST 5 ROWS ONLY`. PostgreSQL supports both.
- **Always use ORDER BY with LIMIT**, otherwise "the first 3" is a random 3.

### Ties
If two rows have the same sort value, their relative order is undefined. Add a **tie-breaker** column (usually the primary key) to make results deterministic: `ORDER BY price DESC, product_id`. `FETCH FIRST 3 ROWS WITH TIES` also includes any rows that tie with the last one.

### Pagination performance
`OFFSET 100000` still makes the database read and throw away 100,000 rows. For deep pages, use **keyset pagination**: `WHERE id > last_seen_id ORDER BY id LIMIT 20`.

## analogy
`ORDER BY` is lining people up by height, and `LIMIT 3` is taking the first three people in the line. If you don't line them up first, "the first three" are whoever happened to be standing nearest the door.

## syntax
```sql
SELECT columns FROM table
[WHERE ...]
ORDER BY expr [ASC|DESC] [NULLS FIRST|LAST] [, ...]
[LIMIT n] [OFFSET m];
```

## realWorld
"Top 10 best-selling products", "latest 20 orders", "page 3 of the search results": all of these are ORDER BY + LIMIT/OFFSET. Leaderboards, news feeds and admin tables rely on them constantly.

## takeaways
- No `ORDER BY` = no guaranteed order.
- `ASC` is the default; each sort column can have its own direction.
- You can sort by aliases, expressions, and columns that aren't selected.
- NULLs sort last in ASC, first in DESC; change that with `NULLS FIRST/LAST`.
- `LIMIT` without `ORDER BY` gives arbitrary rows.

## example: Most expensive first
```sql
SELECT name, price
FROM products
ORDER BY price DESC;
```

## example: Multi-column sort
```sql
SELECT category, name, price
FROM products
ORDER BY category ASC, price DESC;
```
Inside each category, the priciest item comes first.

## example: Top 3 with LIMIT
```sql
SELECT name, price
FROM products
ORDER BY price DESC, product_id
LIMIT 3;
```
`product_id` is a tie-breaker. Office Chair and the Headphones both cost 199.00.

## example: Pagination with OFFSET
```sql
SELECT customer_id, first_name
FROM customers
ORDER BY customer_id
LIMIT 5 OFFSET 5;
```
"Page 2" when each page holds 5 rows.

## example: Sorting by an alias
```sql
SELECT name, price * stock AS stock_value
FROM products
ORDER BY stock_value DESC;
```
Aliases *are* visible in ORDER BY because it runs after SELECT.

## example: Controlling NULL placement
```sql
SELECT first_name, city
FROM customers
ORDER BY city NULLS FIRST;
```

## example: FETCH ... WITH TIES
```sql
SELECT name, price
FROM products
ORDER BY price DESC
FETCH FIRST 3 ROWS WITH TIES;
```
Asks for 3 rows but returns 4: the 3rd row (199.00) ties with the 4th, so both are included. With plain `LIMIT 3` one of them would be cut off arbitrarily.

## challenge: easy ordered
List all customers' `first_name` and `signup_date`, **newest signup first**.

### solution
```sql
SELECT first_name, signup_date FROM customers ORDER BY signup_date DESC;
```

## challenge: easy ordered
Show the `name` and `price` of the **5 cheapest** products, cheapest first.

### solution
```sql
SELECT name, price FROM products ORDER BY price ASC LIMIT 5;
```

## challenge: medium ordered
List employees (`department`, `name`, `salary`) sorted by department alphabetically, and within each department by salary from highest to lowest.

### solution
```sql
SELECT department, name, salary FROM employees ORDER BY department, salary DESC;
```

## challenge: hard ordered
Return **page 3** of orders when each page shows **4 orders**, ordered by `order_date` then `order_id`. Show `order_id` and `order_date`.

### hint
Page 3 skips the first 2 pages, i.e. 2 × 4 = 8 rows.

### solution
```sql
SELECT order_id, order_date FROM orders ORDER BY order_date, order_id LIMIT 4 OFFSET 8;
```

## quiz
### What order does `ORDER BY price` use by default?
- [x] Ascending
- [ ] Descending
- [ ] Insertion order
- [ ] Random
> `ASC` is the default.

### In PostgreSQL, where do NULLs appear with `ORDER BY city DESC`?
- [x] First
- [ ] Last
- [ ] They are removed
- [ ] Randomly
> NULLs sort as larger than any value: last in ASC, so **first** in DESC.

### What does `LIMIT 10 OFFSET 20` return?
- [ ] Rows 10–20
- [ ] Rows 20–30
- [x] Rows 21–30
- [ ] The first 30 rows
> It skips 20 rows, then returns the next 10 (rows 21 through 30).

### Why is `SELECT * FROM products LIMIT 1` without ORDER BY risky?
- [ ] It's a syntax error
- [x] Which row you get is not guaranteed
- [ ] It always returns the last row
- [ ] LIMIT requires OFFSET
> Without ORDER BY, the database may return any row, and it can change from one run to the next.

## mistake: ORDER BY before WHERE
The clauses must be written in order: `SELECT … FROM … WHERE … GROUP BY … HAVING … ORDER BY … LIMIT`. Putting ORDER BY before WHERE is a syntax error.

## mistake: Thinking DESC applies to every column
In `ORDER BY category, price DESC`, only `price` is descending; `category` is still ascending. Write `DESC` after each column that needs it.

## mistake: Pagination without a unique tie-breaker
If many rows share an `order_date`, `ORDER BY order_date LIMIT 4 OFFSET 4` can show the same row on two pages or skip one. Add the primary key: `ORDER BY order_date, order_id`.

## study
- Predict the first and last row before running each example.
- Build a little "pager": run page 1, 2 and 3 of products with LIMIT 4 and OFFSET.
- Compare `LIMIT 3` with `FETCH FIRST 3 ROWS WITH TIES` when there are ties.
- Read the docs page on sorting rows and LIMIT/OFFSET.
- Explain keyset pagination in your Notes and write an example with `WHERE product_id > 4`.

## resources
- [Sorting Rows (ORDER BY)](https://www.postgresql.org/docs/current/queries-order.html) — official docs
- [LIMIT and OFFSET](https://www.postgresql.org/docs/current/queries-limit.html) — official docs
- [Use The Index, Luke: Paging Through Results](https://use-the-index-luke.com/no-offset) — why OFFSET gets slow
