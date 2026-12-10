id: lake-lakehouse
title: Warehouse vs lake vs lakehouse
level: intermediate
summary: Compare schema-on-write and schema-on-read in SQL, and see what a lakehouse adds: ACID and constraints over open files.
keywords: data lake warehouse lakehouse schema on read schema on write acid open format delta iceberg swamp

## explain
| | Data warehouse | Data lake | Lakehouse |
|---|---|---|---|
| Data | structured, modeled | any: files, JSON, logs, images | any, with table structure |
| Schema | **on write**: validated before load | **on read**: interpreted when queried | on write for tables, flexible for raw |
| Storage | proprietary or managed | cheap object storage + open formats | object storage + table format (Delta, Iceberg, Hudi) |
| Transactions | ACID | none by default | ACID via transaction log |
| Risk | rigid, costlier storage | becomes a **data swamp** (no governance, quality unknown) | needs good practice |

A **warehouse** gives reliability and fast SQL but struggles with raw, unstructured or huge cheap data. A **lake** is cheap and flexible but has no guarantees. A **lakehouse** puts warehouse-style tables (ACID, schema enforcement, time travel) on lake storage so BI, data engineering and ML share one copy of data.

Choosing: start from needs. Mostly structured analytics with a small team → a managed warehouse is simplest. Lots of raw/semi-structured data, ML, or multi-engine access → lake/lakehouse. Many teams run both (warehouse for marts, lake for raw).

## analogy
A warehouse is a supermarket shelf of labelled products; a lake is a giant storage shed of unlabelled boxes; a lakehouse is the shed with an inventory system that guarantees counts and labels.

## realWorld
Raw JSON events land in a lake; Delta/Iceberg tables on top give ACID updates and time travel; BI tools query the gold tables with SQL.

## takeaways
- Schema-on-write validates early; schema-on-read defers interpretation.
- Lakes without governance become swamps.
- Lakehouses add transactions and enforcement on open storage.
- Pick by data variety, team skills and workloads.

## example: Schema on read
```sql
CREATE TEMP TABLE raw_events (line text);
INSERT INTO raw_events VALUES ('{"user": "ann", "amount": 10}'), ('{"user": "bo", "amount": "oops"}'), ('not json at all');
SELECT line, (line ~ '^\{.*\}$') AS looks_like_json FROM raw_events ORDER BY line;
```
A lake accepts anything; problems are found only when you read. Here one line is not even JSON.

## example: Schema on write
```sql
CREATE TEMP TABLE events (user_name text NOT NULL, amount numeric NOT NULL CHECK (amount >= 0));
INSERT INTO events VALUES ('ann', 10);
INSERT INTO events VALUES ('bo', 'oops');
```
The second insert fails: bad data is rejected at load time (this example is expected to fail), the warehouse/lakehouse approach.

## example: Promote raw to a typed table with a quarantine
```sql
CREATE TEMP TABLE raw AS SELECT * FROM (VALUES ('ann', '10'), ('bo', 'oops'), ('cy', '7')) v(user_name, amount);
CREATE TEMP TABLE typed AS SELECT user_name, amount::numeric AS amount FROM raw WHERE amount ~ '^[0-9]+(\.[0-9]+)?$';
CREATE TEMP TABLE bad AS SELECT * FROM raw WHERE amount !~ '^[0-9]+(\.[0-9]+)?$';
SELECT (SELECT COUNT(*) FROM typed) AS good_rows, (SELECT COUNT(*) FROM bad) AS quarantined;
```
This is the lakehouse pattern: keep raw flexible, validate when creating tables.

## challenge: easy ordered
From `raw_t` below, return rows whose `amount` text is a valid integer, as `who`, `amount` (integer), ordered by who.

### starter
```sql
CREATE TEMP TABLE raw_t AS SELECT * FROM (VALUES ('a', '5'), ('b', 'x'), ('c', '12')) v(who, amount);
```

### solution
```sql
CREATE TEMP TABLE raw_t AS SELECT * FROM (VALUES ('a', '5'), ('b', 'x'), ('c', '12')) v(who, amount);
SELECT who, amount::int AS amount FROM raw_t WHERE amount ~ '^[0-9]+$' ORDER BY who;
```

## challenge: medium ordered
Count how many rows of the same `raw_t` would be rejected by a typed table (invalid integer), as `rejected`.

### starter
```sql
CREATE TEMP TABLE raw_t AS SELECT * FROM (VALUES ('a', '5'), ('b', 'x'), ('c', '12'), ('d', '')) v(who, amount);
```

### solution
```sql
CREATE TEMP TABLE raw_t AS SELECT * FROM (VALUES ('a', '5'), ('b', 'x'), ('c', '12'), ('d', '')) v(who, amount);
SELECT COUNT(*) AS rejected FROM raw_t WHERE amount !~ '^[0-9]+$';
```

## quiz
### What is schema-on-read?
- [ ] Validating data before loading
- [x] Interpreting the structure when the data is queried
- [ ] Reading schemas aloud
- [ ] Encrypting schemas
> Lakes store first and interpret later.

### What does a lakehouse add to a lake?
- [ ] More storage
- [x] ACID transactions and table structure over open files
- [ ] A faster network
- [ ] Nothing
> Table formats provide the transaction log.

## mistake: A lake without ownership or catalog
It turns into a swamp nobody trusts. Add a catalog, owners and quality checks.

## mistake: Choosing by hype
A small team with structured data rarely needs a lakehouse. Start with the simplest tool that works.

## study
- Draw your project's data flow with raw (lake) and modeled (warehouse) zones.
- Read the original lakehouse paper's motivation section.

## resources
- [Lakehouse paper (CIDR 2021)](https://www.cidrdb.org/cidr2021/papers/cidr2021_paper17.pdf) — the original argument
- [Delta Lake docs](https://docs.delta.io/latest/index.html) — one implementation
