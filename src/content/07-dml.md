id: dml
order: 7
title: INSERT, UPDATE & DELETE
level: beginner
icon: ✏️
prereqs: null, order-limit
keywords: insert update delete returning upsert on conflict modify data
summary: Add, change and remove rows safely, and see the affected rows with RETURNING.

## explain
These three commands **change data** (DML: Data Manipulation Language). Unlike SELECT, their effects are permanent once committed, so learn the safety habits along with the syntax.

### INSERT: add rows
```sql
INSERT INTO products (name, category, price, stock)
VALUES ('Webcam', 'Electronics', 59.90, 40);
```
- List the columns, then give values in the **same order**.
- Columns you leave out get their **DEFAULT** (e.g. `SERIAL` ids get the next number) or NULL.
- Insert several rows at once: `VALUES (...), (...), (...)`.
- Insert the result of a query: `INSERT INTO archive SELECT * FROM orders WHERE ...`.

### UPDATE: change existing rows
```sql
UPDATE products
SET price = price * 0.9, stock = stock - 1
WHERE product_id = 1;
```
- `SET` can change several columns, using their current values.
- **The WHERE clause decides which rows change. Without it, every row changes.**

### DELETE: remove rows
```sql
DELETE FROM orders WHERE status = 'cancelled';
```
- Without WHERE, **all** rows are deleted (the table itself stays).
- `TRUNCATE table` empties a table faster, but can't be filtered.
- Foreign keys may block a delete (e.g. you can't delete a customer who still has orders) or cascade it (our `order_items` are deleted automatically with their order, thanks to `ON DELETE CASCADE`).

### RETURNING (PostgreSQL)
Any INSERT, UPDATE or DELETE can return the rows it affected:
```sql
INSERT INTO customers (...) VALUES (...) RETURNING customer_id;
UPDATE products SET stock = 0 WHERE ... RETURNING name, stock;
```
This is very useful for getting a newly generated id.

### Upsert: INSERT ... ON CONFLICT
Insert a row, or do something else if it would break a unique constraint:
```sql
INSERT INTO customers (first_name, last_name, email, country, signup_date)
VALUES ('Alice', 'Johnson', 'alice@example.com', 'USA', CURRENT_DATE)
ON CONFLICT (email) DO UPDATE SET country = EXCLUDED.country;
```
`EXCLUDED` refers to the row you tried to insert. `ON CONFLICT DO NOTHING` simply skips it.

### The safety habit: test with a transaction
```sql
BEGIN;
DELETE FROM orders WHERE status = 'cancelled' RETURNING *;
-- look at what happened…
ROLLBACK;   -- undo it   (or COMMIT; to keep it)
```
Many examples here use `BEGIN … ROLLBACK` so your sample data stays intact. Transactions get a full topic later.

## analogy
INSERT is **adding a new card** to the filing cabinet, UPDATE is **editing cards** that match a description, and DELETE is **shredding** them. Before shredding, always read the description out loud: "all cards WHERE…". If you forget the WHERE, you shred the whole cabinet.

## syntax
```sql
INSERT INTO table (col1, col2) VALUES (v1, v2) [, (...)] [RETURNING ...];
UPDATE table SET col = expr [, ...] [WHERE condition] [RETURNING ...];
DELETE FROM table [WHERE condition] [RETURNING ...];
```

## realWorld
Signing up (INSERT), editing your profile (UPDATE), and deleting a post (DELETE) are each one statement like these. Backend developers write them constantly, often with RETURNING to send the saved record back to the app. Data engineers bulk-load rows with `INSERT … SELECT` and keep tables in sync with upserts.

## takeaways
- Always name the columns in INSERT.
- UPDATE and DELETE without WHERE affect **every row**.
- Run the WHERE as a SELECT first to preview which rows will change.
- `RETURNING` shows the affected rows and new ids.
- `ON CONFLICT` gives you upserts; test risky changes inside `BEGIN … ROLLBACK`.

## example: Insert one row and get its new id
```sql
BEGIN;
INSERT INTO products (name, category, price, stock)
VALUES ('Webcam', 'Electronics', 59.90, 40)
RETURNING product_id, name;
ROLLBACK;
```
The id comes from the SERIAL sequence. `ROLLBACK` undoes the insert so the sample data is unchanged.

## example: Insert several rows
```sql
BEGIN;
INSERT INTO products (name, category, price) VALUES
  ('Sticky Notes', 'Stationery', 3.50),
  ('Bookshelf', 'Furniture', 120.00)
RETURNING *;
ROLLBACK;
```
`stock` was left out, so it got its DEFAULT of 0.

## example: Preview, then update
```sql
-- 1) Preview which rows will change:
SELECT name, price FROM products WHERE category = 'Stationery';

-- 2) Change them (inside a transaction we roll back):
BEGIN;
UPDATE products
SET price = ROUND(price * 1.10, 2)
WHERE category = 'Stationery'
RETURNING name, price AS new_price;
ROLLBACK;
```

## example: Delete with RETURNING
```sql
BEGIN;
DELETE FROM orders
WHERE status = 'cancelled'
RETURNING order_id, customer_id, status;
ROLLBACK;
```
Their `order_items` rows were deleted too, because of `ON DELETE CASCADE`.

## example: A foreign key blocks a delete
```sql
DELETE FROM customers WHERE customer_id = 1;
```
This **fails** with a foreign-key violation: Alice still has orders, and `orders.customer_id` references her. The database protects the relationship.

## example: Upsert with ON CONFLICT
```sql
BEGIN;
INSERT INTO customers (first_name, last_name, email, city, country, signup_date)
VALUES ('Alice', 'Johnson', 'alice@example.com', 'Boston', 'USA', CURRENT_DATE)
ON CONFLICT (email) DO UPDATE SET city = EXCLUDED.city
RETURNING customer_id, first_name, city;
ROLLBACK;
```
The email already exists, so instead of failing, the existing row's city is updated. `customer_id` stays 1.

## challenge: easy
Insert a new product **'Monitor Arm'** in category **'Furniture'** with price **65.00** and stock **12**.

### check
```sql
SELECT name, category, price, stock FROM products WHERE name = 'Monitor Arm';
```

### solution
```sql
INSERT INTO products (name, category, price, stock)
VALUES ('Monitor Arm', 'Furniture', 65.00, 12);
```

### explain
After your SQL runs, the checker runs `SELECT … WHERE name = 'Monitor Arm'` to see if the row is there.

## challenge: medium
Restock: add **50** to the stock of every product whose stock is **0**.

### hint
`SET stock = stock + 50` with `WHERE stock = 0`.

### check
```sql
SELECT product_id, stock FROM products ORDER BY product_id;
```

### solution
```sql
UPDATE products SET stock = stock + 50 WHERE stock = 0;
```

## challenge: medium
Delete every order with status **'cancelled'**.

### check
```sql
SELECT order_id, status FROM orders ORDER BY order_id;
```

### solution
```sql
DELETE FROM orders WHERE status = 'cancelled';
```

## challenge: hard
Give every **Engineering** employee hired **before 2020** a **5% raise** (round salaries to 2 decimals).

### hint
`SET salary = ROUND(salary * 1.05, 2)` with two conditions in WHERE.

### check
```sql
SELECT employee_id, salary FROM employees ORDER BY employee_id;
```

### solution
```sql
UPDATE employees
SET salary = ROUND(salary * 1.05, 2)
WHERE department = 'Engineering' AND hire_date < '2020-01-01';
```

## quiz
### What does `UPDATE products SET stock = 0;` do?
- [ ] Nothing, WHERE is required
- [ ] Updates the first row only
- [x] Sets stock to 0 for every product
- [ ] Raises a warning and stops
> Without WHERE, UPDATE affects **all rows**. PostgreSQL won't stop you.

### What does `RETURNING` do?
- [ ] Rolls back the statement
- [x] Outputs the rows affected by INSERT/UPDATE/DELETE
- [ ] Returns from a function
- [ ] Restores deleted rows
> RETURNING gives you the inserted, updated or deleted rows, including generated ids.

### In `ON CONFLICT (email) DO UPDATE SET city = EXCLUDED.city`, what is EXCLUDED?
- [ ] The rows excluded by WHERE
- [x] The row you tried to insert
- [ ] The existing row in the table
- [ ] A system table
> `EXCLUDED` holds the values from the attempted INSERT. The existing row is referred to by the table name.

### What happens to a column left out of an INSERT?
- [ ] The INSERT fails
- [x] It gets its DEFAULT value, or NULL if it has none (and fails if it's NOT NULL without a default)
- [ ] It copies the previous row's value
- [ ] It gets 0
> Missing columns use their DEFAULT. If there's no default the value is NULL, which a NOT NULL constraint will reject.

## mistake: Forgetting WHERE
`DELETE FROM customers;` empties the table. Habit: write the WHERE first, run it as a `SELECT`, and only then change SELECT into DELETE/UPDATE.

## mistake: Relying on column order in INSERT
`INSERT INTO products VALUES (...)` without a column list breaks as soon as the table structure changes, and it's easy to put values in the wrong columns. Always list the columns.

## mistake: Updating with a condition that matches more than you think
`UPDATE customers SET email = 'x@y.com' WHERE first_name = 'Alice'` changes **every** Alice. Use the primary key to target exactly one row.

## study
- For every example, first run only the SELECT version of its WHERE to preview the affected rows.
- Practise `BEGIN; … ROLLBACK;` until it's a habit for risky statements.
- Create a `playground` database, make a small table, and insert, update and delete rows in it.
- Try an upsert with both `DO NOTHING` and `DO UPDATE`.
- Read the official "Data Manipulation" chapter (it's short).

## resources
- [Inserting Data](https://www.postgresql.org/docs/current/dml-insert.html) — official docs
- [Updating Data](https://www.postgresql.org/docs/current/dml-update.html) — official docs
- [Deleting Data](https://www.postgresql.org/docs/current/dml-delete.html) — official docs
- [Returning Data from Modified Rows](https://www.postgresql.org/docs/current/dml-returning.html) — RETURNING
- [INSERT … ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT) — upsert reference
