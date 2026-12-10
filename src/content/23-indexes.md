id: indexes
order: 23
title: Indexes
level: advanced
icon: ⚡
prereqs: transactions
keywords: create index btree hash gin gist unique index composite partial expression covering performance
summary: Make queries fast with B-tree and other index types, and learn when indexes help or hurt.

## explain
An **index** is a separate data structure that lets PostgreSQL find rows **without scanning the whole table**. Without an index, `WHERE email = 'x'` has to check every row (a *sequential scan*). With one, it can jump almost straight to the match.

```sql
CREATE INDEX idx_orders_customer ON orders (customer_id);
```

### B-tree: the default
A balanced tree kept in sorted order. It supports `=`, `<`, `<=`, `>`, `>=`, `BETWEEN`, `IN`, `IS NULL`, `ORDER BY`, and `LIKE 'prefix%'` (with the C collation or a `text_pattern_ops` index). It's the right choice most of the time.

### Indexes PostgreSQL creates for you
**PRIMARY KEY** and **UNIQUE** constraints automatically create a unique B-tree index. **Foreign keys do NOT get an index automatically.** Index FK columns that you join or filter on (like `orders.customer_id`).

### Composite (multi-column) indexes
```sql
CREATE INDEX ON orders (customer_id, order_date);
```
Column order matters. This index helps queries filtering on `customer_id`, or on `customer_id` **and** `order_date`, but it's much less useful for queries filtering only on `order_date` (the "leftmost prefix" rule).

### Special kinds
| Kind | Example | Use |
|---|---|---|
| **Unique** | `CREATE UNIQUE INDEX ON users (email)` | enforce uniqueness |
| **Partial** | `CREATE INDEX ON orders (order_date) WHERE status = 'pending'` | index only the rows you query |
| **Expression** | `CREATE INDEX ON customers (LOWER(email))` | supports `WHERE LOWER(email) = …` |
| **Covering** | `CREATE INDEX ON orders (customer_id) INCLUDE (status)` | allows index-only scans |

### Other index types
- **GIN**: for "contains" searches in `jsonb`, arrays and full-text search (`@>`, `?`, `@@`).
- **GiST / SP-GiST**: geometric data, ranges, nearest-neighbour searches.
- **BRIN**: tiny indexes for huge, naturally ordered tables (e.g. time-series logs).
- **Hash**: equality only. B-tree is usually just as good.

### The cost of indexes
Indexes aren't free:
- Every INSERT/UPDATE/DELETE must also update every index, so **writes get slower**.
- They take disk space and memory.
- The planner may **not use** an index if a query returns a large share of the table; a sequential scan is cheaper then.
- Small tables (like our sample data) are usually scanned sequentially, because that's faster for a few pages.

### Rules of thumb
- Index columns used in `WHERE`, `JOIN … ON` and `ORDER BY` of frequent queries.
- Index foreign keys.
- Prefer few well-chosen composite indexes over many single-column ones.
- Measure with **EXPLAIN ANALYZE** (next topic) before and after.
- Drop unused indexes.

## analogy
An index is the **index at the back of a textbook**. To find "photosynthesis", you don't read every page; you look it up alphabetically and jump to page 212. But every time the book is revised, the index has to be updated too, and an index for every single word would be bigger than the book.

## syntax
```sql
CREATE [UNIQUE] INDEX [CONCURRENTLY] [name] ON table [USING btree|gin|gist|brin|hash] (col [, col2] | (expression))
  [INCLUDE (cols)] [WHERE condition];
DROP INDEX [IF EXISTS] name;
```

## realWorld
"The page is slow" is often fixed by one well-chosen index. Backend developers and DBAs read query plans, add indexes for slow queries, and remove unused ones. On production systems, `CREATE INDEX CONCURRENTLY` builds an index without blocking writes.

## takeaways
- Indexes speed up reads but slow down writes and use space.
- B-tree is the default and handles equality, ranges and sorting.
- PK/UNIQUE are indexed automatically; foreign keys are not.
- In composite indexes, column order matters (the leftmost prefix rule).
- Partial and expression indexes target specific queries.

## example: List existing indexes
```sql
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;
```
Notice the automatic indexes for primary keys and for the UNIQUE email.

## example: Index on a foreign key
```sql
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders (customer_id);
SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'orders';
```

## example: Seeing an index being used
```sql
DROP TABLE IF EXISTS big_numbers;
CREATE TABLE big_numbers AS
SELECT g AS id, md5(g::text) AS hash FROM generate_series(1, 50000) AS g;
ANALYZE big_numbers;

EXPLAIN SELECT * FROM big_numbers WHERE id = 31337;
```
Without an index the plan says **Seq Scan**. Now run this in the Lab:
`CREATE INDEX ON big_numbers (id); EXPLAIN SELECT * FROM big_numbers WHERE id = 31337;`
and you'll see an **Index Scan**.

