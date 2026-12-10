id: ddl
order: 9
title: Creating & Altering Tables
level: intermediate
icon: 🏗️
prereqs: types
keywords: create table alter table drop table add column rename default schema ddl
summary: Design your own tables with CREATE TABLE, change them with ALTER TABLE, and remove them with DROP.

## explain
DDL (Data Definition Language) builds and changes the **structure** of a database. In PostgreSQL, DDL is *transactional*: you can run `CREATE`/`ALTER`/`DROP` inside `BEGIN … ROLLBACK` and undo them, which many other databases can't do.

### CREATE TABLE
```sql
CREATE TABLE students (
  student_id  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name   TEXT NOT NULL,
  email       TEXT UNIQUE,
  birth_date  DATE,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_active   BOOLEAN NOT NULL DEFAULT TRUE
);
```
For each column you give: **name**, **type**, then optional **constraints** (`NOT NULL`, `UNIQUE`, `PRIMARY KEY`, `DEFAULT …`, `CHECK (…)`, `REFERENCES …`). Constraints get their own topic next.

- `CREATE TABLE IF NOT EXISTS` doesn't fail when the table already exists.
- `CREATE TABLE new_table AS SELECT …` creates a table from a query result (no constraints are copied).
- Naming convention: lowercase `snake_case`, with plural or singular table names (just be consistent).

### ALTER TABLE
Change an existing table without losing its data:
```sql
ALTER TABLE students ADD COLUMN phone TEXT;
ALTER TABLE students DROP COLUMN phone;
ALTER TABLE students RENAME COLUMN full_name TO name;
ALTER TABLE students ALTER COLUMN email SET NOT NULL;
ALTER TABLE students ALTER COLUMN is_active SET DEFAULT FALSE;
ALTER TABLE students ALTER COLUMN birth_date TYPE TIMESTAMPTZ;
ALTER TABLE students ADD CONSTRAINT email_format CHECK (email LIKE '%@%');
ALTER TABLE students RENAME TO learners;
```
Adding a NOT NULL column to a table that already has rows needs a DEFAULT, otherwise the existing rows would break the rule.

### DROP and TRUNCATE
```sql
DROP TABLE IF EXISTS students;          -- removes the table and its data
DROP TABLE students CASCADE;            -- also drops objects that depend on it (views, FKs)
TRUNCATE students;                      -- deletes all rows, keeps the table
TRUNCATE students RESTART IDENTITY;     -- and resets the id counter
```

### Schemas
A **schema** is a namespace (like a folder) inside a database. Tables go into `public` by default. `CREATE SCHEMA school; CREATE TABLE school.classes (...)` lets you organise larger systems.

### Temporary tables
`CREATE TEMP TABLE scratch (...)` creates a table that disappears when your session ends. It's handy for intermediate results.

## analogy
CREATE TABLE is **designing a blank form**: which boxes it has, what goes in each box, and which boxes are mandatory. ALTER TABLE is **reprinting the form** with a new box while keeping all the filled-in copies. DROP TABLE shreds the form *and* every copy.

## syntax
```sql
CREATE TABLE [IF NOT EXISTS] name (
  column TYPE [constraints],
  ...
  [table_constraints]
);
ALTER TABLE name ADD COLUMN col TYPE | DROP COLUMN col | RENAME COLUMN a TO b | ALTER COLUMN col TYPE t ...;
DROP TABLE [IF EXISTS] name [CASCADE];
```

## realWorld
Backend developers write DDL in **migration files** (with tools like Flyway, Liquibase, Prisma, Django or Rails migrations) that evolve the schema step by step as the app grows. Analysts often use `CREATE TABLE … AS SELECT` or temp tables to stage data for reports.

## takeaways
- `CREATE TABLE` defines columns, types and constraints.
- `ALTER TABLE` changes structure while keeping the data.
- `DROP TABLE` deletes the table and all its data; `TRUNCATE` deletes only the rows.
- Use `IF EXISTS` / `IF NOT EXISTS` to make scripts re-runnable.
- PostgreSQL DDL is transactional, so you can roll it back.

## example: Create, fill and read a table
```sql
DROP TABLE IF EXISTS students;
CREATE TABLE students (
  student_id  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name   TEXT NOT NULL,
  email       TEXT UNIQUE,
  enrolled_at DATE NOT NULL DEFAULT CURRENT_DATE,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE
);
INSERT INTO students (full_name, email) VALUES
  ('Ana Silva', 'ana@school.edu'),
  ('Ben Okafor', NULL);
SELECT * FROM students;
```
`student_id`, `enrolled_at` and `is_active` were filled in automatically.

## example: Add and rename columns
```sql
DROP TABLE IF EXISTS pets;
CREATE TABLE pets (id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name TEXT NOT NULL);
INSERT INTO pets (name) VALUES ('Rex'), ('Mittens');

ALTER TABLE pets ADD COLUMN species TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE pets RENAME COLUMN name TO pet_name;
SELECT * FROM pets;
```
The existing rows got the default `'unknown'` for the new NOT NULL column.

