id: jsonb
order: 27
title: JSONB & Arrays
level: expert
icon: 🧾
prereqs: plpgsql
keywords: json jsonb arrays -> ->> @> jsonb_build_object jsonb_agg unnest any gin semi-structured
summary: Store and query semi-structured data with JSONB, and lists with PostgreSQL arrays.

## explain
PostgreSQL is relational, but it also handles **semi-structured data** very well.

### json vs jsonb
- `json` stores the text exactly as written (whitespace, key order, duplicate keys) and re-parses it on every use.
- `jsonb` stores a **binary, parsed** form: slightly slower to write, **much faster to query**, supports indexing, and removes duplicate keys. **Use jsonb.**

### Reading JSONB
| Operator | Returns | Example |
|---|---|---|
| `->` | JSON value by key/index | `data -> 'address'` |
| `->>` | **text** value | `data ->> 'color'` |
| `#>` / `#>>` | value at a path | `data #>> '{address,city}'` |
| `@>` | contains? | `data @> '{"color":"red"}'` |
| `?` | key exists? | `data ? 'warranty'` |
| `?\|` / `?&` | any / all of these keys exist | `data ?\| array['a','b']` |

Remember: `->` gives jsonb, and `->>` gives text. For numbers, cast: `(data ->> 'weight')::numeric`.

### Building and changing JSONB
- `jsonb_build_object('k', v, …)`, `jsonb_build_array(…)`, `to_jsonb(row)`
- `jsonb_agg(expr)`: aggregate rows into a JSON array (great for APIs)
- `jsonb_set(doc, '{path}', new_value)`: replace a value
- `doc || '{"new":1}'`: merge objects; `doc - 'key'`: remove a key
- `jsonb_each(doc)`, `jsonb_object_keys(doc)`, `jsonb_array_elements(doc)`: expand JSON into rows
- `jsonb_pretty(doc)`: readable output
- PostgreSQL 12+ also supports **SQL/JSON path**: `jsonb_path_query(doc, '$.items[*].price')`

### Indexing JSONB
`CREATE INDEX ON t USING GIN (data);` speeds up `@>`, `?`, `?|` and `?&` queries. For one hot key, use an expression index: `CREATE INDEX ON t ((data ->> 'sku'))`.

### Arrays
Any type can be an array: `text[]`, `int[]`.
- Literals: `ARRAY['a','b']` or `'{a,b}'::text[]`
- Indexing starts at **1**: `tags[1]`
- `= ANY(arr)`: is this value in the array? → `'sale' = ANY(tags)`
- `@>` contains, `&&` overlaps (any element in common)
- `array_length(arr, 1)`, `cardinality(arr)`, `array_append`, `array_remove`
- `unnest(arr)` expands an array into rows; `array_agg(x)` builds one from rows.

### When to use JSONB (and when not to)
✅ Truly variable attributes (product specs that differ per category), storing external API payloads, event metadata, user settings.
❌ Data you join, filter or constrain on regularly. Put that in proper columns. Foreign keys, NOT NULL and types can't protect values inside JSON, and statistics on JSON contents are weaker.

## analogy
Regular columns are a **form with fixed boxes**. JSONB is an **attached envelope** where each record can include whatever extra papers it needs: a warranty card for electronics, fabric details for furniture. Handy, but the clerk can't check what's inside the envelope as strictly as the boxes on the form.

## syntax
```sql
SELECT data ->> 'key', data -> 'obj' ->> 'nested', data #>> '{a,b}'
FROM t
WHERE data @> '{"key": "value"}' AND data ? 'other_key';

SELECT x FROM t WHERE 'tag' = ANY(tags);
SELECT unnest(tags) FROM t;
```

## realWorld
E-commerce product attributes, webhook payloads from Stripe or GitHub, feature-flag settings, analytics event properties and API responses built with `jsonb_agg` all use JSONB. Arrays are common for tags, roles and lists of ids. Many teams use PostgreSQL with JSONB instead of adding a separate document database.

