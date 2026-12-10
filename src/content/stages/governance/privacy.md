id: privacy
title: Privacy, PII & masking
level: intermediate
summary: Find and protect personal data with masking, hashing, pseudonymisation and aggregation thresholds.
keywords: pii gdpr privacy masking hashing pseudonymisation anonymisation retention right to erasure k-anonymity

## explain
**PII** (personally identifiable information) includes names, emails, phone numbers, addresses, IDs, IPs and anything that can identify a person (alone or combined). Laws such as **GDPR** and **CCPA** add duties: lawful purpose, minimisation, retention limits, access and **erasure** requests, breach notification.

### Techniques
- **Minimise**: do not collect or copy what you do not need.
- **Masking**: show `j***@example.com`; used for display and non-production data.
- **Hashing / pseudonymisation**: replace an identifier with a stable token so you can still join and count distinct people; use a **salted** or keyed hash. Pseudonymised data is still personal data legally.
- **Anonymisation / aggregation**: remove identifiability; suppress groups smaller than *k* (e.g. fewer than 5 people) to avoid re-identification.
- **Retention**: delete or archive after the allowed period. **Erasure**: be able to find and delete one person's data everywhere (lakes make this hard: plan for it).

## analogy
Pseudonymisation is replacing names with badge numbers: you can still count and group people, but you need the key list to know who is who, so protect that list.

## realWorld
Customer data copied to a dev warehouse is masked; analytics tables use a hashed customer ID; a "delete my data" request triggers jobs in every system holding that ID.

## takeaways
- Know which columns are PII and tag them.
- Mask or pseudonymise before sharing or copying data.
- Suppress small groups in aggregates.
- Design for retention and erasure from the start.

## example: Masking with SQL
```sql
SELECT customer_id,
       left(first_name, 1) || '***' AS first_name_masked,
       regexp_replace(email, '^(.).*(@.*)$', '\1***\2') AS email_masked
FROM customers ORDER BY customer_id LIMIT 4;
```
The analyst sees enough to recognise the shape, not the real values.

## example: Pseudonymising with a salted hash
```sql
SELECT customer_id,
       left(md5('secret-salt' || email), 12) AS customer_token
FROM customers ORDER BY customer_id LIMIT 4;
```
The same email always gives the same token (so joins work) but the email cannot be read from it. In production use a keyed HMAC and keep the key secret (MD5 is shown only because it is built in).

## example: Suppressing small groups
```sql
SELECT country, COUNT(*) AS customers
FROM customers
GROUP BY country
HAVING COUNT(*) >= 3
ORDER BY country;
```
Groups below the threshold are dropped, a simple form of k-anonymity for published statistics.

## challenge: easy ordered
Return `customer_id` and `email_domain` (the part after `@`) for customers 1 to 3, ordered by id.

### solution
```sql
SELECT customer_id, split_part(email, '@', 2) AS email_domain
FROM customers WHERE customer_id <= 3 ORDER BY customer_id;
```

## challenge: medium ordered
Return the number of **distinct** customers per `country` where there are at least 2, as `country` and `n`, ordered by country.

### solution
```sql
SELECT country, COUNT(DISTINCT customer_id) AS n
FROM customers GROUP BY country HAVING COUNT(DISTINCT customer_id) >= 2 ORDER BY country;
```

## quiz
### Is hashed data always anonymous?
- [ ] Yes
- [x] No: pseudonymised data can often be linked back and is still personal data
- [ ] Only for emails
- [ ] Only in the EU
> Anonymisation needs the data to be non-identifiable by any reasonable means.

### Why suppress small groups?
- [ ] To speed queries
- [x] A group of one or two people can identify an individual
- [ ] SQL forbids small groups
- [ ] For compression
> Re-identification risk is highest in small cohorts.

## mistake: Copying production PII to dev
Dev environments are less protected. Mask or synthesise the data.

## mistake: Forgetting backups and lakes in erasure
Deleted rows may live on in backups, caches and raw files. Document and handle each location.

## study
- List the PII columns in your own project and the technique for each.
- Read your region's key obligations (GDPR articles on minimisation and erasure).

## resources
- [GDPR overview (gdpr.eu)](https://gdpr.eu/what-is-gdpr/) — plain-language intro
- [PostgreSQL pgcrypto](https://www.postgresql.org/docs/current/pgcrypto.html) — hashing and encryption functions
