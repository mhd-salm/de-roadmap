id: constraints
order: 10
title: Keys & Constraints
level: intermediate
icon: 🔐
prereqs: ddl
keywords: primary key foreign key unique check not null references cascade integrity
summary: Let the database enforce your rules: primary keys, foreign keys, UNIQUE, CHECK and NOT NULL.

## explain
**Constraints** are rules the database enforces on every INSERT and UPDATE. If a change would break a rule, the whole statement fails. Constraints keep bad data out *no matter which app or person writes to the database*.

### NOT NULL
The column must always have a value: `email TEXT NOT NULL`.

### UNIQUE
No two rows may have the same value: `email TEXT UNIQUE`. It can cover several columns together: `UNIQUE (first_name, last_name, birth_date)`. By default, multiple NULLs are allowed, because NULLs aren't equal to each other.

### PRIMARY KEY
The row's identity: **UNIQUE + NOT NULL**, and only one per table.
```sql
customer_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY
```
A **composite primary key** uses several columns: our `order_items` uses `PRIMARY KEY (order_id, product_id)`, so the same product can't appear twice in one order.

*Surrogate* keys (meaningless ids like `customer_id`) are the most common choice. *Natural* keys (like an ISBN) are real-world values that can change, which can cause headaches.

### FOREIGN KEY (REFERENCES)
A column whose value must exist in another table's key:
```sql
customer_id INTEGER NOT NULL REFERENCES customers(customer_id)
```
This gives you **referential integrity**: an order can never point to a customer that doesn't exist. You also decide what happens when the referenced row is deleted or its key changes:

| Option | On delete of the parent… |
|---|---|
| `NO ACTION` / `RESTRICT` (default) | the delete is **refused** while children exist |
| `CASCADE` | the children are deleted too |
| `SET NULL` | the children's FK column is set to NULL |
| `SET DEFAULT` | the children's FK column is set to its default |

In the sample DB, deleting an order **cascades** to its `order_items`, while deleting a customer with orders is **refused**.

### CHECK
Any boolean condition that must hold for every row:
```sql
price NUMERIC(10,2) CHECK (price >= 0),
status TEXT CHECK (status IN ('pending','shipped','delivered','cancelled')),
CHECK (end_date > start_date)          -- a table-level check across columns
```
A CHECK passes if the result is TRUE **or NULL**, so combine it with NOT NULL if needed.

### DEFAULT
Not strictly a constraint, but usually listed alongside them: the value used when an INSERT doesn't supply one.

### Naming constraints
`CONSTRAINT price_positive CHECK (price > 0)`. Named constraints give clearer error messages and are easier to drop later (`ALTER TABLE … DROP CONSTRAINT price_positive`).

## analogy
Constraints are the **rules printed on a form**: "required field" (NOT NULL), "this ID must not already be registered" (UNIQUE), "must be a valid member number from our list" (FOREIGN KEY), "age must be 18 or over" (CHECK). The clerk (the database) refuses any form that breaks the rules.

## syntax
```sql
CREATE TABLE child (
  id        INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_id INTEGER NOT NULL REFERENCES parent(id) ON DELETE CASCADE,
  code      TEXT UNIQUE,
  qty       INTEGER CHECK (qty > 0),
  CONSTRAINT code_not_blank CHECK (code <> '')
);
```

## realWorld
Constraints are your last line of defence against bugs. Even if an app has a validation bug, the database still won't accept an order for a non-existent customer or a negative price. Teams that skip constraints often end up writing cleanup scripts for "orphan" rows and duplicate accounts.

## takeaways
- PRIMARY KEY = unique + not null, one per table (it can span several columns).
- FOREIGN KEY ensures referenced rows exist; ON DELETE decides what happens to children.
- UNIQUE prevents duplicates (multiple NULLs are allowed).
- CHECK enforces any rule written as a boolean expression.
- A violation makes the whole statement fail, and nothing is partially written.

## example: See the constraints on a table
```sql
SELECT conname AS constraint_name,
       contype AS type,       -- p=primary, f=foreign, u=unique, c=check
       pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'orders'::regclass;
```

## example: CHECK constraint in action
```sql
INSERT INTO products (name, category, price) VALUES ('Broken', 'Home', -5);
```
**Fails**: *new row violates check constraint "products_price_check"*.

## example: UNIQUE in action
```sql
INSERT INTO customers (first_name, last_name, email, country, signup_date)
VALUES ('Fake', 'Alice', 'alice@example.com', 'USA', CURRENT_DATE);
```
**Fails**: the email `alice@example.com` already exists.

## example: FOREIGN KEY in action
```sql
INSERT INTO orders (customer_id, order_date, status) VALUES (999, CURRENT_DATE, 'pending');
```
**Fails**: there is no customer 999.