## takeaways
- Prefer `jsonb` over `json`.
- `->` returns jsonb, `->>` returns text; cast for numbers.
- `@>` (contains) and `?` (key exists) are GIN-indexable.
- `jsonb_agg` / `jsonb_build_object` build JSON output from rows.
- Arrays: 1-based, `= ANY(arr)` to test membership, `unnest` to expand.

## example: Product specs as JSONB
```sql
DROP TABLE IF EXISTS product_specs;
CREATE TABLE product_specs (product_id INT PRIMARY KEY REFERENCES products, specs JSONB NOT NULL);
INSERT INTO product_specs VALUES
  (1,  '{"color": "black", "wireless": true, "battery": {"type": "AA", "hours": 400}}'),
  (2,  '{"color": "white", "wireless": false, "switches": "brown", "layout": "ISO"}'),
  (4,  '{"color": "black", "size_in": 27, "ports": ["HDMI", "DisplayPort", "USB-C"]}'),
  (6,  '{"color": "grey", "material": "mesh", "max_kg": 120}'),
  (11, '{"color": "black", "wireless": true, "battery": {"type": "Li-ion", "hours": 30}}');

SELECT p.name,
       s.specs ->> 'color'                AS color,
       s.specs -> 'battery' ->> 'hours'   AS battery_hours,
       s.specs #>> '{battery,type}'       AS battery_type
FROM product_specs s JOIN products p USING (product_id)
ORDER BY p.name;
```
Missing keys simply give NULL.

## example: Filtering with @> and ?
```sql
DROP TABLE IF EXISTS product_specs;
CREATE TABLE product_specs (product_id INT PRIMARY KEY, specs JSONB NOT NULL);
INSERT INTO product_specs VALUES
  (1, '{"color":"black","wireless":true}'), (2, '{"color":"white","wireless":false}'),
  (4, '{"color":"black","ports":["HDMI","USB-C"]}'), (11, '{"color":"black","wireless":true}');

SELECT product_id, specs FROM product_specs WHERE specs @> '{"wireless": true}';
```
`@>` checks whether the left document **contains** the right one. Try `WHERE specs ? 'ports'` in the Lab.

## example: Building JSON for an API
```sql
SELECT jsonb_build_object(
         'customer', c.first_name || ' ' || c.last_name,
         'orders', jsonb_agg(jsonb_build_object('id', o.order_id, 'date', o.order_date, 'status', o.status)
                             ORDER BY o.order_date)
       ) AS payload
FROM customers c
JOIN orders o ON o.customer_id = c.customer_id
WHERE c.customer_id = 1
GROUP BY c.customer_id;
```
One query returns a nested JSON document ready to send to a frontend.

## example: Expanding JSON into rows
```sql
SELECT key, value
FROM jsonb_each('{"color": "black", "size_in": 27, "curved": false}'::jsonb);
```
And for arrays: `SELECT jsonb_array_elements_text('["HDMI","USB-C"]'::jsonb);`

## example: Updating JSONB
```sql
SELECT jsonb_set('{"color":"black","stock":{"warehouse":5}}'::jsonb, '{stock,warehouse}', '12') AS updated,
       '{"a":1}'::jsonb || '{"b":2}'::jsonb AS merged,
       '{"a":1,"b":2}'::jsonb - 'a' AS removed;
```

## example: Arrays: tags
```sql
DROP TABLE IF EXISTS tagged;
CREATE TABLE tagged (product_id INT, tags TEXT[]);
INSERT INTO tagged VALUES
  (1, ARRAY['sale','wireless','bestseller']),
  (2, ARRAY['gaming','bestseller']),
  (5, ARRAY['home','sale']);

SELECT product_id, tags, tags[1] AS first_tag, cardinality(tags) AS n
FROM tagged
WHERE 'sale' = ANY(tags);
```

## example: unnest and array_agg
```sql
SELECT category, array_agg(name ORDER BY name) AS products
FROM products GROUP BY category ORDER BY category;
```
`array_agg` turns rows into an array; `unnest` does the opposite: `SELECT unnest(ARRAY[1,2,3]);`

