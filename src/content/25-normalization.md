id: normalization
order: 25
title: Normalisation & Schema Design
level: expert
icon: 📐
prereqs: constraints, explain
keywords: normal forms 1nf 2nf 3nf bcnf denormalisation er diagram redundancy anomalies modeling
summary: Design schemas that avoid duplicated data and update anomalies: normal forms, ER modeling, and when to denormalise.

## explain
**Normalisation** is a method for organising tables so that **each fact is stored exactly once**. It prevents *anomalies*, which are bugs caused by duplicated data.

### The problem: one big table
| order_id | customer_name | customer_email | product | product_price | qty |
|---|---|---|---|---|---|
| 1 | Alice | alice@x.com | Mouse | 24.99 | 2 |
| 2 | Alice | alice@x.com | Lamp | 32.00 | 1 |

- **Update anomaly**: Alice changes her email, and you must update many rows. Miss one and the data contradicts itself.
- **Insert anomaly**: you can't add a new product until someone orders it.
- **Delete anomaly**: deleting order 2 also erases the fact that the Lamp costs 32.00.

### First Normal Form (1NF)
- Each cell holds **one atomic value** (no lists like `"Mouse, Lamp"` and no repeating columns like `product1, product2, product3`).
- Each row is unique, which means there's a primary key.

### Second Normal Form (2NF)
- 1NF, **and** every non-key column depends on the **whole** primary key (relevant for composite keys).
- In `order_items(order_id, product_id, quantity, product_name)`, `product_name` depends only on `product_id`, which is part of the key, so it belongs in `products`.

### Third Normal Form (3NF)
- 2NF, **and** non-key columns depend **only on the key**, not on other non-key columns (no *transitive* dependencies).
- In `customers(id, city, country_name, country_code)`, if `country_name` is determined by `country_code`, move the country info to a `countries` table.
- A classic summary: every non-key column depends on *"the key, the whole key, and nothing but the key"*.

**BCNF** (Boyce–Codd) is a slightly stricter 3NF: every determinant must be a candidate key. Higher forms (4NF, 5NF) deal with multi-valued dependencies and are rarer in practice.

### Our sample schema is normalised
- Customer details live once in `customers`; orders refer to them by `customer_id`.
- Product details live once in `products`.
- The many-to-many orders ↔ products relationship lives in `order_items`.
- `order_items.unit_price` *looks* like duplication, but it's deliberate: it records the **price at the time of purchase**, which is a different fact from today's `products.price` (look at order 6 and order 16, which got discounts).

### The design process
1. List the **entities** (customers, products, orders…) and their **attributes**.
2. Decide the **relationships** and their cardinality (1-to-1, 1-to-many, many-to-many).
3. Draw an **ER diagram** (entities as boxes, relationships as lines).
4. Choose primary keys; add foreign keys; turn many-to-many relationships into junction tables.
5. Check for 1NF–3NF violations.
6. Add constraints, types and indexes.

### Denormalisation
Sometimes you **deliberately** duplicate data for read speed: storing `order_total` on orders, keeping a `comments_count` column, or building wide reporting tables in a data warehouse (*star schemas* with fact and dimension tables). Do it consciously, and keep the copies in sync (with triggers, materialized views or batch jobs).

## analogy
A normalised database is like a **well-run school office**: each student's address is on *one* registration card, and class lists just reference student numbers. If addresses were copied onto every class list, a change of address would mean hunting down every copy, and one would always be missed.

## syntax
```sql
-- Turning a repeating group into a related table:
CREATE TABLE authors (author_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE books   (book_id   INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, title TEXT NOT NULL);
CREATE TABLE book_authors (               -- many-to-many junction table
  book_id   INT REFERENCES books(book_id),
  author_id INT REFERENCES authors(author_id),
  PRIMARY KEY (book_id, author_id)
);
```

## realWorld
Every new application starts with schema design, and mistakes here are very expensive to fix later. Backend engineers normalise transactional (OLTP) databases; data engineers often denormalise into star schemas for analytics (OLAP). Schema-design questions are common in system-design interviews.

## takeaways
- Normalise so each fact is stored once, which avoids update/insert/delete anomalies.
- 1NF: atomic values; 2NF: depends on the whole key; 3NF: nothing but the key.
- Many-to-many relationships need a junction table.
- Historical values (like the price paid) aren't duplication. They're different facts.
- Denormalise deliberately, for read performance, and keep the copies in sync.

## example: Spot the 1NF violation and fix it
```sql
DROP TABLE IF EXISTS bad_orders;
CREATE TABLE bad_orders (order_id INT, products TEXT);
INSERT INTO bad_orders VALUES (1, 'Mouse,Lamp'), (2, 'Desk');

-- Splitting the list shows what the normalised rows should be:
SELECT order_id, TRIM(p) AS product
FROM bad_orders, unnest(string_to_array(products, ',')) AS p
ORDER BY order_id;
```
Comma-separated lists can't be joined, indexed or constrained properly. Each item should be its own row.

## example: Our schema's relationships
```sql
SELECT tc.table_name AS child_table, kcu.column_name AS fk_column,
       ccu.table_name AS parent_table, ccu.column_name AS parent_column
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu
  ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
JOIN information_schema.constraint_column_usage ccu
  ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
WHERE tc.constraint_type = 'FOREIGN KEY'
ORDER BY child_table;
```
This is the ER diagram as rows: every foreign-key arrow in the sample database.

## example: Price at time of sale vs current price
```sql
SELECT i.order_id, p.name, i.unit_price AS paid, p.price AS current_price
FROM order_items i JOIN products p ON p.product_id = i.product_id
WHERE i.unit_price <> p.price;
```
These differences are real history. If we had looked up the price from products, we'd rewrite history.

