id: redshift
title: Redshift: distribution & sort keys
level: tool
summary: Model how Redshift distributes rows across nodes (KEY, EVEN, ALL) and how skew and sort keys affect performance.
keywords: redshift distribution key sort key even all node slice skew vacuum analyze spectrum copy rpu serverless zone maps

## explain
**Amazon Redshift** is AWS's columnar, massively parallel warehouse. A cluster has a **leader node** (plans queries) and **compute nodes** split into **slices**; each slice stores a share of every table. Performance depends on how rows are spread and ordered:

### Distribution styles
- **KEY**: rows with the same value of the distribution key go to the same slice. If two big tables are distributed on their **join key**, the join happens locally with no data movement.
- **EVEN**: round-robin; balanced but joins must shuffle.
- **ALL**: a full copy on every node; good for **small dimension tables**.
- **AUTO**: Redshift chooses and adapts.
A skewed key (one value with most rows) overloads one slice.

### Sort keys
Data on disk is ordered by the **sort key**; per-block min/max **zone maps** let queries skip blocks. Choose columns used in range filters (often a date).

### Operations
`COPY` from S3 is the fast way to load (many files, parallel); `ANALYZE` updates statistics; `VACUUM` re-sorts and reclaims space (largely automatic now); **Spectrum** queries data in S3; **Redshift Serverless** scales capacity automatically, billed in RPU-hours.

Here you simulate distribution to see balance and join locality.

## analogy
Dealing a deck of cards to four players: dealing by suit keeps all hearts with one player (KEY), dealing one by one is balanced but scatters suits (EVEN), and giving everyone a copy of the rulebook is ALL.

## realWorld
Distributing `orders` and `order_items` on `order_id` makes their join local; the small `products` table uses ALL.

## takeaways
- Distribute big joined tables on the join key; replicate small ones with ALL.
- Avoid skewed distribution keys.
- Sort keys enable block skipping.
- Load with COPY from many files; keep statistics fresh.

## example: How evenly does a key distribute?
```sql
WITH slices AS (SELECT abs(hashtext(customer_id::text)) % 4 AS slice FROM orders)
SELECT slice, COUNT(*) AS rows FROM slices GROUP BY slice ORDER BY slice;
```
Hashing the key spreads customers over four "slices"; counts are similar when the key has many distinct values.

## example: A skewed key
```sql
CREATE TEMP TABLE big AS
SELECT CASE WHEN g % 10 < 8 THEN 'null_customer' ELSE 'c' || g END AS cust FROM generate_series(1, 1000) g;
SELECT abs(hashtext(cust)) % 4 AS slice, COUNT(*) AS rows FROM big GROUP BY 1 ORDER BY rows DESC;
```
80% of rows share one key, so one slice holds most of the data and becomes the bottleneck.

## example: Join locality
```sql
WITH o AS (SELECT order_id, abs(hashtext(order_id::text)) % 4 AS slice FROM orders),
     i AS (SELECT order_id, abs(hashtext(order_id::text)) % 4 AS slice FROM order_items)
SELECT COUNT(*) AS joined_rows, COUNT(*) FILTER (WHERE o.slice = i.slice) AS on_same_slice
FROM o JOIN i USING (order_id);
```
Both tables distributed on `order_id` put matching rows on the same slice every time: no network shuffle for this join.

## challenge: easy ordered
Return the number of distinct slices (hash of `product_id` modulo 4) used by `products`, as `slices_used`.

### solution
```sql
SELECT COUNT(DISTINCT abs(hashtext(product_id::text)) % 4) AS slices_used FROM products;
```

## challenge: medium ordered
Compute the skew of `order_items` when distributed by `product_id` over 4 slices: return `max_rows` (largest slice) and `min_rows` (smallest slice), as one row.

### solution
```sql
WITH s AS (SELECT abs(hashtext(product_id::text)) % 4 AS slice, COUNT(*) AS n FROM order_items GROUP BY 1)
SELECT MAX(n) AS max_rows, MIN(n) AS min_rows FROM s;
```

## quiz
### Which distribution style suits a small dimension table?
- [ ] KEY on a unique column
- [x] ALL
- [ ] EVEN
- [ ] None
> A copy on every node makes joins local.

### What does a sort key give you?
- [ ] Faster inserts
- [x] Block skipping via zone maps on range filters
- [ ] Encryption
- [ ] Compression only
> Ordered data narrows min/max ranges.

## mistake: Distributing on a low-cardinality or null-heavy column
Skew ruins parallelism. Choose a high-cardinality, evenly distributed key.

## mistake: Loading with many single INSERTs
Slow. Use COPY from multiple files in S3.

## study
- Read the Redshift distribution style guidance and apply it to a star schema.
- Look at `SVV_TABLE_INFO` for skew in your own tables.

## resources
- [Redshift: distribution styles](https://docs.aws.amazon.com/redshift/latest/dg/c_choosing_dist_sort.html) — official
- [Redshift: COPY](https://docs.aws.amazon.com/redshift/latest/dg/r_COPY.html) — official