## example: ON DELETE CASCADE vs SET NULL
```sql
DROP TABLE IF EXISTS comments, posts;
CREATE TABLE posts (id INT PRIMARY KEY, title TEXT NOT NULL);
CREATE TABLE comments (
  id INT PRIMARY KEY,
  post_id INT REFERENCES posts(id) ON DELETE CASCADE,
  body TEXT
);
INSERT INTO posts VALUES (1, 'Hello'), (2, 'World');
INSERT INTO comments VALUES (10, 1, 'Nice!'), (11, 1, 'Cool'), (12, 2, 'Hmm');
DELETE FROM posts WHERE id = 1;
SELECT * FROM comments;
```
Deleting post 1 automatically deleted its two comments.

## example: Composite keys and a table-level CHECK
```sql
DROP TABLE IF EXISTS bookings;
CREATE TABLE bookings (
  room_id   INT,
  starts_on DATE,
  ends_on   DATE NOT NULL,
  PRIMARY KEY (room_id, starts_on),
  CONSTRAINT valid_range CHECK (ends_on > starts_on)
);
INSERT INTO bookings VALUES (1, '2024-07-01', '2024-07-05');
SELECT * FROM bookings;
```
Try inserting `(1, '2024-07-10', '2024-07-09')` in the Lab: the named constraint `valid_range` rejects it.

## challenge: medium
Create a table **`reviews`** with: `review_id` (identity primary key), `product_id` (NOT NULL, foreign key to `products`), `rating` (integer, NOT NULL, must be between 1 and 5), `comment` (text). Then insert one valid review: product 1, rating 5, comment 'Great'.

### check
```sql
SELECT product_id, rating, comment,
       (SELECT COUNT(*) FROM pg_constraint WHERE conrelid = 'reviews'::regclass AND contype IN ('f','c','p')) >= 3 AS has_constraints
FROM reviews;
```

### solution
```sql
CREATE TABLE reviews (
  review_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(product_id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT
);
INSERT INTO reviews (product_id, rating, comment) VALUES (1, 5, 'Great');
```

### explain
The check verifies your row and that the table has a primary key, a foreign key and a check constraint.

## challenge: medium
Add a constraint to **products** so that `stock` can never be negative. Name it **`stock_non_negative`**.

### check
```sql
SELECT conname, pg_get_constraintdef(oid) LIKE '%stock%' AS mentions_stock FROM pg_constraint WHERE conrelid = 'products'::regclass AND conname = 'stock_non_negative';
```

### solution
```sql
ALTER TABLE products ADD CONSTRAINT stock_non_negative CHECK (stock >= 0);
```

## challenge: hard
Using `pg_constraint`, list the **name** and **definition** of every **foreign key** constraint on the `order_items` table.

### hint
`contype = 'f'`, `conrelid = 'order_items'::regclass`, and `pg_get_constraintdef(oid)`.

### solution
```sql
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'order_items'::regclass AND contype = 'f';
```

## quiz
### A PRIMARY KEY is equivalent to…
- [ ] UNIQUE
- [ ] NOT NULL
- [x] UNIQUE + NOT NULL (and only one per table)
- [ ] An index only
> A primary key enforces both uniqueness and non-null values, and identifies the row.

### Default behaviour when deleting a parent row that still has child rows?
- [ ] Children are deleted
- [ ] Children's FK is set to NULL
- [x] The delete is refused with an error
- [ ] The FK constraint is dropped
> The default is `NO ACTION`, which raises an error if children still reference the row.

### Does `CHECK (price > 0)` reject a row where price is NULL?
- [ ] Yes
- [x] No: a CHECK only fails when the condition is FALSE, and NULL > 0 is NULL
- [ ] Only for numeric columns
- [ ] Only if the table has a primary key
> Add `NOT NULL` if NULL shouldn't be allowed.

### Why does `order_items` have `PRIMARY KEY (order_id, product_id)`?
- [ ] To make queries faster only
- [x] So the same product appears at most once per order
- [ ] Because tables need two keys
- [ ] To allow NULL products
> A composite key makes the **combination** unique.

## mistake: Skipping foreign keys "for speed"
Without FKs you'll soon have orders pointing to deleted customers. The overhead is small; use them.

## mistake: Using CASCADE everywhere
`ON DELETE CASCADE` on the wrong relationship can wipe out lots of data with one delete (e.g. deleting a customer deletes years of invoices). Use it only for true "part-of" relationships like order → order_items.

## mistake: Expecting UNIQUE to block duplicate NULLs
Two rows with a NULL email both pass a UNIQUE constraint. Add NOT NULL, or (PostgreSQL 15+) use `UNIQUE NULLS NOT DISTINCT`.

## study
- Run each "in action" example, read the error message carefully, and find the constraint name in it.
- Design a small schema (authors, books, loans) with all five constraint types.
- Try each ON DELETE option on a two-table example in the playground.
- Inspect `pg_constraint` for every sample table.
- Read the docs chapter on Constraints. It has excellent examples.

## resources
- [Constraints (official docs)](https://www.postgresql.org/docs/current/ddl-constraints.html) — CHECK, NOT NULL, UNIQUE, PK, FK
- [pg_constraint catalog](https://www.postgresql.org/docs/current/catalog-pg-constraint.html) — system catalog reference
- [ALTER TABLE … ADD CONSTRAINT](https://www.postgresql.org/docs/current/sql-altertable.html) — reference
