id: trino
title: Trino / Presto: federated SQL
level: tool
summary: Learn connectors, catalogs and pushdown by simulating a federated query across two sources.
keywords: trino presto athena federated query connector catalog pushdown coordinator worker hive iceberg memory split

## explain
**Trino** (formerly PrestoSQL; AWS **Athena** is Presto/Trino-based) is a distributed SQL **query engine**, not a database: it stores nothing. A **coordinator** plans queries; **workers** read from data sources through **connectors** and process results in memory, in parallel, with pipelined execution (fast interactive queries).

### Key ideas
- **Catalogs** map to connectors: `hive`, `iceberg`, `delta`, `postgresql`, `mysql`, `kafka`, `bigquery`... Names are `catalog.schema.table`.
- **Federation**: join tables from different systems in one SQL query (`iceberg.sales.orders` with `postgresql.crm.customers`).
- **Pushdown**: the engine pushes filters, projections (and sometimes aggregations and joins) into the source, so less data crosses the network.
- **Splits**: the unit of parallel work (a file or file range).
- Strengths: fast ad-hoc SQL over a data lake. Limits: not for very long, fault-intolerant ETL (though fault-tolerant execution exists), joins across slow sources are costly.
- Athena is serverless Trino: pay per **data scanned**, so Parquet, partitioning and column selection cut cost.

You will simulate two sources and compare a join with and without pushdown.

## analogy
Trino is a translator at a meeting of people speaking different languages: the data stays with each person; the translator relays only the needed parts.

## realWorld
Analysts join lake data in Iceberg with an operational Postgres table without copying either, using one SQL statement.

## takeaways
- Trino queries data where it lives via connectors.
- Pushdown reduces data transferred.
- Join order and size matter in federated queries.
- Athena bills per data scanned.

## example: Transfer with and without pushdown
```python
orders = [{"id": i, "customer": i % 100, "amount": i % 50} for i in range(10_000)]   # in the lake
def scan(rows, predicate=None, columns=None):
    out = [r for r in rows if predicate is None or predicate(r)]
    if columns:
        out = [{c: r[c] for c in columns} for r in out]
    return out

no_push = scan(orders)                                                                     # everything crosses the network, filter afterwards
pushed = scan(orders, predicate=lambda r: r["amount"] > 45, columns=["id", "customer"])    # filter + projection at the source
print(len(no_push), len(pushed))
```
Pushing the filter into the source reduces rows from 10,000 to about 800, and columns from 3 to 2.

## example: A federated join
```python
lake_orders = [{"order_id": 1, "customer_id": 10, "amount": 30}, {"order_id": 2, "customer_id": 11, "amount": 45}, {"order_id": 3, "customer_id": 10, "amount": 5}]
crm_customers = {10: {"name": "Ann", "tier": "gold"}, 11: {"name": "Bo", "tier": "basic"}}
joined = [{**o, **crm_customers[o["customer_id"]]} for o in lake_orders if crm_customers[o["customer_id"]]["tier"] == "gold"]
print([(j["order_id"], j["name"], j["amount"]) for j in joined])
```
The small CRM table can be broadcast to workers; the large orders table is read where it is.

## example: Athena cost model
```python
def athena_cost(tb_scanned, price_per_tb=5.0):
    return round(tb_scanned * price_per_tb, 2)
csv_scan = 1.0            # TB scanned reading all CSV columns
parquet_scan = 1.0 * 0.12 # only needed columns, compressed Parquet
partition_pruned = parquet_scan * 0.1
print(athena_cost(csv_scan), athena_cost(parquet_scan), athena_cost(partition_pruned))
```
Format, column selection and partition filters multiply: the same question can cost 5.00 USD, 0.60 USD or 0.06 USD (illustrative; check the current price).

## challenge: easy
Filter `rows` at the "source": set `pushed` to the list of `id`s where `amount > 20`.

### starter
```python
rows = [{"id": 1, "amount": 10}, {"id": 2, "amount": 30}, {"id": 3, "amount": 25}]
```

### hint
List comprehension with the predicate.

### solution
```python
rows = [{"id": 1, "amount": 10}, {"id": 2, "amount": 30}, {"id": 3, "amount": 25}]
pushed = [r["id"] for r in rows if r["amount"] > 20]
```

### check
```python
print(pushed)
```

### explain
Only matching rows would leave the source.

## challenge: medium
Compute the Athena cost (USD, 2 decimals) of scanning 2 TB of CSV vs the same data in Parquet reading 3 of 20 equally sized columns with a compression factor of 0.25. Set `csv_cost` and `parquet_cost` (price 5 USD per TB).

### hint
Parquet scanned = 2 x (3/20) x 0.25.

### solution
```python
price = 5.0
csv_cost = round(2 * price, 2)
parquet_cost = round(2 * (3 / 20) * 0.25 * price, 2)
```

### check
```python
print(csv_cost, parquet_cost)
```

### explain
About a 27x reduction from format and column pruning alone.

## quiz
### Does Trino store data?
- [ ] Yes, in its own files
- [x] No, it queries data in external systems
- [ ] Only metadata
- [ ] Only cache
> It is an engine over connectors.

### How do you reduce Athena cost?
- [ ] Add LIMIT
- [x] Use Parquet, partition filters and select only needed columns
- [ ] Use more workers
- [ ] Use CSV
> Cost follows data scanned.

## mistake: Federated joins of two huge remote tables
Everything moves over the network. Copy one side or pre-aggregate.

## mistake: Using Trino for heavy long ETL without fault tolerance
Failures restart the query. Use Spark or enable fault-tolerant execution.

## study
- Run Trino locally with Docker and query a Parquet folder through the Hive or Iceberg connector.
- Use Athena on a partitioned Parquet dataset and compare bytes scanned.

## resources
- [Trino documentation](https://trino.io/docs/current/) — official
- [Amazon Athena user guide](https://docs.aws.amazon.com/athena/latest/ug/what-is.html) — official
