id: data-mesh
title: Data mesh and data products
level: advanced
summary: Model a registry of domain-owned data products with owners, contracts and SLAs, and query it for missing ownership, SLA breaches and downstream impact.
keywords: data mesh data product domain ownership contract sla federated governance registry lineage catalog recursive cte

## explain
**Data mesh** is an organisational pattern, not a tool. Four principles:

1. **Domain ownership**: the team closest to the data (orders, payments, shipping) owns and serves it.
2. **Data as a product**: each dataset has an owner, documentation, a contract (schema and meaning), quality guarantees and a **service level** (for example, fresh within 6 hours). Consumers can discover it in a catalog.
3. **Self-serve platform**: a central platform team provides shared tooling (storage, pipelines, CI, catalog) so domains do not each build everything.
4. **Federated governance**: global rules (security, privacy, naming, interoperability) agreed jointly and enforced by automation.

It helps when a central data team is a bottleneck and domains have the skills to own data. It hurts when you have a small company, little platform support, or no one willing to be on call for their data. Many organisations adopt parts of it (clear owners and contracts) without a full mesh.

A practical core is a **registry** of data products you can query: who owns each, what is promised, and what depends on what. The SQL below builds one.

## analogy
A central kitchen cooks for everyone and becomes the bottleneck. A food court gives each stall ownership of its menu under shared hygiene rules and shared tables and plumbing: that is the mesh.

## realWorld
A payments domain publishes a `payments.settled` product with a contract and a 4-hour freshness promise. Finance and risk consume it knowing who to contact, and a platform check alerts the payments team when it goes stale.

## takeaways
- Mesh is ownership plus contracts plus a platform, not a product you buy.
- Every data product needs an owner, a contract and a service level.
- Governance is federated but enforced by automation.
- Query your registry to find gaps: no owner, stale, or heavily depended on.

## example: A registry and an ownership check
```sql
CREATE TEMP TABLE data_products (product text PRIMARY KEY, domain text, owner text, description text, freshness_sla_hours int, last_loaded timestamp);
INSERT INTO data_products VALUES
 ('orders.daily',   'orders',   'orders-team',  'Daily order facts', 24, '2024-06-02 06:00'),
 ('payments.settled','payments','payments-team','Settled payments',   4, '2024-06-02 02:00'),
 ('shipping.events','shipping', NULL,           'Parcel events',      6, '2024-06-02 05:00'),
 ('customers.dim',  'customers','crm-team',     NULL,                48, '2024-05-30 12:00');

SELECT product, CASE WHEN owner IS NULL THEN 'no owner' ELSE 'no description' END AS problem
FROM data_products WHERE owner IS NULL OR description IS NULL ORDER BY product;
```
Two products fail the "has an owner and a description" rule, which is the minimum for a data product.

## example: SLA breaches against a fixed time
```sql
CREATE TEMP TABLE dp (product text, freshness_sla_hours int, last_loaded timestamp);
INSERT INTO dp VALUES
 ('orders.daily', 24, '2024-06-02 06:00'),
 ('payments.settled', 4, '2024-06-02 02:00'),
 ('customers.dim', 48, '2024-05-30 12:00');

SELECT product,
       ROUND(EXTRACT(EPOCH FROM (TIMESTAMP '2024-06-02 12:00' - last_loaded)) / 3600, 1) AS age_hours,
       freshness_sla_hours
FROM dp
WHERE TIMESTAMP '2024-06-02 12:00' - last_loaded > freshness_sla_hours * INTERVAL '1 hour'
ORDER BY product;
```
At noon, `payments.settled` is 10 hours old against a 4-hour promise and `customers.dim` is 72 hours old against 48, so both breach their SLA. In production you would use `now()` instead of a fixed time.

## example: Downstream impact with a recursive query
```sql
CREATE TEMP TABLE dependencies (upstream text, downstream text);
INSERT INTO dependencies VALUES
 ('payments.settled', 'finance.revenue'), ('orders.daily', 'finance.revenue'),
 ('finance.revenue', 'exec.dashboard'), ('orders.daily', 'ops.dashboard');

WITH RECURSIVE impact AS (
  SELECT downstream, 1 AS depth FROM dependencies WHERE upstream = 'payments.settled'
  UNION ALL
  SELECT d.downstream, i.depth + 1 FROM dependencies d JOIN impact i ON d.upstream = i.downstream
)
SELECT downstream, depth FROM impact ORDER BY depth, downstream;
```
If `payments.settled` breaks, `finance.revenue` and then `exec.dashboard` are affected. This is the same impact analysis a catalog's lineage view gives you.

## challenge: easy ordered
Create temp table `prod(name text, owner text, contract_url text)` with rows ('a', 'team-a', 'u1'), ('b', NULL, 'u2'), ('c', 'team-c', NULL), ('d', 'team-d', 'u4'). Return the `name` of products missing an owner **or** a contract, ordered by name.

### solution
```sql
CREATE TEMP TABLE prod (name text, owner text, contract_url text);
INSERT INTO prod VALUES ('a', 'team-a', 'u1'), ('b', NULL, 'u2'), ('c', 'team-c', NULL), ('d', 'team-d', 'u4');
SELECT name FROM prod WHERE owner IS NULL OR contract_url IS NULL ORDER BY name;
```

## challenge: medium ordered
Create temp tables `owners(domain text, owner text)` with ('orders', 'o-team'), ('payments', 'p-team') and `products(product text, domain text)` with ('orders.daily','orders'), ('payments.settled','payments'), ('shipping.events','shipping'). Return every product with its owner (`NULL` when the domain has none) as `product`, `owner`, ordered by product.

### solution
```sql
CREATE TEMP TABLE owners (domain text, owner text);
INSERT INTO owners VALUES ('orders', 'o-team'), ('payments', 'p-team');
CREATE TEMP TABLE products (product text, domain text);
INSERT INTO products VALUES ('orders.daily', 'orders'), ('payments.settled', 'payments'), ('shipping.events', 'shipping');
SELECT p.product, o.owner FROM products p LEFT JOIN owners o USING (domain) ORDER BY p.product;
```

## quiz
### What is a data product in a mesh?
- [ ] Any table in the warehouse
- [x] A dataset with an owner, contract, quality guarantees and a service level
- [ ] A dashboard
- [ ] A Kafka topic
> Treating data as a product means accountability and a promise to consumers.

### When is a full data mesh a poor fit?
- [ ] Large organisations with many domains
- [x] Small teams without platform support or domain ownership skills
- [ ] When governance matters
- [ ] When data is distributed
> The organisational overhead outweighs the benefit.

## mistake: Calling a central warehouse a mesh
Without domain ownership and contracts it is still a central warehouse. Ownership is the point.

## mistake: Ownership with no platform
Each domain reinvents pipelines and quality tools. Provide shared self-serve tooling.

## study
- List five datasets you know and fill in owner, contract and SLA for each; note which cannot be filled in.
- Read Fowler's four data mesh principles and decide which two you would adopt first.

## resources
- [Data Mesh Principles (Martin Fowler)](https://martinfowler.com/articles/data-mesh-principles.html) — the core article
- [Data Contract specification](https://datacontract.com/) — contract format
