id: intro
order: 1
title: Databases & SQL
level: beginner
icon: 🗄️
keywords: relational table row column postgres rdbms schema
summary: What a relational database is, what SQL does, and why PostgreSQL is a great place to start.

## explain
A **database** is an organised collection of data that a program, the **database management system (DBMS)**, stores, protects and lets you query. **PostgreSQL** (often just "Postgres") is a free, open-source *relational* DBMS that has been developed since 1986 and is used by companies of every size.

### The relational model
A relational database stores data in **tables** (formally called *relations*):

- A **table** describes one kind of thing, such as `customers` or `orders`.
- A **column** (also called an *attribute*) is one property of that thing, such as `email`. Every column has a **data type** (text, integer, date…), and every value in it must fit that type.
- A **row** (also called a *record* or *tuple*) is one specific thing, such as one customer.
- A **primary key** is a column (or set of columns) whose value uniquely identifies each row, such as `customer_id`.
- A **foreign key** is a column that points at a primary key in another table. For example, `orders.customer_id` points to `customers.customer_id`. This is how tables are *related*.

Rows in a table have **no guaranteed order**. If you want a specific order you must ask for it (you'll learn `ORDER BY` soon).

### What is SQL?
**SQL** (Structured Query Language, pronounced "S-Q-L" or "sequel") is the standard language for working with relational databases. SQL is **declarative**: you describe *what* result you want, and the database's *query planner* works out *how* to get it efficiently.

SQL commands are usually grouped into families:

| Family | Purpose | Main commands |
|---|---|---|
| **DQL**: Data Query Language | read data | `SELECT` |
| **DML**: Data Manipulation Language | change rows | `INSERT`, `UPDATE`, `DELETE` |
| **DDL**: Data Definition Language | define structure | `CREATE`, `ALTER`, `DROP` |
| **TCL**: Transaction Control | group changes safely | `BEGIN`, `COMMIT`, `ROLLBACK` |
| **DCL**: Data Control | permissions | `GRANT`, `REVOKE` |

### Rules of the language
- Statements end with a semicolon `;`.
- Keywords are **case-insensitive**: `SELECT`, `select` and `SeLeCt` all work. People usually write keywords in UPPERCASE so they stand out.
- Unquoted identifiers (table and column names) are folded to **lowercase**, so `Customers` means `customers`. Wrapping a name in double quotes (`"Customers"`) makes it case-sensitive, which is best avoided.
- **Strings use single quotes**: `'London'`. Double quotes are only for identifiers.
- Comments: `-- to the end of the line` or `/* a block */`.

### The sample database
Every example on this roadmap uses a small shop database with these tables:

- **customers**: people who signed up (some have no `city` or `email`, which is useful for learning about NULL)
- **products**: items for sale, each with a `category`, `price` and `stock`
- **orders**: one row per order, linked to a customer, with a `status`
- **order_items**: which products were in each order, and how many
- **employees**: staff, where `manager_id` points to another employee

## analogy
A database is like a **well-organised spreadsheet workbook with strict rules**. Each sheet is a table, each column has a fixed type, and the IDs connect sheets together. Unlike a spreadsheet, it can safely handle millions of rows and many users at once, and it won't let you put "banana" in a date column.

## syntax
```sql
-- The shape of most queries you will write:
SELECT column1, column2      -- what to show
FROM   table_name            -- where it comes from
WHERE  condition             -- which rows (optional)
ORDER BY column1;            -- in what order (optional)
```

## realWorld
Almost every app you use stores its data in a relational database: bank transactions, online shop orders, school grades, social media accounts. Data analysts write SQL to answer business questions, backend developers use it to power apps, and data engineers use it to move and transform data. SQL is consistently one of the most requested skills in tech job listings.

## takeaways
- Data lives in **tables** made of **columns** (typed properties) and **rows** (records).
- **Primary keys** identify rows; **foreign keys** link tables together.
- SQL is **declarative**: you say *what* you want, not *how* to get it.
- Strings use `'single quotes'`; identifiers are case-insensitive unless double-quoted.
- Rows have no inherent order.

## example: Your first query
```sql
SELECT 'Hello, SQL!' AS greeting;
```
`SELECT` can work without any table at all; here it just evaluates a value. `AS greeting` names the output column.

## example: Look at a whole table
```sql
SELECT * FROM customers;
```
`*` means "all columns". This is great for exploring, but in real code you should list the columns you need.

## example: Which version of PostgreSQL is this?
```sql
SELECT version();
```
`version()` is a built-in function. Yes, this really is PostgreSQL, compiled to run inside your browser.

## example: List the tables in the database
```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;
```
`information_schema` is a set of built-in views that describe the database itself (*metadata*). The `public` schema is where your tables go by default.

## example: Use SQL as a calculator
```sql
SELECT 7 + 3 AS sum, 7 * 3 AS product, 7 / 2 AS int_division, 7.0 / 2 AS real_division;
```
Notice that `7 / 2` gives `3`. Dividing two integers in PostgreSQL gives an integer, with the remainder thrown away. Make one side a decimal (`7.0`) to get `3.5`.

## challenge: easy
Show **every column and every row** of the `products` table.

### hint
Use `*` to mean "all columns".

### solution
```sql
SELECT * FROM products;
```

## challenge: easy
Write a query that returns the result of **12 multiplied by 8** as a single value.

### hint
`SELECT` can evaluate expressions without a table, e.g. `SELECT 1 + 1;`

### solution
```sql
SELECT 12 * 8;
```

## challenge: medium
Using `information_schema.columns`, list the `column_name` of every column in the **employees** table.

### hint
Filter with `WHERE table_name = 'employees'`. Table names are stored in lowercase.

### solution
```sql
SELECT column_name
FROM information_schema.columns
WHERE table_name = 'employees';
```

## quiz
### What does a row in a table represent?
- [ ] One property shared by all records
- [x] One individual record, such as a single customer
- [ ] The data type of a column
- [ ] A link to another table
> A **row** is one record. A **column** is a property, and a **foreign key** links tables.

### Which of these correctly writes the text value London in SQL?
- [ ] "London"
- [x] 'London'
- [ ] `London`
- [ ] London
> In SQL, **single quotes** mark string values. Double quotes mark *identifiers* (column/table names).

### `SELECT 9 / 2;` returns…
- [ ] 4.5
- [x] 4
- [ ] 5
- [ ] An error
> Both values are integers, so PostgreSQL does **integer division** and drops the remainder. Use `9.0 / 2` for `4.5`.

### SQL is called declarative because…
- [ ] You must declare every variable first
- [x] You describe the result you want and the database decides how to compute it
- [ ] It only works with declared tables
- [ ] Every statement starts with DECLARE
> The query planner chooses the execution strategy (which indexes, join methods, etc.). You just describe the result.

### Which command family does `CREATE TABLE` belong to?
- [ ] DML
- [ ] DQL
- [x] DDL
- [ ] TCL
> **DDL** (Data Definition Language) defines structure: `CREATE`, `ALTER`, `DROP`.

## mistake: Using double quotes for strings
`WHERE city = "London"` fails with *column "London" does not exist*, because double quotes mean an identifier. Use `'London'`.

## mistake: Expecting rows to come back in insertion order
Without `ORDER BY`, PostgreSQL may return rows in any order, and that order can change after updates or as the table grows. Always use `ORDER BY` when order matters.

## mistake: Forgetting the semicolon between statements
When you run several statements together, each must end with `;`. Otherwise PostgreSQL sees one long, invalid statement.

## study
- Read the Learn tab and sketch the 5 sample tables on paper, drawing arrows for each foreign key.
- Run every example, then run `SELECT * FROM` each of the 5 tables to get familiar with the data.
- Read the official PostgreSQL tutorial chapter "The SQL Language → Concepts".
- Create a `playground` database in the Lab and run `SELECT version();` and some calculator queries there.
- Explain to yourself in one sentence each: table, row, column, primary key, foreign key.

## resources
- [PostgreSQL Tutorial: Concepts](https://www.postgresql.org/docs/current/tutorial-concepts.html) — official docs, short and clear
- [PostgreSQL Tutorial: Introduction to SQL](https://www.postgresql.org/docs/current/tutorial-sql-intro.html) — official docs
- [SQL Key Words](https://www.postgresql.org/docs/current/sql-keywords-appendix.html) — reference list of reserved words
- [SQLBolt](https://sqlbolt.com/) — free interactive beginner lessons
