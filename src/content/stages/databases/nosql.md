id: nosql
title: NoSQL models & JSONB
level: intermediate
summary: Compare document, key-value, wide-column and graph models, and use Postgres JSONB as a flexible document store.
keywords: nosql document key value wide column graph mongodb dynamodb cassandra redis jsonb flexible schema

## explain
"NoSQL" covers several data models, each optimised for particular access patterns:

| Model | Example | Good for |
|---|---|---|
| **Key-value** | Redis, DynamoDB | caches, sessions, lookup by key at huge scale |
| **Document** | MongoDB, Firestore | nested, evolving JSON objects per entity |
| **Wide-column** | Cassandra, Bigtable | massive write throughput, time series, known query patterns |
| **Graph** | Neo4j | relationships and traversals (fraud rings, recommendations) |

They usually trade **joins and flexible ad-hoc queries** for **horizontal scale and schema flexibility**; design starts from the *queries* (denormalise accordingly) rather than from the entities.

For data engineers, NoSQL stores are mostly **sources**: you extract JSON/CDC from them into a warehouse, flatten nested structures, and cope with changing schemas.

PostgreSQL's **JSONB** gives you document features inside a relational database: store JSON, index it with GIN, query with `->`, `->>`, `@>`, and mix with SQL.

## analogy
A relational table is a spreadsheet with fixed columns; a document store is a filing cabinet of folders where each folder can hold different papers.

## realWorld
An events API returns nested JSON with optional fields; landing it in a JSONB column first protects the pipeline when a producer adds a field.

## takeaways
- Choose the NoSQL model by the access pattern.
- NoSQL trades ad-hoc joins for scale and flexibility.
- Flatten and type documents on the way into analytics.
- JSONB handles semi-structured data in Postgres.

## example: Query JSONB documents
```sql
CREATE TEMP TABLE events (id serial, doc jsonb);
INSERT INTO events (doc) VALUES
 ('{"user": "ann", "type": "click", "props": {"page": "/home", "ms": 120}}'),
 ('{"user": "bo", "type": "buy", "props": {"sku": "A1", "amount": 30}}'),
 ('{"user": "ann", "type": "buy", "props": {"sku": "B2", "amount": 12}, "coupon": "X"}');
SELECT doc->>'user' AS user_name, doc->>'type' AS type, (doc->'props'->>'amount')::int AS amount
FROM events ORDER BY id;
```
`->` returns JSON, `->>` returns text; missing keys give NULL instead of an error, which tolerates schema changes.

## example: Containment filter and flattening
```sql
CREATE TEMP TABLE e (doc jsonb);
INSERT INTO e VALUES ('{"type": "buy", "items": [{"sku": "A", "q": 2}, {"sku": "B", "q": 1}]}'), ('{"type": "view", "items": []}');
SELECT doc->>'type' AS type, i->>'sku' AS sku, (i->>'q')::int AS qty
FROM e, jsonb_array_elements(doc->'items') AS i
WHERE doc @> '{"type": "buy"}' ORDER BY sku;
```
`@>` tests containment (index-friendly with GIN), and `jsonb_array_elements` turns an array into rows: the standard "flatten nested data" step.

## example: GIN index on JSONB
```sql
CREATE TEMP TABLE big_docs AS SELECT jsonb_build_object('id', g, 'tag', CASE WHEN g % 100 = 0 THEN 'rare' ELSE 'common' END) AS doc FROM generate_series(1, 5000) g;
CREATE INDEX big_docs_gin ON big_docs USING gin (doc);
SELECT COUNT(*) AS rare FROM big_docs WHERE doc @> '{"tag": "rare"}';
```
A GIN index speeds up containment queries over documents.

## challenge: easy ordered
Given a one-row query on the literal `'{"a": {"b": 42}}'::jsonb`, return the value of `a.b` as an integer column `b`.

### solution
```sql
SELECT ('{"a": {"b": 42}}'::jsonb -> 'a' ->> 'b')::int AS b;
```

## challenge: medium ordered
Create temp table `orders_doc(doc jsonb)` with two documents `{"id": 1, "lines": [{"p": "x", "q": 2}, {"p": "y", "q": 3}]}` and `{"id": 2, "lines": [{"p": "x", "q": 1}]}`. Return `order_id` (id) and `total_qty` (sum of line q), ordered by order id.

### solution
```sql
CREATE TEMP TABLE orders_doc (doc jsonb);
INSERT INTO orders_doc VALUES ('{"id": 1, "lines": [{"p": "x", "q": 2}, {"p": "y", "q": 3}]}'), ('{"id": 2, "lines": [{"p": "x", "q": 1}]}');
SELECT (doc->>'id')::int AS order_id, SUM((l->>'q')::int) AS total_qty
FROM orders_doc, jsonb_array_elements(doc->'lines') AS l
GROUP BY 1 ORDER BY 1;
```

## quiz
### Which model suits a session cache?
- [ ] Graph
- [x] Key-value
- [ ] Wide-column
- [ ] Document
> Single-key lookups at high speed.

### What does `jsonb_array_elements` do?
- [ ] Sorts arrays
- [x] Expands a JSON array into one row per element
- [ ] Validates JSON
- [ ] Creates an index
> It is the usual way to flatten nested data in SQL.

## mistake: Using a document store for relational, join-heavy data
You end up re-implementing joins in code. Use a relational database.

## mistake: Storing everything in one JSONB column forever
You lose types, constraints and performance. Promote stable fields to real columns.

## study
- Flatten a nested JSON API response into three relational tables.
- Model the same data once for MongoDB and once for Postgres, and compare the queries.

## resources
- [PostgreSQL JSON types](https://www.postgresql.org/docs/current/datatype-json.html) — official
- [MongoDB data modeling](https://www.mongodb.com/docs/manual/data-modeling/) — official
