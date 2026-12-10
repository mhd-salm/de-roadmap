id: catalog-lineage
title: Data catalog & lineage
level: intermediate
summary: Use the information schema as a catalog, document columns with comments, and trace lineage through views.
keywords: catalog metadata information_schema lineage comment documentation owner glossary datahub openlineage views dependencies pg_depend

## explain
A **data catalog** is the searchable inventory of your data: what tables exist, what columns mean, who owns them, how fresh they are, and where they come from. **Lineage** answers "where does this column come from, and what breaks if I change it?"

### What a catalog holds
Technical metadata (schemas, types, row counts), business metadata (descriptions, glossary terms, owners, PII tags), and operational metadata (freshness, quality results, usage). Tools: DataHub, OpenMetadata, Atlan, Unity Catalog, dbt docs.

### Lineage sources
Parsing SQL, orchestrator events (**OpenLineage**), dbt's `ref()` graph, and database dependency catalogs.

### In PostgreSQL
`information_schema` and `pg_catalog` describe objects; `COMMENT ON` stores descriptions; view dependencies are in `pg_depend`/`pg_rewrite`. This is the same idea a catalog tool crawls.

## analogy
A library catalog: it does not hold the books' content, but tells you which exist, where they are, who wrote them, and which cite which.

## realWorld
Before dropping a column, lineage shows the five dashboards and two models that read it, so you can warn their owners.

## takeaways
- A catalog = technical + business + operational metadata.
- Lineage enables impact analysis and trust.
- Document columns and assign owners as you build.
- Automate harvesting; manual wikis go stale.

## example: Browse the catalog with SQL
```sql
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name IN ('customers', 'products')
ORDER BY table_name, ordinal_position LIMIT 8;
```
Every catalog tool starts with this: crawl the database's own metadata.

## example: Document with COMMENT
```sql
CREATE TEMP TABLE dim_c (customer_key int, email text);
COMMENT ON TABLE dim_c IS 'Customer dimension. Owner: analytics team. PII: yes';
COMMENT ON COLUMN dim_c.email IS 'PII - masked in dev';
SELECT c.relname, obj_description(c.oid) AS table_comment, col_description(c.oid, 2) AS email_comment
FROM pg_class c WHERE c.relname = 'dim_c';
```
Comments live with the object and can be harvested into the catalog.

## example: View lineage
```sql
CREATE TEMP VIEW v_base AS SELECT order_id, customer_id FROM orders;
CREATE TEMP VIEW v_top AS SELECT customer_id, COUNT(*) AS n FROM v_base GROUP BY customer_id;
SELECT DISTINCT dependent.relname AS view_name, source.relname AS depends_on
FROM pg_depend d
JOIN pg_rewrite r ON r.oid = d.objid
JOIN pg_class dependent ON dependent.oid = r.ev_class
JOIN pg_class source ON source.oid = d.refobjid
WHERE dependent.relname IN ('v_top', 'v_base') AND source.relname <> dependent.relname AND source.relkind IN ('r', 'v')
ORDER BY 1, 2;
```
The database records that `v_top` depends on `v_base`, and `v_base` on `orders`: a tiny lineage graph.

## challenge: easy ordered
List the column names of table `orders` in table order, as a single column `column_name`.

### solution
```sql
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'orders' ORDER BY ordinal_position;
```

## challenge: medium ordered
Return, for each table in schema `public` (base tables), the number of columns as `table_name`, `n_columns`, ordered by table name.

### solution
```sql
SELECT t.table_name, COUNT(*)::int AS n_columns
FROM information_schema.tables t
JOIN information_schema.columns c ON c.table_schema = t.table_schema AND c.table_name = t.table_name
WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
GROUP BY t.table_name ORDER BY t.table_name;
```

## quiz
### What does lineage help with?
- [ ] Faster queries
- [x] Impact analysis and understanding where data comes from
- [ ] Compression
- [ ] Encryption
> Know what breaks before you change something.

### Why automate metadata harvesting?
- [ ] It is required by SQL
- [x] Manually maintained documentation goes stale
- [ ] To save disk
- [ ] It improves joins
> Crawlers keep the catalog current.

## mistake: A catalog nobody owns
Descriptions rot. Assign data owners and review in pull requests.

## mistake: Documenting tables but not columns
The meaning of `status` or `amount` is where confusion lives. Describe columns.

## study
- Add descriptions and owners to every mart column in a project.
- Explore DataHub or OpenMetadata locally and ingest a Postgres database.

## resources
- [OpenLineage](https://openlineage.io/docs/) — open lineage standard
- [DataHub documentation](https://datahubproject.io/docs/) — open-source catalog