## example: Create a table from a query
```sql
DROP TABLE IF EXISTS uk_customers;
CREATE TABLE uk_customers AS
SELECT customer_id, first_name, last_name, city
FROM customers
WHERE country = 'UK';
SELECT * FROM uk_customers;
```
CTAS (`CREATE TABLE AS SELECT`) copies data and column types, but no keys or constraints.

## example: Change a column's type
```sql
DROP TABLE IF EXISTS readings;
CREATE TABLE readings (id INT, value TEXT);
INSERT INTO readings VALUES (1, '12.5'), (2, '7');
ALTER TABLE readings ALTER COLUMN value TYPE NUMERIC USING value::numeric;
SELECT id, value, pg_typeof(value) FROM readings;
```
`USING` tells PostgreSQL how to convert the existing values.

## example: DDL is transactional
```sql
BEGIN;
DROP TABLE order_items;
SELECT COUNT(*) AS tables_left FROM information_schema.tables WHERE table_schema = 'public';
ROLLBACK;
SELECT COUNT(*) AS order_items_rows FROM order_items;
```
The DROP was undone. The table and its rows are back.

## challenge: easy
Create a table **books** with columns: `book_id` (identity primary key), `title` (text, not null), `author` (text), `published_year` (integer).

### check
```sql
SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name = 'books' ORDER BY ordinal_position;
```

### solution
```sql
CREATE TABLE books (
  book_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT,
  published_year INTEGER
);
```

### explain
The check compares column names, types and nullability. `SERIAL` would also be accepted here, since it also creates an `integer` column.

## challenge: medium
Add a column **`discontinued`** of type boolean to **products**, NOT NULL with a default of `false`.

### check
```sql
SELECT product_id, discontinued FROM products ORDER BY product_id;
```

### solution
```sql
ALTER TABLE products ADD COLUMN discontinued BOOLEAN NOT NULL DEFAULT FALSE;
```

## challenge: hard
Create a table **`electronics`** containing the `product_id`, `name` and `price` of every product in the **Electronics** category, using a single `CREATE TABLE … AS` statement.

### check
```sql
SELECT product_id, name, price FROM electronics ORDER BY product_id;
```

### solution
```sql
CREATE TABLE electronics AS
SELECT product_id, name, price FROM products WHERE category = 'Electronics';
```

## quiz
### Which statement removes all rows but keeps the table?
- [ ] DROP TABLE
- [x] TRUNCATE
- [ ] DELETE TABLE
- [ ] ALTER TABLE … CLEAR
> `TRUNCATE` (or `DELETE FROM t` without WHERE) empties the table. `DROP TABLE` removes the table itself.

### You add `ALTER TABLE t ADD COLUMN c INT NOT NULL;` to a table that has rows. What happens?
- [ ] Existing rows get 0
- [x] It fails, because existing rows would have NULL in c
- [ ] Existing rows are deleted
- [ ] It works and c is NULL
> You need a DEFAULT (`… NOT NULL DEFAULT 0`) so existing rows get a valid value.

### Can you roll back a `DROP TABLE` in PostgreSQL?
- [x] Yes, if it was run inside a transaction that you roll back
- [ ] No, DDL always commits immediately
- [ ] Only with CASCADE
- [ ] Only for temporary tables
> PostgreSQL supports transactional DDL. (MySQL and Oracle commit DDL implicitly.)

### What does `CREATE TABLE copy AS SELECT * FROM products` NOT copy?
- [ ] The data
- [ ] The column names
- [x] The primary key and other constraints
- [ ] The column types
> CTAS copies the data and types, but not constraints, indexes or defaults.

## mistake: Reserved words as names
Naming a table `user` or `order` forces you to quote it everywhere (`"order"`). Use `users`, `orders`.

## mistake: Mixed-case quoted names
`CREATE TABLE "Students"` makes the name case-sensitive, so you must always write `"Students"`. Stick to lowercase snake_case.

## mistake: DROP without IF EXISTS in scripts
Re-running a setup script fails at `DROP TABLE x` if x doesn't exist. Use `DROP TABLE IF EXISTS x`.

## study
- In the playground database, design 3 tables for something you like (a library, a gym, a music collection).
- Practise every ALTER TABLE variant from the Learn tab on your own table.
- Use `BEGIN; … ROLLBACK;` to try DROP TABLE safely.
- Check the Tables tab in the Lab to see your structure update.
- Read the docs "Table Basics" and "Modifying Tables".

## resources
- [Table Basics](https://www.postgresql.org/docs/current/ddl-basics.html) — official docs
- [Modifying Tables](https://www.postgresql.org/docs/current/ddl-alter.html) — ALTER TABLE in practice
- [CREATE TABLE reference](https://www.postgresql.org/docs/current/sql-createtable.html) — complete syntax
- [Schemas](https://www.postgresql.org/docs/current/ddl-schemas.html) — namespaces in a database