## challenge: medium
Return a single JSON array (one row, one column) of all product names in the **Furniture** category, using `jsonb_agg`.

### solution
```sql
SELECT jsonb_agg(name ORDER BY name) FROM products WHERE category = 'Furniture';
```

## challenge: medium
From the JSON value `'{"user": {"name": "Ana", "langs": ["SQL", "Python"]}}'`, return the user's **name** as text (column `name`) and the **number of languages** as `n_langs`.

### hint
`doc #>> '{user,name}'` and `jsonb_array_length(doc -> 'user' -> 'langs')`.

### solution
```sql
SELECT doc #>> '{user,name}' AS name,
       jsonb_array_length(doc -> 'user' -> 'langs') AS n_langs
FROM (SELECT '{"user": {"name": "Ana", "langs": ["SQL", "Python"]}}'::jsonb AS doc) t;
```

## challenge: hard
Create a table `events(id INT, payload JSONB)` with these rows:
`(1, '{"type":"click","page":"home"}')`, `(2, '{"type":"view","page":"shop"}')`, `(3, '{"type":"click","page":"shop"}')`.
Then return the `id` and `page` (as text) of every **click** event, using `@>`.

### solution
```sql
CREATE TABLE events (id INT, payload JSONB);
INSERT INTO events VALUES
  (1, '{"type":"click","page":"home"}'),
  (2, '{"type":"view","page":"shop"}'),
  (3, '{"type":"click","page":"shop"}');
SELECT id, payload ->> 'page' AS page FROM events WHERE payload @> '{"type":"click"}';
```

## quiz
### What's the difference between `->` and `->>`?
- [ ] No difference
- [x] `->` returns jsonb, `->>` returns text
- [ ] `->>` goes two levels deep
- [ ] `->` only works on arrays
> Use `->` to keep navigating, and `->>` for the final text value.

### Why prefer jsonb over json?
- [ ] jsonb keeps the original formatting
- [x] jsonb is stored parsed: faster queries, and it supports GIN indexing and containment operators
- [ ] json is deprecated
- [ ] jsonb allows duplicate keys
> json keeps the exact text; jsonb is optimised for querying.

### What does `ARRAY['a','b','c'][1]` return?
- [ ] 'b'
- [x] 'a'
- [ ] NULL
- [ ] An error
> PostgreSQL arrays are 1-based by default.

### Which index type speeds up `data @> '{"k":"v"}'`?
- [ ] B-tree
- [ ] Hash
- [x] GIN
- [ ] BRIN
> GIN indexes the keys and values inside the documents.

## mistake: Comparing ->> to a number
`WHERE data ->> 'size' > 20` compares text with an integer and fails (or compares alphabetically if both are text). Cast: `(data ->> 'size')::int > 20`.

## mistake: Putting everything in JSONB
Core fields (ids, prices, foreign keys) belong in real columns with types and constraints. JSONB is for the genuinely variable parts.

## mistake: Using -> when you want text
`WHERE data -> 'color' = 'black'` fails or misbehaves, because the left side is jsonb. Use `->>` for text comparisons, or `@>`.

## study
- Model the product specs example on your own: add a JSONB column to a playground table and query nested keys.
- Build an API-style JSON response for "a customer with their orders and items" using jsonb_agg.
- Try the array operators `@>`, `&&` and `= ANY` on the tags example.
- Do the Practice tasks.
- Read the JSON types page and the JSON functions page in the docs.

## resources
- [JSON Types](https://www.postgresql.org/docs/current/datatype-json.html) — json vs jsonb, containment, indexing
- [JSON Functions and Operators](https://www.postgresql.org/docs/current/functions-json.html) — the full list, incl. JSON path
- [Arrays](https://www.postgresql.org/docs/current/arrays.html) — official docs
- [Array Functions and Operators](https://www.postgresql.org/docs/current/functions-array.html) — official docs
