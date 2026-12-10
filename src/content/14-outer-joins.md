id: outer-joins
order: 14
title: Outer, Cross & Self Joins
level: intermediate
icon: 🧩
prereqs: inner-join
keywords: left join right join full outer join cross join self join anti join missing
summary: Keep unmatched rows with LEFT/RIGHT/FULL joins, make combinations with CROSS JOIN, and join a table to itself.

## explain
### LEFT (OUTER) JOIN
Keeps **every row from the left table**. Where there's no match on the right, the right-side columns are **NULL**.
```sql
SELECT c.first_name, o.order_id
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id;
```
Customers without orders appear once, with `order_id` = NULL.

### The anti-join pattern: "rows with no match"
```sql
SELECT c.*
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
WHERE o.order_id IS NULL;        -- customers who never ordered
```
Test a column that **can't be NULL** in a real match (usually the right table's primary key).

### RIGHT JOIN and FULL OUTER JOIN
- `RIGHT JOIN` keeps every row from the **right** table. It's the same as a LEFT JOIN with the tables swapped, and most people just write LEFT JOINs.
- `FULL OUTER JOIN` keeps unmatched rows from **both** sides, with NULLs filling the gaps. It's useful for comparing two lists.

### ON vs WHERE in outer joins ⚠️
This is the classic trap:
```sql
-- Keeps all customers; only joins their delivered orders:
FROM customers c LEFT JOIN orders o
  ON o.customer_id = c.customer_id AND o.status = 'delivered'

-- Turns it back into an INNER join! Customers with no delivered order vanish:
FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id
WHERE o.status = 'delivered'
```
WHERE runs after the join; on unmatched rows `o.status` is NULL, so the condition throws them away. **Conditions on the right table of a LEFT JOIN belong in ON** (unless you're testing `IS NULL`).

### Counting with LEFT JOIN
```sql
SELECT c.first_name, COUNT(o.order_id) AS orders   -- not COUNT(*)!
FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id
GROUP BY c.customer_id, c.first_name;
```
`COUNT(*)` would count the NULL-filled row as 1; `COUNT(o.order_id)` correctly gives 0.

### CROSS JOIN
Every row of A paired with every row of B (a **Cartesian product**): `|A| × |B|` rows. It's useful for generating combinations, e.g. all sizes × all colours, or every product × every month for a report grid.

### SELF JOIN
A table joined to **itself** using two aliases. This is how you follow a reference inside the same table, like `employees.manager_id → employees.employee_id`:
```sql
SELECT e.name AS employee, m.name AS manager
FROM employees e
LEFT JOIN employees m ON m.employee_id = e.manager_id;
```
LEFT JOIN keeps the CEO, who has no manager.

## analogy
A LEFT JOIN is a **class register**: every student is listed (left table), and next to each name you write their exam score if they took the exam (right table). Students who missed it still appear, with an empty score box (NULL). A FULL JOIN also lists exam papers that have no matching student.

## syntax
```sql
FROM a LEFT  [OUTER] JOIN b ON ...
FROM a RIGHT [OUTER] JOIN b ON ...
FROM a FULL  [OUTER] JOIN b ON ...
FROM a CROSS JOIN b
FROM t AS x JOIN t AS y ON y.id = x.parent_id   -- self join
```

## realWorld
"Customers who haven't ordered in 90 days" (anti-join for re-engagement emails), "products never sold" (inventory clean-up), "show all days including days with zero sales" (LEFT JOIN from a calendar), and org charts (self joins) are everyday uses.

## takeaways
- LEFT JOIN keeps all left rows; unmatched right columns become NULL.
- `LEFT JOIN … WHERE right.pk IS NULL` finds rows with no match.
- Filters on the right table of a LEFT JOIN go in ON, not WHERE.
- Count matches with `COUNT(right.col)`, not `COUNT(*)`.
- A self join uses two aliases of the same table.

## example: All customers and their orders
```sql
SELECT c.customer_id, c.first_name, o.order_id, o.status
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
ORDER BY c.customer_id, o.order_id;
```
Look for rows with NULL order_id: those customers never ordered.

## example: Customers who never ordered (anti-join)
```sql
SELECT c.customer_id, c.first_name, c.last_name
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
WHERE o.order_id IS NULL;
```

## example: Order counts including zeros
```sql
SELECT c.first_name, COUNT(o.order_id) AS orders
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
GROUP BY c.customer_id, c.first_name
ORDER BY orders DESC, c.first_name;
```

## example: ON vs WHERE: see the difference
```sql
SELECT c.first_name, o.order_id
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id AND o.status = 'pending'
ORDER BY c.customer_id;
```
All 15 customers are kept; only pending orders are attached. Now move `AND o.status = 'pending'` into a WHERE clause in the Lab and watch most customers disappear.

## example: Self join: employee → manager
```sql
SELECT e.name AS employee, e.department, m.name AS manager
FROM employees e
LEFT JOIN employees m ON m.employee_id = e.manager_id
ORDER BY m.name NULLS FIRST, e.name;
```

## example: FULL OUTER JOIN to compare two lists
```sql
SELECT a.city AS customer_city, b.city AS hq_city
FROM (SELECT DISTINCT city FROM customers WHERE city IS NOT NULL) a
FULL OUTER JOIN (VALUES ('London'), ('Paris'), ('Sydney')) AS b(city)
  ON a.city = b.city
ORDER BY COALESCE(a.city, b.city);
```
`VALUES (...) AS b(city)` creates a little inline table. Sydney appears with no customer city; most customer cities have no HQ.

## example: CROSS JOIN for combinations
```sql
SELECT s.size, c.colour
FROM (VALUES ('S'), ('M'), ('L')) AS s(size)
CROSS JOIN (VALUES ('Red'), ('Blue')) AS c(colour)
ORDER BY s.size, c.colour;
```
3 × 2 = 6 rows.

## challenge: easy
List **products that have never been ordered** (`product_id`, `name`).

### hint
LEFT JOIN products to order_items and keep rows where the order_items side IS NULL.

### solution
```sql
SELECT p.product_id, p.name
FROM products p
LEFT JOIN order_items i ON i.product_id = p.product_id
WHERE i.order_id IS NULL;
```

## challenge: medium
Show **every** customer's `first_name` and how many orders they placed (`orders`), including customers with 0 orders.

### solution
```sql
SELECT c.first_name, COUNT(o.order_id) AS orders
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
GROUP BY c.customer_id, c.first_name;
```

## challenge: medium
Show each employee's `name` and their manager's name as `manager` (NULL for the employee without a manager).

### solution
```sql
SELECT e.name, m.name AS manager
FROM employees e
LEFT JOIN employees m ON m.employee_id = e.manager_id;
```

## challenge: hard
List **every** customer's `first_name` together with the number of their **delivered** orders (0 if none). Be careful where you put the status condition!

### hint
Put `o.status = 'delivered'` inside the ON clause, and count `o.order_id`.

### solution
```sql
SELECT c.first_name, COUNT(o.order_id) AS delivered_orders
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id AND o.status = 'delivered'
GROUP BY c.customer_id, c.first_name;
```

## challenge: hard
Find employees who earn **more than their manager**. Show the employee `name`, their `salary`, the manager's name and the manager's salary.

### solution
```sql
SELECT e.name, e.salary, m.name AS manager, m.salary AS manager_salary
FROM employees e
JOIN employees m ON m.employee_id = e.manager_id
WHERE e.salary > m.salary;
```

### explain
In this data nobody earns more than their manager, so the correct answer is **zero rows**. Real data isn't always exciting, and a correct query can return nothing!

## quiz
### `customers LEFT JOIN orders`: what appears for a customer with no orders?
- [ ] Nothing
- [x] One row with NULLs in the order columns
- [ ] One row per order of other customers
- [ ] An error
> LEFT JOIN keeps all left rows, filling the missing right side with NULLs.

### Which query finds customers with no orders?
- [ ] customers JOIN orders WHERE order_id IS NULL
- [x] customers LEFT JOIN orders … WHERE o.order_id IS NULL
- [ ] customers RIGHT JOIN orders … WHERE c.customer_id IS NULL
- [ ] customers CROSS JOIN orders
> The anti-join pattern: LEFT JOIN, then keep rows where the right side's key is NULL.

### `a LEFT JOIN b ON … WHERE b.x = 5` behaves like…
- [ ] A FULL JOIN
- [x] An INNER JOIN (unmatched rows are removed by the WHERE)
- [ ] A CROSS JOIN
- [ ] A LEFT JOIN
> For unmatched rows `b.x` is NULL, so `b.x = 5` is not true and they're filtered out.

### How many rows does a CROSS JOIN of a 4-row and a 5-row table return?
- [ ] 9
- [x] 20
- [ ] 5
- [ ] 4
> A Cartesian product: 4 × 5.

## mistake: Filtering the right table in WHERE
This turns your LEFT JOIN into an INNER JOIN. Move the condition into ON.

## mistake: COUNT(*) with LEFT JOIN
It gives 1 instead of 0 for unmatched rows. Count a right-side column instead.

## mistake: Testing a nullable column in an anti-join
`WHERE o.status IS NULL` is wrong if status itself could be NULL in real rows. Test the right table's primary key or join column.

## study
- Run each join type on the same two tables and write down the row counts; explain the differences.
- Do the ON-vs-WHERE experiment from the examples yourself.
- Sketch the employee hierarchy as a tree from the self-join output.
- Do the Practice tasks, especially the hard ones.
- Read the docs on joined tables (LEFT/RIGHT/FULL/CROSS).

## resources
- [Joined Tables](https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-JOIN) — official reference for all join types
- [Tutorial: Joins (incl. outer and self joins)](https://www.postgresql.org/docs/current/tutorial-join.html) — official tutorial
- [PostgreSQL Exercises: Joins](https://pgexercises.com/questions/joins/) — includes self joins
