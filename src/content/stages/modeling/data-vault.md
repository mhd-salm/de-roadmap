id: data-vault
title: Data Vault modeling
level: advanced
summary: Model hubs, links and satellites with hash keys, and rebuild a business view from them.
keywords: data vault hub link satellite hash key business key history raw vault dan linstedt auditability

## explain
**Data Vault 2.0** is a modeling method for the raw/integration layer of an enterprise warehouse, built for **auditability, parallel loading and change tolerance**. It has three table types:

- **Hub**: one row per unique **business key** (customer number, product SKU): `hub_key` (hash of the business key), `business_key`, `load_date`, `record_source`.
- **Link**: relationships between hubs (order links customer and product): hash key of the combination, foreign hub keys, load metadata.
- **Satellite**: descriptive attributes and their **history**, attached to a hub or link: `hub_key`, `load_date`, attributes, `hash_diff` (hash of attributes to detect change), `record_source`.

Everything is **insert-only** and **hash keys** are computed from business keys, so hubs, links and satellites can load in parallel without lookups. Business rules are applied later in a **business vault** and **information marts** (often star schemas) for consumption.

Trade-off: many tables and joins, more complexity than a star schema, but flexible and auditable for large, changing, multi-source enterprises.

## analogy
Hubs are the list of people, links the list of who-knows-whom, satellites are each person's diary entries over time. You never erase, only add.

## realWorld
Regulated industries (banking, insurance) use Data Vault to prove exactly what each source said at every load.

## takeaways
- Hubs hold business keys, links hold relationships, satellites hold history.
- Hash keys allow parallel, lookup-free loads.
- Insert-only gives full audit history.
- Build marts on top for reporting.

## example: Build a hub and satellite
```sql
CREATE TEMP TABLE hub_customer AS
SELECT md5(customer_id::text) AS hub_customer_key, customer_id AS business_key,
       now() AS load_date, 'shop_db' AS record_source
FROM customers;

CREATE TEMP TABLE sat_customer AS
SELECT md5(customer_id::text) AS hub_customer_key, now() AS load_date,
       first_name, city, country,
       md5(coalesce(first_name,'') || '|' || coalesce(city,'') || '|' || coalesce(country,'')) AS hash_diff
FROM customers;

SELECT COUNT(*) AS hubs, (SELECT COUNT(*) FROM sat_customer) AS sats FROM hub_customer;
```
The hub holds only identity; the satellite holds the attributes and a `hash_diff` to detect changes.

## example: Detect a change with hash_diff
```sql
CREATE TEMP TABLE sat (hub_key text, load_date date, city text, hash_diff text);
INSERT INTO sat VALUES ('c1', '2024-01-01', 'Paris', md5('Paris'));
-- new load: Lyon. Insert only if different from the latest satellite row
INSERT INTO sat
SELECT 'c1', '2024-03-01', 'Lyon', md5('Lyon')
WHERE md5('Lyon') IS DISTINCT FROM (SELECT hash_diff FROM sat WHERE hub_key = 'c1' ORDER BY load_date DESC LIMIT 1);
SELECT hub_key, load_date::text, city FROM sat ORDER BY load_date;
```
Reloading the same data would insert nothing, because the hashes match.

## example: A link between hubs
```sql
CREATE TEMP TABLE link_order_product AS
SELECT md5(order_id::text || '|' || product_id::text) AS link_key,
       md5(order_id::text) AS hub_order_key, md5(product_id::text) AS hub_product_key
FROM order_items;
SELECT COUNT(*) AS links, COUNT(DISTINCT hub_order_key) AS orders FROM link_order_product;
```
Links record relationships between business keys without storing any descriptive attributes.

## challenge: easy ordered
Return `business_key` and `hub_key` (md5 of the customer id as text) for customers 1 to 3, ordered by id (`customer_id AS business_key`).

### solution
```sql
SELECT customer_id AS business_key, md5(customer_id::text) AS hub_key
FROM customers WHERE customer_id <= 3 ORDER BY customer_id;
```

## challenge: medium ordered
Create a temp satellite `sat_p` from `products` with `product_id`, `name`, `price` and `hash_diff` = md5 of `name || '|' || price::text`, then return the count of distinct `hash_diff` values as `n`.

### solution
```sql
CREATE TEMP TABLE sat_p AS
SELECT product_id, name, price, md5(name || '|' || price::text) AS hash_diff FROM products;
SELECT COUNT(DISTINCT hash_diff) AS n FROM sat_p;
```

## quiz
### What does a hub store?
- [ ] All attributes
- [x] The unique business key (plus load metadata)
- [ ] Aggregations
- [ ] Only foreign keys
> Descriptions live in satellites.

### What is hash_diff for?
- [ ] Joining hubs
- [x] Detecting whether satellite attributes changed since the last load
- [ ] Encryption
- [ ] Sorting
> Compare one hash instead of every column.

## mistake: Using Data Vault for a small, simple warehouse
The overhead is not worth it. A star schema is enough for small teams.

## mistake: Putting business logic in the raw vault
Keep it raw and auditable; apply rules in the business vault or marts.

## study
- Model your shop data as hubs, links and satellites on paper.
- Compare the join count for one report in vault vs star form.

## resources
- [Data Vault Alliance: what is Data Vault](https://datavaultalliance.com/news/dv/data-vault-2-0/) — overview
- [dbt-vault / AutomateDV](https://automate-dv.readthedocs.io/) — macros that generate vaults
