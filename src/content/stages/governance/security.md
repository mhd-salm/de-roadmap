id: security
title: Access control & row-level security
level: advanced
summary: Apply least privilege with roles, GRANT/REVOKE, column privileges and row-level security policies.
keywords: security rbac role grant revoke least privilege row level security rls policy column privileges encryption secrets

## explain
Data engineers handle sensitive data, so access must be deliberate.

### Principles
- **Least privilege**: grant only what is needed, to roles (groups), not to individuals.
- **Separation**: pipeline roles can write, analyst roles read; nobody uses the superuser for daily work.
- **Encrypt** in transit (TLS) and at rest; keep **secrets** in a secrets manager, never in code.
- **Audit**: log who accessed what.

### In PostgreSQL
- `CREATE ROLE analyst;` then `GRANT SELECT ON orders TO analyst;`.
- **Column-level** privileges: `GRANT SELECT (customer_id, city) ON customers TO analyst;` hides `email`.
- **Row-level security (RLS)**: `ALTER TABLE t ENABLE ROW LEVEL SECURITY; CREATE POLICY ... USING (condition);` filters the rows each role may see, for example each regional manager sees only their country.
- Views can expose a safe subset of a table.

Warehouses offer the same ideas: Snowflake roles and masking policies, BigQuery IAM and column/row policies.

## analogy
Roles are job badges. A badge opens the doors that job needs: the cashier badge opens the till, not the safe.

## realWorld
A shared analytics database where EU staff may only see EU customers is enforced with row-level policies rather than hoping every query remembers a `WHERE`.

## takeaways
- Grant to roles, with the minimum privileges.
- Use column privileges, views or masking for sensitive fields.
- RLS enforces row filters inside the database.
- Never share credentials; rotate secrets.

## example: Roles and GRANT
```sql
CREATE ROLE analyst_demo NOLOGIN;
GRANT SELECT ON products TO analyst_demo;
SET ROLE analyst_demo;
SELECT COUNT(*) AS can_read_products FROM products;
RESET ROLE;
SET ROLE analyst_demo;
SELECT COUNT(*) FROM customers;
```
The role can read `products` but the query on `customers` fails with "permission denied" (the example is expected to fail at the end).

## example: Column privileges hide sensitive columns
```sql
CREATE ROLE support_demo NOLOGIN;
GRANT SELECT (customer_id, first_name, city) ON customers TO support_demo;
SET ROLE support_demo;
SELECT customer_id, first_name, city FROM customers ORDER BY customer_id LIMIT 3;
RESET ROLE;
```
The role can read three columns; selecting `email` would fail.

## example: Row-level security
```sql
CREATE TEMP TABLE sales_rls (id int, country text, amount int);
INSERT INTO sales_rls VALUES (1, 'FR', 10), (2, 'DE', 20), (3, 'FR', 30);
ALTER TABLE sales_rls ENABLE ROW LEVEL SECURITY;
CREATE ROLE fr_manager NOLOGIN;
GRANT SELECT ON sales_rls TO fr_manager;
CREATE POLICY fr_only ON sales_rls FOR SELECT TO fr_manager USING (country = 'FR');
SET ROLE fr_manager;
SELECT * FROM sales_rls ORDER BY id;
RESET ROLE;
```
`fr_manager` sees only the FR rows; the DE row is invisible to them. The table owner still sees everything.

## challenge: easy ordered
Create role `reader_demo` (NOLOGIN), grant it SELECT on `products`, then `SET ROLE reader_demo` and return `COUNT(*) AS n` of products.

### solution
```sql
CREATE ROLE reader_demo NOLOGIN;
GRANT SELECT ON products TO reader_demo;
SET ROLE reader_demo;
SELECT COUNT(*) AS n FROM products;
```

## challenge: medium ordered
Create temp table `docs(id int, owner text, body text)` with rows (1,'ann','x'), (2,'bob','y'), (3,'ann','z'); enable RLS; create role `ann_role` and a policy letting it see only `owner = 'ann'` rows; `SET ROLE ann_role` and return `id` ordered.

### solution
```sql
CREATE TEMP TABLE docs (id int, owner text, body text);
INSERT INTO docs VALUES (1, 'ann', 'x'), (2, 'bob', 'y'), (3, 'ann', 'z');
ALTER TABLE docs ENABLE ROW LEVEL SECURITY;
CREATE ROLE ann_role NOLOGIN;
GRANT SELECT ON docs TO ann_role;
CREATE POLICY ann_policy ON docs FOR SELECT TO ann_role USING (owner = 'ann');
SET ROLE ann_role;
SELECT id FROM docs ORDER BY id;
```

## quiz
### What is least privilege?
- [ ] Giving everyone admin to avoid errors
- [x] Granting only the permissions required for the task
- [ ] Using one shared password
- [ ] Encrypting backups
> Smaller blast radius when something goes wrong.

### What does row-level security do?
- [ ] Encrypts rows
- [x] Filters which rows each role can see or change, enforced by the database
- [ ] Compresses rows
- [ ] Speeds up scans
> Policies add an automatic filter to every query.

## mistake: Using the superuser in pipelines
A bug or leaked credential then has full control. Create dedicated, minimal roles.

## mistake: Secrets in code or logs
Repos and logs are widely readable. Use a secrets manager and mask values in logs.

## study
- Design three roles (loader, transformer, analyst) and the grants each needs.
- Compare Postgres RLS to Snowflake row access policies.

## resources
- [PostgreSQL: privileges](https://www.postgresql.org/docs/current/ddl-priv.html) — official
- [PostgreSQL: row security policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) — official
