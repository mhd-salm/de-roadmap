id: transactions
order: 22
title: Transactions & ACID
level: advanced
icon: 🔄
prereqs: dml, views
keywords: begin commit rollback savepoint acid isolation mvcc locking concurrency atomic
summary: Group changes into all-or-nothing units, understand ACID, savepoints, isolation levels and locking.

## explain
A **transaction** is a group of statements that succeed or fail **as one unit**. The classic example is a bank transfer: subtract from account A *and* add to account B. If the second step fails, the first must be undone, or money disappears.

```sql
BEGIN;
UPDATE accounts SET balance = balance - 100 WHERE id = 1;
UPDATE accounts SET balance = balance + 100 WHERE id = 2;
COMMIT;      -- make both changes permanent
-- or ROLLBACK;  to undo both
```
Without `BEGIN`, PostgreSQL runs every statement in its own transaction (**autocommit**).

### ACID
| Letter | Property | Meaning |
|---|---|---|
| **A** | Atomicity | all statements in the transaction happen, or none do |
| **C** | Consistency | the transaction moves the database from one valid state to another (constraints hold) |
| **I** | Isolation | concurrent transactions don't see each other's half-done work |
| **D** | Durability | once COMMIT returns, the data survives crashes (it's written to the write-ahead log) |

### Errors inside a transaction
In PostgreSQL, if any statement in a transaction fails, the transaction becomes **aborted**: every following statement is rejected (*current transaction is aborted, commands ignored until end of transaction block*) until you `ROLLBACK`. Even `COMMIT` acts as a rollback in that state.

### SAVEPOINTs
Savepoints let you undo **part** of a transaction:
```sql
BEGIN;
INSERT ...;                 -- keep this
SAVEPOINT before_risky;
UPDATE ...;                 -- maybe undo this
ROLLBACK TO SAVEPOINT before_risky;
COMMIT;                     -- the INSERT is saved, the UPDATE isn't
```

### Isolation levels and MVCC
PostgreSQL uses **MVCC** (Multi-Version Concurrency Control): an UPDATE writes a *new version* of the row, and each transaction sees a consistent **snapshot**. As a result, **readers never block writers and writers never block readers**.

| Level | What a transaction can see | PostgreSQL behaviour |
|---|---|---|
| `READ COMMITTED` (**default**) | each *statement* sees data committed before it started | rows can change between two statements |
| `REPEATABLE READ` | the whole transaction sees one snapshot from its first query | a conflicting update raises a serialisation error, so retry |
| `SERIALIZABLE` | as if transactions ran one after another | strongest; may raise serialisation failures that the app must retry |

(`READ UNCOMMITTED` is accepted but behaves like READ COMMITTED: PostgreSQL never shows uncommitted data.)

Set it per transaction: `BEGIN ISOLATION LEVEL SERIALIZABLE;`

### Locks
Writers to the **same row** do block each other: a second UPDATE of a row waits until the first transaction finishes. `SELECT … FOR UPDATE` locks rows you plan to change, which prevents the "lost update" problem. Two transactions waiting on each other form a **deadlock**; PostgreSQL detects it and aborts one of them.

### Practical rules
- Keep transactions **short**. Long ones hold locks and block cleanup (VACUUM).
- Do all related changes in one transaction.
- Be ready to **retry** on serialisation failures or deadlocks.

## analogy
A transaction is like **filling a shopping cart and checking out**. You can add and remove items (statements) freely, but nothing is paid until checkout (COMMIT). Abandon the cart (ROLLBACK) and it's as if you never shopped. Savepoints are like "save for later" for part of the cart.

## syntax
```sql
BEGIN [ISOLATION LEVEL {READ COMMITTED | REPEATABLE READ | SERIALIZABLE}];
  ...statements...
  SAVEPOINT name;
  ROLLBACK TO SAVEPOINT name;
  RELEASE SAVEPOINT name;
COMMIT;   -- or ROLLBACK;
```

## realWorld
Payments, inventory reservations ("reduce stock and create the order together"), booking seats, and any multi-step change in a backend use transactions. Web frameworks usually wrap each request in a transaction. Understanding isolation and locking is essential for backend developers working on systems where many users act at the same time.

## takeaways
- A transaction is all-or-nothing: BEGIN … COMMIT / ROLLBACK.
- ACID = Atomicity, Consistency, Isolation, Durability.
- After an error, the transaction is aborted until you roll back.
- SAVEPOINTs allow a partial rollback.
- The default isolation is READ COMMITTED; with MVCC, readers and writers don't block each other.

## example: ROLLBACK undoes everything
```sql
BEGIN;
DELETE FROM order_items;
SELECT COUNT(*) AS items_inside_transaction FROM order_items;
ROLLBACK;
SELECT COUNT(*) AS items_after_rollback FROM order_items;
```
Open it in the Lab to see both results: 0 rows inside the transaction, and all rows back after ROLLBACK.

## example: An atomic "place order"
```sql
BEGIN;
INSERT INTO orders (customer_id, order_date, status)
VALUES (13, DATE '2024-11-01', 'pending');
INSERT INTO order_items (order_id, product_id, quantity, unit_price)
VALUES (currval('orders_order_id_seq'), 5, 2, 32.00);
UPDATE products SET stock = stock - 2 WHERE product_id = 5;
SELECT o.order_id, o.customer_id, i.product_id, i.quantity, p.stock AS remaining_stock
FROM orders o JOIN order_items i ON i.order_id = o.order_id JOIN products p ON p.product_id = i.product_id
WHERE o.order_id = currval('orders_order_id_seq');
ROLLBACK;
```
Three changes that belong together. `currval` gives the id just generated for the order. In real code you'd COMMIT; here we roll back to keep the sample data clean.

## example: SAVEPOINT for partial undo
```sql
BEGIN;
UPDATE products SET price = price + 1 WHERE product_id = 1;
SAVEPOINT oops;
UPDATE products SET price = 0;               -- a mistake!
ROLLBACK TO SAVEPOINT oops;                  -- undo just the mistake
SELECT product_id, name, price FROM products WHERE product_id IN (1, 2) ORDER BY product_id;
ROLLBACK;
```
Product 1 keeps its +1; product 2 isn't zeroed.

## example: Constraint violation keeps data consistent
```sql
BEGIN;
UPDATE products SET stock = stock - 1 WHERE product_id = 1;
INSERT INTO orders (customer_id, order_date, status) VALUES (1, CURRENT_DATE, 'lost');
COMMIT;
```
This **fails**: 'lost' isn't an allowed status. The transaction is aborted, so the stock update is never committed either. Run it in the Lab, then check product 1's stock.

## example: Current isolation level
```sql
SHOW transaction_isolation;
```

## example: Locking rows with FOR UPDATE
```sql
BEGIN;
SELECT product_id, stock FROM products WHERE product_id = 2 FOR UPDATE;
UPDATE products SET stock = stock - 1 WHERE product_id = 2 RETURNING product_id, stock;
COMMIT;
```
In a multi-user database, other transactions trying to update product 2 would wait until this COMMIT, which prevents two buyers taking the last item. (This one commits, so it really changes the stock by 1.)

## challenge: medium
Inside a transaction, **move 10 units of stock** from product 1 (Wireless Mouse) to product 3 (USB-C Hub): subtract 10 from one and add 10 to the other, then COMMIT.

### check
```sql
SELECT product_id, stock FROM products WHERE product_id IN (1, 3) ORDER BY product_id;
```

### solution
```sql
BEGIN;
UPDATE products SET stock = stock - 10 WHERE product_id = 1;
UPDATE products SET stock = stock + 10 WHERE product_id = 3;
COMMIT;
```

## challenge: medium
Start a transaction, **delete all cancelled orders**, then **ROLLBACK**. Finally, select the number of cancelled orders (it should be unchanged).

### solution
```sql
BEGIN;
DELETE FROM orders WHERE status = 'cancelled';
ROLLBACK;
SELECT COUNT(*) FROM orders WHERE status = 'cancelled';
```

## challenge: hard
In one transaction: raise **all** product prices by 10%, create a savepoint, then set the price of every Furniture product to 0, **roll back to the savepoint**, and commit. (So only the 10% raise survives. Round to 2 decimals.)

### check
```sql
SELECT product_id, price FROM products ORDER BY product_id;
```

### solution
```sql
BEGIN;
UPDATE products SET price = ROUND(price * 1.10, 2);
SAVEPOINT sp;
UPDATE products SET price = 0 WHERE category = 'Furniture';
ROLLBACK TO SAVEPOINT sp;
COMMIT;
```

## quiz
### What does the "A" in ACID guarantee?
- [ ] Data is always available
- [x] All statements in a transaction succeed or none take effect
- [ ] Transactions run in alphabetical order
- [ ] Access control
> Atomicity: all or nothing.

### In PostgreSQL, a statement fails inside BEGIN … What happens to later statements before ROLLBACK?
- [ ] They run normally
- [x] They're rejected: the transaction is aborted
- [ ] Only SELECTs run
- [ ] The failed statement is retried
> You must ROLLBACK (or roll back to a savepoint set before the error).

### What is PostgreSQL's default isolation level?
- [ ] READ UNCOMMITTED
- [x] READ COMMITTED
- [ ] REPEATABLE READ
- [ ] SERIALIZABLE
> READ COMMITTED: each statement sees data committed before it began.

### Thanks to MVCC, …
- [x] readers don't block writers, and writers don't block readers
- [ ] two writers can update the same row at the same time
- [ ] there are no locks at all
- [ ] COMMIT is optional
> Each transaction reads a snapshot; writers to the *same row* still wait for each other.

## mistake: Leaving a transaction open
An open `BEGIN` without COMMIT/ROLLBACK holds locks and blocks other users and cleanup. Always finish your transactions.

## mistake: Expecting COMMIT to save after an error
After an error, `COMMIT` in PostgreSQL actually performs a ROLLBACK. Check the result, fix the problem, and redo the work.

## mistake: Read-modify-write without locking
Reading stock in the app, subtracting, and writing it back can lose updates when two users do it at once. Use `UPDATE … SET stock = stock - 1` (atomic), or `SELECT … FOR UPDATE`.

## study
- Run the ROLLBACK example in the Lab, step by step (one statement at a time).
- Simulate a failed transfer: make the second UPDATE break a constraint and verify nothing changed.
- Practise savepoints with three levels of changes.
- Do the Practice tasks.
- Read the official tutorial on transactions, then the Transaction Isolation chapter.

## resources
- [Tutorial: Transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html) — official, short
- [Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html) — isolation levels in depth
- [Concurrency Control (MVCC)](https://www.postgresql.org/docs/current/mvcc-intro.html) — how MVCC works
- [Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html) — row locks, deadlocks
