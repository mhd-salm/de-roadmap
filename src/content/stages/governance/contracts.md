id: contracts
title: Data contracts & schema enforcement
level: intermediate
summary: Express a data contract as constraints, validate incoming data against it, and handle breaking changes.
keywords: data contract schema enforcement constraints check not null breaking change versioning producer consumer sla

## explain
A **data contract** is an agreement between a data **producer** and its **consumers** about a dataset: **schema** (columns, types, nullability), **semantics** (what values mean, units, keys), **quality rules** (ranges, uniqueness, allowed values), **freshness/SLA**, **ownership** and a **versioning/change policy**.

Why: most pipeline breakages are upstream changes nobody announced (a renamed column, a unit change). A contract makes expectations explicit and **testable**, and moves detection to the producer's CI.

### Enforcing
- In the database: **types, NOT NULL, CHECK, UNIQUE, foreign keys, enums**.
- At ingestion: validate batches against the contract; **quarantine** violations.
- In CI: compare the proposed schema to the published contract and fail on **breaking changes** (removing/renaming a column, changing a type, making nullable → required).
- **Non-breaking**: adding an optional column. Breaking changes need a new version and a deprecation period.

## analogy
A contract is a menu: the kitchen may change recipes, but it cannot swap the dish you ordered for something else without telling you.

## realWorld
A backend team renames `amount` to `total_cents` in an event; the contract check in their pull request fails and forces a coordinated migration.

## takeaways
- Contracts cover schema, semantics, quality, freshness, ownership.
- Enforce with constraints, ingestion validation and CI checks.
- Adding optional fields is safe; removing or retyping is breaking.
- Version and deprecate deliberately.

## example: Contract as constraints
```sql
CREATE TEMP TABLE orders_contract (
  order_id int PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('pending', 'shipped', 'delivered', 'cancelled')),
  amount numeric(10,2) NOT NULL CHECK (amount >= 0)
);
INSERT INTO orders_contract VALUES (1, 'shipped', 10.50);
INSERT INTO orders_contract VALUES (2, 'lost', 5);
```
The second insert violates the status rule and fails (this example is expected to fail), so bad data never lands.

## example: Validate a batch and quarantine
```sql
CREATE TEMP TABLE incoming AS SELECT * FROM (VALUES (1, 'shipped', 10.5), (2, 'lost', 5.0), (3, 'delivered', -1.0), (4, NULL, 2.0)) v(order_id, status, amount);
SELECT order_id,
       concat_ws('; ',
         CASE WHEN status IS NULL THEN 'status null' END,
         CASE WHEN status NOT IN ('pending', 'shipped', 'delivered', 'cancelled') THEN 'status not allowed' END,
         CASE WHEN amount < 0 THEN 'amount negative' END) AS violations
FROM incoming
WHERE status IS NULL OR status NOT IN ('pending', 'shipped', 'delivered', 'cancelled') OR amount < 0
ORDER BY order_id;
```
Violations are reported with reasons and can go to a quarantine table.

## example: Detecting breaking schema changes
```sql
CREATE TEMP TABLE contract (col text, typ text);
INSERT INTO contract VALUES ('order_id', 'integer'), ('amount', 'numeric'), ('status', 'text');
CREATE TEMP TABLE proposed (col text, typ text);
INSERT INTO proposed VALUES ('order_id', 'integer'), ('total_cents', 'bigint'), ('status', 'text'), ('note', 'text');
SELECT 'removed: ' || c.col AS change FROM contract c LEFT JOIN proposed p USING (col) WHERE p.col IS NULL
UNION ALL
SELECT 'retyped: ' || c.col FROM contract c JOIN proposed p USING (col) WHERE c.typ <> p.typ
UNION ALL
SELECT 'added (non-breaking): ' || p.col FROM proposed p LEFT JOIN contract c USING (col) WHERE c.col IS NULL
ORDER BY 1;
```
`amount` disappeared: breaking. `note` and `total_cents` were added: non-breaking, but the rename shows up as a removal plus an addition.

## challenge: easy ordered
Create a temp table `c1(id int PRIMARY KEY, qty int NOT NULL CHECK (qty > 0))`, insert (1, 5) and (2, 7), and return `COUNT(*) AS n`.

### solution
```sql
CREATE TEMP TABLE c1 (id int PRIMARY KEY, qty int NOT NULL CHECK (qty > 0));
INSERT INTO c1 VALUES (1, 5), (2, 7);
SELECT COUNT(*) AS n FROM c1;
```

## challenge: medium ordered
Given `incoming` rows (1,'a@x'), (2,NULL), (3,'bad'), (4,'d@x'), return the `id` of every row whose email is NULL or does not contain `@`, ordered by id.

### solution
```sql
WITH incoming(id, email) AS (VALUES (1, 'a@x'), (2, NULL), (3, 'bad'), (4, 'd@x'))
SELECT id FROM incoming WHERE email IS NULL OR email NOT LIKE '%@%' ORDER BY id;
```

## quiz
### Which change is breaking?
- [ ] Adding an optional column
- [x] Removing or retyping a column
- [ ] Adding a comment
- [ ] Adding an index
> Consumers depending on it break.

### Where can a contract be enforced?
- [ ] Only in documentation
- [x] In database constraints, ingestion validation and CI checks
- [ ] Only in dashboards
- [ ] Nowhere
> Testable contracts catch problems early.

## mistake: Contracts only in a wiki
Unenforced contracts drift. Automate checks.

## mistake: Silent breaking changes
Announce, version and deprecate. Never repurpose a column.

## study
- Write a contract (YAML or SQL) for one table you own and add a CI check.
- Read about the Open Data Contract Standard.

## resources
- [Open Data Contract Standard](https://bitol-io.github.io/open-data-contract-standard/) — spec
- [dbt model contracts](https://docs.getdbt.com/docs/mesh/govern/model-contracts) — official
