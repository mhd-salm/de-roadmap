id: plpgsql
order: 26
title: Functions, Procedures & Triggers
level: expert
icon: ⚙️
prereqs: transactions, normalization
keywords: create function plpgsql sql function procedure call trigger before after new old returns table language
summary: Write your own SQL and PL/pgSQL functions and procedures, and react to data changes automatically with triggers.

## explain
PostgreSQL lets you store logic **inside the database**.

### SQL functions
The simplest kind: the body is one or more SQL statements.
```sql
CREATE OR REPLACE FUNCTION order_total(p_order_id INT)
RETURNS NUMERIC
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(SUM(quantity * unit_price), 0)
  FROM order_items WHERE order_id = p_order_id;
$$;

SELECT order_id, order_total(order_id) FROM orders;
```
- `$$ … $$` is **dollar quoting**: a string literal for the body, so you don't have to escape single quotes inside it.
- **Volatility**: `IMMUTABLE` (same inputs always give the same output, e.g. maths), `STABLE` (doesn't modify data and is consistent within a query), or `VOLATILE` (the default; may change data or return different results, e.g. `random()`). Correct labels help the planner.

### PL/pgSQL functions
**PL/pgSQL** adds variables, IF/ELSE, loops and error handling:
```sql
CREATE OR REPLACE FUNCTION customer_tier(p_customer_id INT)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  v_spent NUMERIC;
BEGIN
  SELECT COALESCE(SUM(i.quantity * i.unit_price), 0) INTO v_spent
  FROM orders o JOIN order_items i ON i.order_id = o.order_id
  WHERE o.customer_id = p_customer_id AND o.status <> 'cancelled';

  IF v_spent >= 500 THEN
    RETURN 'gold';
  ELSIF v_spent >= 100 THEN
    RETURN 'silver';
  ELSE
    RETURN 'bronze';
  END IF;
END;
$$;
```
Key pieces: `DECLARE` variables; `SELECT … INTO var`; `IF / ELSIF / ELSE`; loops (`FOR r IN SELECT … LOOP … END LOOP`, `WHILE`); `RAISE NOTICE 'x = %', x` for debugging; `RAISE EXCEPTION 'message'` to abort with an error; and `EXCEPTION WHEN … THEN` blocks to catch errors.

### Table functions
Return many rows with `RETURNS TABLE (...)` or `RETURNS SETOF type`, and use the function in FROM:
```sql
CREATE FUNCTION orders_of(p_customer INT)
RETURNS TABLE (order_id INT, order_date DATE, status TEXT)
LANGUAGE sql AS $$
  SELECT order_id, order_date, status FROM orders WHERE customer_id = p_customer;
$$;
SELECT * FROM orders_of(1);
```

### Procedures
`CREATE PROCEDURE … ; CALL name(...)`. Procedures don't return a value, but unlike functions they can `COMMIT`/`ROLLBACK` inside their body (useful for batch jobs).

### Triggers
A **trigger** runs a function automatically **when rows are inserted, updated or deleted**.
1. Write a function that `RETURNS trigger`.
2. Attach it with `CREATE TRIGGER`.

```sql
CREATE TRIGGER trg_name
BEFORE UPDATE ON products           -- BEFORE or AFTER; INSERT/UPDATE/DELETE
FOR EACH ROW                        -- or FOR EACH STATEMENT
EXECUTE FUNCTION my_trigger_fn();
```
Inside a row-level trigger function:
- `NEW`: the new row (INSERT/UPDATE); `OLD`: the old row (UPDATE/DELETE).
- `TG_OP`: `'INSERT'`, `'UPDATE'` or `'DELETE'`.
- In a **BEFORE** trigger, returning a modified `NEW` changes what gets stored; returning `NULL` skips the operation for that row.
- An **AFTER** trigger's return value is ignored (return `NULL` or `NEW`); it's used for side effects like audit logs.

Common uses: auto-updating `updated_at`, **audit logs**, validation rules that are too complex for CHECK, and keeping denormalised counters in sync.

### Use with care
Logic in the database is close to the data and enforced for every client, but it's harder to version, test and debug than app code. Hidden triggers can surprise developers. Document them, and keep them small.

## analogy
A function is a **recipe card** stored in the kitchen: anyone can say "make order_total for order 3" and get the same result. A trigger is a **motion-sensor light**: you don't switch it on; it reacts automatically whenever someone walks past (a row is inserted or updated).

## syntax
```sql
CREATE [OR REPLACE] FUNCTION name(arg type, ...)
RETURNS type | TABLE(...) | trigger
LANGUAGE sql | plpgsql
AS $$ body $$;

CREATE TRIGGER name {BEFORE | AFTER} {INSERT | UPDATE | DELETE} ON table
FOR EACH {ROW | STATEMENT} EXECUTE FUNCTION fn();

DROP FUNCTION name(arg types);  DROP TRIGGER name ON table;
```

## realWorld
Audit trails ("who changed this salary and when?") are often built with triggers. `updated_at` columns are kept current with a BEFORE UPDATE trigger. Reusable business calculations (tax, tiers) live in functions so every report computes them the same way. Supabase and other Postgres platforms rely heavily on functions and triggers.

## takeaways
- SQL functions wrap queries; PL/pgSQL adds variables, IF and loops.
- Dollar quoting `$$ … $$` holds the function body.
- Mark volatility correctly (IMMUTABLE / STABLE / VOLATILE).
- Triggers run functions automatically on INSERT/UPDATE/DELETE, with NEW and OLD.
- BEFORE triggers can modify or skip rows; AFTER triggers are for side effects.

## example: A SQL function
```sql
CREATE OR REPLACE FUNCTION order_total(p_order_id INT)
RETURNS NUMERIC LANGUAGE sql STABLE AS $$
  SELECT COALESCE(SUM(quantity * unit_price), 0) FROM order_items WHERE order_id = p_order_id;
$$;

SELECT order_id, status, order_total(order_id) AS total
FROM orders
ORDER BY total DESC
LIMIT 5;
```

## example: PL/pgSQL with IF/ELSIF
```sql
CREATE OR REPLACE FUNCTION customer_tier(p_customer_id INT)
RETURNS TEXT LANGUAGE plpgsql STABLE AS $$
DECLARE
  v_spent NUMERIC;
BEGIN
  SELECT COALESCE(SUM(i.quantity * i.unit_price), 0) INTO v_spent
  FROM orders o JOIN order_items i ON i.order_id = o.order_id
  WHERE o.customer_id = p_customer_id AND o.status <> 'cancelled';
  IF v_spent >= 500 THEN RETURN 'gold';
  ELSIF v_spent >= 100 THEN RETURN 'silver';
  ELSE RETURN 'bronze';
  END IF;
END;
$$;

SELECT first_name, customer_tier(customer_id) AS tier FROM customers ORDER BY customer_id;
```

## example: A table function
```sql
CREATE OR REPLACE FUNCTION products_in(p_category TEXT)
RETURNS TABLE (name TEXT, price NUMERIC) LANGUAGE sql STABLE AS $$
  SELECT name, price FROM products WHERE category = p_category ORDER BY price;
$$;

SELECT * FROM products_in('Electronics');
```

## example: Trigger: keep updated_at current
```sql
BEGIN;
ALTER TABLE products ADD COLUMN updated_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_products_updated
BEFORE UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

UPDATE products SET stock = stock + 1 WHERE product_id = 1;
SELECT product_id, name, stock, updated_at IS NOT NULL AS stamped FROM products WHERE product_id IN (1, 2);
ROLLBACK;
```
Only the updated row got a timestamp, and nobody had to remember to set it.

## example: Trigger: audit log of price changes
```sql
BEGIN;
CREATE TABLE price_audit (
  product_id INT, old_price NUMERIC, new_price NUMERIC, changed_at TIMESTAMPTZ DEFAULT now()
);
CREATE OR REPLACE FUNCTION log_price_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.price IS DISTINCT FROM OLD.price THEN
    INSERT INTO price_audit (product_id, old_price, new_price) VALUES (OLD.product_id, OLD.price, NEW.price);
  END IF;
  RETURN NULL;   -- return value of an AFTER trigger is ignored
END;
$$;
CREATE TRIGGER trg_price_audit AFTER UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION log_price_change();

UPDATE products SET price = price * 0.9 WHERE category = 'Furniture';
UPDATE products SET stock = stock + 5 WHERE product_id = 1;   -- not a price change, not logged
SELECT product_id, old_price, new_price FROM price_audit ORDER BY product_id;
ROLLBACK;
```

## example: Validation with RAISE EXCEPTION
```sql
BEGIN;
CREATE OR REPLACE FUNCTION no_weekend_orders() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXTRACT(ISODOW FROM NEW.order_date) IN (6, 7) THEN
    RAISE EXCEPTION 'Orders cannot be dated on a weekend (got %)', NEW.order_date;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_no_weekend BEFORE INSERT ON orders
FOR EACH ROW EXECUTE FUNCTION no_weekend_orders();
INSERT INTO orders (customer_id, order_date, status) VALUES (1, DATE '2024-06-15', 'pending');
ROLLBACK;
```
This **fails** on purpose: 2024-06-15 is a Saturday, so the trigger rejects it with a custom error message.

## challenge: medium
Create a SQL function **`price_with_tax(p NUMERIC)`** returning `p * 1.2` rounded to 2 decimals. Then select each product's `name` and `price_with_tax(price)`.

### solution
```sql
CREATE FUNCTION price_with_tax(p NUMERIC) RETURNS NUMERIC
LANGUAGE sql IMMUTABLE AS $$ SELECT ROUND(p * 1.2, 2) $$;
SELECT name, price_with_tax(price) FROM products;
```

## challenge: hard
Write a PL/pgSQL function **`stock_status(p_stock INT)`** returning `'empty'` when stock is 0, `'low'` when under 20, otherwise `'ok'`. Then select `name` and `stock_status(stock)` for all products.

### solution
```sql
CREATE FUNCTION stock_status(p_stock INT) RETURNS TEXT LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  IF p_stock = 0 THEN RETURN 'empty';
  ELSIF p_stock < 20 THEN RETURN 'low';
  ELSE RETURN 'ok';
  END IF;
END;
$$;
SELECT name, stock_status(stock) FROM products;
```

## challenge: hard
Create a trigger that **converts every new customer's email to lowercase** before insert. Then insert a customer: `('Test', 'User', 'MiXeD@Example.COM', 'Oslo', 'Norway', '2024-12-01')` (first_name, last_name, email, city, country, signup_date).

### check
```sql
SELECT email FROM customers WHERE first_name = 'Test';
```

### solution
```sql
CREATE FUNCTION lower_email() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.email := LOWER(NEW.email);
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_lower_email BEFORE INSERT ON customers
FOR EACH ROW EXECUTE FUNCTION lower_email();
INSERT INTO customers (first_name, last_name, email, city, country, signup_date)
VALUES ('Test', 'User', 'MiXeD@Example.COM', 'Oslo', 'Norway', '2024-12-01');
```

## quiz
### What does `$$ … $$` do in CREATE FUNCTION?
- [ ] Marks variables
- [x] Dollar-quotes the function body so quotes inside it don't need escaping
- [ ] Makes the function faster
- [ ] Comments out code
> Dollar quoting is a string literal; `'` inside it needs no escaping.

### In a BEFORE INSERT row trigger, what happens if the function returns NULL?
- [ ] The row is inserted with NULLs
- [x] The insert of that row is skipped
- [ ] An error is raised
- [ ] Nothing changes
> Returning NULL from a BEFORE row trigger cancels the operation for that row.

### Which record holds the old values in an UPDATE trigger?
- [ ] NEW
- [x] OLD
- [ ] PREV
- [ ] TG_ROW
> OLD = before the change, NEW = after.

### Which volatility fits a function that computes `x * 1.2`?
- [x] IMMUTABLE
- [ ] STABLE
- [ ] VOLATILE
- [ ] TEMPORARY
> The same input always gives the same output and no database data is read, so it's immutable.

## mistake: Forgetting RETURN NEW in a BEFORE trigger
If a BEFORE row trigger function reaches its end without returning a row, PostgreSQL raises an error (*control reached end of trigger procedure without RETURN*). Return `NEW` (or `NULL` to skip the row).

## mistake: Trigger loops
An AFTER UPDATE trigger that updates the same table can trigger itself endlessly. Guard with conditions (or `pg_trigger_depth()`), or redesign.

## mistake: Marking a function IMMUTABLE when it reads tables
An IMMUTABLE function that queries a table may return stale results, because the planner can pre-compute it. Use STABLE.

## study
- Write a function for a calculation you repeat often (e.g. line totals) and use it in queries.
- Build an audit trigger on your own table in the playground and test INSERT/UPDATE/DELETE.
- Add `RAISE NOTICE` to a function to see the values while debugging.
- Do the Practice tasks.
- Read the PL/pgSQL chapter: structure, control structures and trigger functions.

## resources
- [CREATE FUNCTION](https://www.postgresql.org/docs/current/sql-createfunction.html) — reference, incl. volatility
- [PL/pgSQL chapter](https://www.postgresql.org/docs/current/plpgsql.html) — the full procedural language
- [Trigger Functions in PL/pgSQL](https://www.postgresql.org/docs/current/plpgsql-trigger.html) — NEW, OLD, TG_OP
- [CREATE TRIGGER](https://www.postgresql.org/docs/current/sql-createtrigger.html) — reference
- [Dollar-Quoted Strings](https://www.postgresql.org/docs/current/sql-syntax-lexical.html#SQL-SYNTAX-DOLLAR-QUOTING) — syntax