## example: Normalising a messy import
```sql
DROP TABLE IF EXISTS raw_sales, n_products, n_sales;
CREATE TABLE raw_sales (sale_id INT, product_name TEXT, category TEXT, amount NUMERIC);
INSERT INTO raw_sales VALUES
  (1,'Pen','Stationery',2.5),(2,'Pen','Stationery',2.5),(3,'Lamp','Home',30),(4,'Pen','Stationery',2.5);

CREATE TABLE n_products (product_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name TEXT UNIQUE, category TEXT);
INSERT INTO n_products (name, category) SELECT DISTINCT product_name, category FROM raw_sales;

CREATE TABLE n_sales (sale_id INT PRIMARY KEY, product_id INT REFERENCES n_products, amount NUMERIC);
INSERT INTO n_sales SELECT r.sale_id, p.product_id, r.amount FROM raw_sales r JOIN n_products p ON p.name = r.product_name;

SELECT s.sale_id, p.name, p.category, s.amount FROM n_sales s JOIN n_products p USING (product_id) ORDER BY s.sale_id;
```
Product facts now live once; sales refer to them by id.

## example: A denormalised reporting table
```sql
DROP TABLE IF EXISTS report_order_summary;
CREATE TABLE report_order_summary AS
SELECT o.order_id, o.order_date, o.status,
       c.first_name || ' ' || c.last_name AS customer, c.country,
       SUM(i.quantity * i.unit_price) AS order_total, SUM(i.quantity) AS items
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
JOIN order_items i ON i.order_id = o.order_id
GROUP BY o.order_id, c.customer_id;
SELECT * FROM report_order_summary ORDER BY order_total DESC LIMIT 5;
```
It's wide and fast to query for dashboards, but it duplicates data and must be rebuilt when sources change.

## challenge: medium
The table `contacts(name, phones)` stores phone numbers as comma-separated text. Create the table with the row `('Ana', '111,222')` and `('Ben', '333')`, then write a query returning one row per `(name, phone)`.

### hint
`unnest(string_to_array(phones, ','))`

### solution
```sql
CREATE TABLE contacts (name TEXT, phones TEXT);
INSERT INTO contacts VALUES ('Ana', '111,222'), ('Ben', '333');
SELECT name, unnest(string_to_array(phones, ',')) AS phone FROM contacts;
```

## challenge: hard
Design a normalised many-to-many schema for **students** and **courses**: `students(student_id PK, name)`, `courses(course_id PK, title)`, and a junction table `enrollments(student_id FK, course_id FK, PRIMARY KEY(student_id, course_id))`. Insert students 1 'Ana' and 2 'Ben', courses 10 'SQL' and 20 'Python', and enroll Ana in both courses and Ben in SQL. Finally select `name`, `title` for every enrollment.

### solution
```sql
CREATE TABLE students (student_id INT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE courses (course_id INT PRIMARY KEY, title TEXT NOT NULL);
CREATE TABLE enrollments (
  student_id INT REFERENCES students(student_id),
  course_id INT REFERENCES courses(course_id),
  PRIMARY KEY (student_id, course_id)
);
INSERT INTO students VALUES (1, 'Ana'), (2, 'Ben');
INSERT INTO courses VALUES (10, 'SQL'), (20, 'Python');
INSERT INTO enrollments VALUES (1, 10), (1, 20), (2, 10);
SELECT s.name, c.title FROM enrollments e JOIN students s USING (student_id) JOIN courses c USING (course_id);
```

## quiz
### A column `tags` contains 'red,blue,green'. Which normal form does this break?
- [x] 1NF
- [ ] 2NF
- [ ] 3NF
- [ ] None
> 1NF requires atomic values: one value per cell.

### In `order_items(order_id, product_id, quantity, product_name)` with PK (order_id, product_id), why is product_name a problem?
- [ ] It's too long
- [x] It depends on only part of the key (product_id), which violates 2NF
- [ ] It violates 1NF
- [ ] It should be the primary key
> Partial dependency on a composite key, so move it to products.

### `employees(id, dept_id, dept_name)`: dept_name depends on dept_id, not on id. This violates…
- [ ] 1NF
- [ ] 2NF
- [x] 3NF
- [ ] Nothing
> A transitive dependency (id → dept_id → dept_name). Move department data to its own table.

### Why does order_items have its own unit_price?
- [ ] It's a design mistake
- [x] To record the price actually paid at that time, which can differ from today's price
- [ ] For faster joins
- [ ] Because of 1NF
> It's a historical fact, not redundant data.

## mistake: Comma-separated lists in a column
They're impossible to join, index or validate. Use a child table (or a proper array/jsonb column, consciously).

## mistake: Over-normalising
Splitting every attribute into its own table (e.g. a `first_names` table) adds joins without benefit. Normalise to 3NF; go further only when you have a reason.

## mistake: Denormalising without a sync strategy
A stored `order_total` that isn't updated when items change becomes silently wrong. Use triggers or regular rebuilds, or compute it in a view.

## study
- Take a spreadsheet you know (grades, expenses) and normalise it into 3NF tables on paper.
- Draw the ER diagram of the sample database from the "relationships" example output.
- Build the students/courses schema in the playground and write 5 queries against it.
- Do the Practice tasks.
- Read about normal forms (Wikipedia has good examples) and star schemas.

## resources
- [Database normalisation (Wikipedia)](https://en.wikipedia.org/wiki/Database_normalization) — clear examples of each normal form
- [PostgreSQL: Data Definition chapter](https://www.postgresql.org/docs/current/ddl.html) — tools to implement your design
- [Star schema (Wikipedia)](https://en.wikipedia.org/wiki/Star_schema) — denormalised analytics design
- [dbdiagram.io](https://dbdiagram.io/) — free tool to draw ER diagrams
