id: inner-join
order: 13
title: INNER JOIN
level: intermediate
icon: 🔗
prereqs: constraints, group-by
keywords: join inner on using relationships combine tables aliases multiple joins
summary: Combine rows from related tables by matching keys, the core skill of relational databases.

## explain
Data is split across tables to avoid repetition (an order stores `customer_id`, not the customer's whole name and address). A **JOIN** puts the pieces back together in a query.

### INNER JOIN
```sql
SELECT o.order_id, o.order_date, c.first_name, c.last_name
FROM orders AS o
INNER JOIN customers AS c ON c.customer_id = o.customer_id;
```
For every pair of rows (one from each table) where the `ON` condition is true, you get one output row. Rows with **no match are dropped** from both sides. `JOIN` on its own means `INNER JOIN`.

### How to think about it
1. Start with the left table (`orders`).
2. For each row, find **all** rows in the right table that satisfy `ON`.
3. Output one combined row per match. If there are 0 matches, the row disappears; if there are 3 matches, it appears 3 times.

That last point matters: joining a "one" side to a "many" side **multiplies** rows. One order with 3 items becomes 3 rows when joined to `order_items`.

### Relationship types
- **One-to-many**: one customer → many orders (FK on the "many" side).
- **Many-to-many**: orders ↔ products, through a **junction table** (`order_items`).
- **One-to-one**: rare; e.g. user ↔ user_profile.

### Joining many tables
Chain joins one after another:
```sql
FROM orders o
JOIN customers c   ON c.customer_id = o.customer_id
JOIN order_items i ON i.order_id    = o.order_id
JOIN products p    ON p.product_id  = i.product_id
```

### USING and NATURAL
- `JOIN customers USING (customer_id)`: a shortcut when both columns have the same name; the column appears once in the output.
- `NATURAL JOIN` joins on *all* same-named columns automatically. **Avoid it**: adding a column later can silently change your results.

### Aliases are essential
Use short table aliases (`o`, `c`, `p`) and always qualify columns (`o.customer_id`). Otherwise you get *column reference "customer_id" is ambiguous*.

### Join conditions can be any expression
`ON` can include extra conditions: `ON p.product_id = i.product_id AND p.category = 'Electronics'`. For INNER joins, putting that filter in ON or in WHERE gives the same result (this is *not* true for outer joins).

## analogy
Think of **matching socks** from two piles: the left pile is orders, the right pile is customers. Each order sock has a number on it, and you pair it with the customer sock that has the same number. INNER JOIN keeps only the socks that found a partner. Unmatched socks go in the bin.

## syntax
```sql
SELECT a.col, b.col
FROM table_a AS a
[INNER] JOIN table_b AS b ON b.key = a.fk
[JOIN table_c AS c ON ...]
[WHERE ...];
```

## realWorld
Showing an order page (order + customer + products), a payroll report (employees + departments), or "which products does this customer buy?" all need joins. Joins are the most important skill for data analysts, and interviewers almost always test them.

## takeaways
- INNER JOIN keeps only rows that match on both sides.
- One-to-many joins repeat the "one" side once for each match.
- Use aliases and qualify every column.
- Many-to-many relationships go through a junction table.
- Avoid NATURAL JOIN; prefer explicit ON (or USING).

## example: Orders with customer names
```sql
SELECT o.order_id, o.order_date, o.status,
       c.first_name || ' ' || c.last_name AS customer
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
ORDER BY o.order_id;
```

## example: Order lines with product names
```sql
SELECT i.order_id, p.name, i.quantity, i.unit_price,
       i.quantity * i.unit_price AS line_total
FROM order_items i
JOIN products p ON p.product_id = i.product_id
ORDER BY i.order_id, p.name;
```

## example: Four tables: who bought what
```sql
SELECT c.first_name, o.order_id, o.order_date, p.name AS product, i.quantity
FROM customers c
JOIN orders o      ON o.customer_id = c.customer_id
JOIN order_items i ON i.order_id    = o.order_id
JOIN products p    ON p.product_id  = i.product_id
WHERE c.first_name = 'Alice'
ORDER BY o.order_date;
```

## example: JOIN + GROUP BY: revenue per customer
```sql
SELECT c.customer_id, c.first_name, c.last_name,
       SUM(i.quantity * i.unit_price) AS revenue
FROM customers c
JOIN orders o      ON o.customer_id = c.customer_id
JOIN order_items i ON i.order_id    = o.order_id
WHERE o.status <> 'cancelled'
GROUP BY c.customer_id, c.first_name, c.last_name
ORDER BY revenue DESC;
```

## example: JOIN … USING
```sql
SELECT order_id, customer_id, first_name, order_date
FROM orders
JOIN customers USING (customer_id)
ORDER BY order_id
LIMIT 5;
```
With USING, `customer_id` appears once and needs no table prefix.

## example: Revenue per category
```sql
SELECT p.category, SUM(i.quantity * i.unit_price) AS revenue
FROM order_items i
JOIN products p ON p.product_id = i.product_id
GROUP BY p.category
ORDER BY revenue DESC;
```

## challenge: easy
List every order's `order_id` together with the customer's `email`.

### solution
```sql
SELECT o.order_id, c.email
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id;
```

## challenge: medium
Show the `name` of each product and the **total quantity** sold, for products that have been sold at least once. Columns: `name`, `total_qty`.

### solution
```sql
SELECT p.name, SUM(i.quantity) AS total_qty
FROM products p
JOIN order_items i ON i.product_id = p.product_id
GROUP BY p.product_id, p.name;
```

## challenge: medium
List the `order_id`, `order_date` and customer `country` of every order placed by a customer from the **UK**.

### solution
```sql
SELECT o.order_id, o.order_date, c.country
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
WHERE c.country = 'UK';
```

## challenge: hard
For each **country**, show the total revenue (`SUM(quantity * unit_price)`) from **delivered** orders. Columns: `country`, `revenue`.

### hint
Join customers → orders → order_items, filter `status = 'delivered'`, group by country.

### solution
```sql
SELECT c.country, SUM(i.quantity * i.unit_price) AS revenue
FROM customers c
JOIN orders o ON o.customer_id = c.customer_id
JOIN order_items i ON i.order_id = o.order_id
WHERE o.status = 'delivered'
GROUP BY c.country;
```

## quiz
### What happens to a customer with no orders in `customers JOIN orders`?
- [ ] They appear with NULL order columns
- [x] They don't appear at all
- [ ] They cause an error
- [ ] They appear once with order_id 0
> INNER JOIN drops rows without a match. A LEFT JOIN (next topic) would keep them.

### An order has 3 rows in order_items. How many rows does it produce in `orders JOIN order_items`?
- [ ] 1
- [x] 3
- [ ] 4
- [ ] Depends on the order of the tables
> One output row per matching pair, so 3.

### How is a many-to-many relationship usually modeled?
- [ ] An array column in both tables
- [x] A junction table with two foreign keys
- [ ] A single table with duplicated rows
- [ ] It can't be modeled in SQL
> `order_items` links orders and products, with an FK to each.

### Why avoid NATURAL JOIN?
- [ ] It's slow
- [x] It joins on every same-named column, which can change silently when columns are added
- [ ] PostgreSQL doesn't support it
- [ ] It returns duplicates
> Explicit ON conditions make your intent clear and robust.

## mistake: Forgetting the ON condition
`FROM orders, customers` (or a join on the wrong column) pairs every order with every customer: 20 × 15 = 300 rows. If a join returns far more rows than expected, check your ON clause.

## mistake: Summing after a fan-out
Joining orders → order_items and then also to another many-side table (e.g. payments) multiplies rows, so SUMs are counted several times. Aggregate each child table separately (in a subquery or CTE), then join the results.

## mistake: Grouping by name instead of id
Two different customers can share a name. Group by the primary key (`c.customer_id`) and include the name too.

## study
- Draw the five sample tables with arrows; trace one order through all of its joins by hand.
- Run "orders JOIN order_items" and count rows per order to see the fan-out.
- Write a join with and without USING; compare the columns.
- Do the Practice tasks, then invent 3 business questions of your own and answer them.
- Read the docs on joined tables, and try the pgexercises "Joins" section.

## resources
- [Joins Between Tables (tutorial)](https://www.postgresql.org/docs/current/tutorial-join.html) — official, beginner-friendly
- [Joined Tables (reference)](https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-JOIN) — all join types
- [PostgreSQL Exercises: Joins](https://pgexercises.com/questions/joins/) — practice on a real schema
- [Visual explanation of SQL joins](https://blog.codinghorror.com/a-visual-explanation-of-sql-joins/) — classic Venn-diagram article (good intuition, with caveats)