## example: Expression index for case-insensitive search
```sql
CREATE INDEX IF NOT EXISTS idx_customers_lower_email ON customers (LOWER(email));
EXPLAIN SELECT * FROM customers WHERE LOWER(email) = 'alice@example.com';
```
With only 15 rows the planner may still choose a Seq Scan. That's correct, because scanning one tiny page is cheaper.

## example: Partial index
```sql
CREATE INDEX IF NOT EXISTS idx_pending_orders ON orders (order_date) WHERE status = 'pending';
SELECT indexname, indexdef FROM pg_indexes WHERE indexname = 'idx_pending_orders';
```
It only contains pending orders: small and fast for "pending order" queries.

## example: Index sizes
```sql
SELECT relname AS index_name, pg_size_pretty(pg_relation_size(oid)) AS size
FROM pg_class
WHERE relkind = 'i' AND relnamespace = 'public'::regnamespace
ORDER BY pg_relation_size(oid) DESC;
```

## challenge: easy
Create an index named **`idx_items_product`** on `order_items(product_id)`.

### check
```sql
SELECT indexname, indexdef LIKE '%(product_id)%' AS on_product FROM pg_indexes WHERE indexname = 'idx_items_product';
```

### solution
```sql
CREATE INDEX idx_items_product ON order_items (product_id);
```

## challenge: medium
Create a **composite** index named **`idx_orders_cust_date`** on `orders` covering `customer_id` then `order_date` (in that order).

### check
```sql
SELECT indexname, indexdef LIKE '%(customer_id, order_date)%' AS right_columns FROM pg_indexes WHERE indexname = 'idx_orders_cust_date';
```

### solution
```sql
CREATE INDEX idx_orders_cust_date ON orders (customer_id, order_date);
```

## challenge: hard
Create a **unique expression index** named **`idx_products_lower_name`** on `LOWER(name)` in `products`, so two products can't have the same name in different capitalization.

### check
```sql
SELECT indexname, indexdef ILIKE '%unique%lower(name)%' AS correct FROM pg_indexes WHERE indexname = 'idx_products_lower_name';
```

### solution
```sql
CREATE UNIQUE INDEX idx_products_lower_name ON products (LOWER(name));
```

## quiz
### Which of these does PostgreSQL index automatically?
- [ ] Foreign key columns
- [x] Primary key and UNIQUE columns
- [ ] Every column
- [ ] Columns used in WHERE
> Only PK and UNIQUE constraints create indexes. You must index FK columns yourself.

### Index on (customer_id, order_date). Which WHERE benefits LEAST?
- [ ] customer_id = 5
- [ ] customer_id = 5 AND order_date > '2024-01-01'
- [x] order_date > '2024-01-01'
- [ ] customer_id IN (1, 2)
> Composite B-trees work best from the leftmost column.

### Why might PostgreSQL ignore an index?
- [ ] Indexes only work on Sundays
- [x] The table is small or the query returns many rows, so a sequential scan is cheaper
- [ ] Indexes must be enabled with a setting
- [ ] Because of foreign keys
> The planner estimates costs and picks the cheapest plan.

### What's a downside of having many indexes?
- [ ] Slower SELECTs
- [x] Slower INSERT/UPDATE/DELETE and more storage
- [ ] Data loss
- [ ] They disable constraints
> Every write must update all the relevant indexes.

## mistake: Indexing everything
Each extra index slows writes and uses memory. Index for real query patterns, and check `pg_stat_user_indexes` for indexes that are never used.

## mistake: Functions defeat plain indexes
`WHERE LOWER(email) = …` or `WHERE date_trunc('day', created_at) = …` can't use a plain index on the column. Use an expression index or rewrite as a range (`created_at >= … AND created_at < …`).

## mistake: Leading wildcard searches
`LIKE '%mouse%'` can't use a B-tree. Use the `pg_trgm` extension with a GIN index, or full-text search.

## study
- Do the big_numbers experiment in the Lab: EXPLAIN before and after CREATE INDEX.
- List all indexes in the sample database and explain why each exists.
- For each Practice task, write a query that would benefit from the index.
- Read the Indexes chapter of the docs (types, multicolumn, partial, expression).
- Read the first chapters of "Use The Index, Luke": the best free guide on indexing.

## resources
- [Indexes (official chapter)](https://www.postgresql.org/docs/current/indexes.html) — types, multicolumn, partial, expression
- [CREATE INDEX reference](https://www.postgresql.org/docs/current/sql-createindex.html) — all options
- [Use The Index, Luke!](https://use-the-index-luke.com/) — free book on SQL indexing and performance
- [Index Types](https://www.postgresql.org/docs/current/indexes-types.html) — B-tree, hash, GiST, GIN, BRIN
