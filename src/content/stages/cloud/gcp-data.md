id: gcp-data
title: The Google Cloud data stack
level: tool
summary: Map data needs to GCP services (GCS, BigQuery, Dataflow, Pub/Sub, Composer, Dataproc) and reason about cost and selection.
keywords: gcp google cloud gcs bigquery dataflow beam pub/sub composer dataproc dataform looker bigtable spanner

## explain
A typical Google Cloud data platform:
- **Cloud Storage (GCS)**: the lake (buckets, storage classes, lifecycle).
- **BigQuery**: the serverless warehouse at the centre (storage + compute separated, on-demand or slot pricing, BigLake/external tables over GCS, BigQuery ML).
- **Pub/Sub**: managed messaging/streaming; **Dataflow**: managed Apache Beam for batch and streaming pipelines.
- **Dataproc**: managed Spark/Hadoop clusters (including serverless Spark).
- **Cloud Composer**: managed Airflow; **Workflows**/**Cloud Scheduler** for lighter orchestration.
- **Dataform** (SQL transformations in BigQuery, dbt-like), **Dataplex** (governance and catalog), **Looker** (BI and semantic layer).
- Operational stores: **Bigtable** (wide-column, huge throughput), **Spanner** (globally consistent relational), **Cloud SQL/AlloyDB** (Postgres/MySQL).
- **IAM**, **VPC Service Controls** and **audit logs** for security.

### Choosing
Analytics on structured/semi-structured data → BigQuery first. Streaming transformations → Dataflow. Existing Spark code → Dataproc. Low-latency key lookups at scale → Bigtable. Global transactional consistency → Spanner.

## analogy
BigQuery is the central library; GCS is the storage annex; Dataflow and Dataproc are the staff that bring in and prepare the books.

## realWorld
Events stream through Pub/Sub into Dataflow, land in BigQuery partitioned tables, are transformed with Dataform, orchestrated by Composer, and visualised in Looker.

## takeaways
- BigQuery is the hub; GCS is the lake.
- Dataflow for streaming/Beam, Dataproc for Spark.
- Use partitioning and clustering to control query cost.
- Match operational stores to access patterns (Bigtable vs Spanner).

## example: Selecting a GCP service
```python
def pick(need):
    table = {
        "warehouse": "BigQuery", "stream_transform": "Dataflow", "messaging": "Pub/Sub",
        "spark": "Dataproc", "airflow": "Cloud Composer", "kv_lookup": "Bigtable",
        "global_oltp": "Spanner", "sql_transform": "Dataform", "bi": "Looker",
    }
    return table.get(need, "unknown")
print([pick(n) for n in ("warehouse", "kv_lookup", "global_oltp", "airflow")])
```
Knowing the map from need to service is half of any GCP design question.

## example: BigQuery on-demand cost
```python
def bq_cost(tb_scanned, per_tb=6.25):
    return round(tb_scanned * per_tb, 2)
full_scan = bq_cost(2.0)
pruned = bq_cost(2.0 * (3 / 40) * (1 / 30))      # 3 of 40 columns, 1 of 30 daily partitions
print(full_scan, pruned)
```
Column selection and partition pruning multiply savings (illustrative price; check the current rate).

## example: Storage class choice by access frequency
```python
def storage_class(accesses_per_month):
    if accesses_per_month >= 4: return "Standard"
    if accesses_per_month >= 1: return "Nearline"
    if accesses_per_month >= 1 / 3: return "Coldline"
    return "Archive"
print([storage_class(a) for a in (30, 2, 0.5, 0.01)])
```
Rarely accessed data moves to cheaper classes with lifecycle rules.

## challenge: easy
Compute `cost` = on-demand BigQuery price for scanning 0.4 TB at 6.25 USD/TB (2 decimals).

### hint
`round(0.4 * 6.25, 2)`

### solution
```python
cost = round(0.4 * 6.25, 2)
```

### check
```python
print(cost)
```

### explain
Dry runs show scanned bytes before you pay.

## challenge: medium
Write `storage_class(accesses_per_month)` as above and set `r` for `[10, 1, 0.5, 0]`.

### hint
Use thresholds 4, 1, 1/3.

### solution
```python
def storage_class(a):
    if a >= 4: return "Standard"
    if a >= 1: return "Nearline"
    if a >= 1 / 3: return "Coldline"
    return "Archive"
r = [storage_class(a) for a in [10, 1, 0.5, 0]]
```

### check
```python
print(r)
```

### explain
Classes trade storage price against retrieval cost and minimum storage duration.

## quiz
### Which service runs Apache Beam pipelines?
- [ ] Dataproc
- [x] Dataflow
- [ ] Composer
- [ ] Looker
> Dataflow is the managed Beam runner.

### Which store for single-digit-millisecond key lookups at huge scale?
- [ ] BigQuery
- [x] Bigtable
- [ ] Looker
- [ ] Dataform
> It is a wide-column NoSQL service.

## mistake: Using BigQuery as an OLTP database
It is analytical. Use Cloud SQL/AlloyDB/Spanner for transactions.

## mistake: SELECT * with no partition filter
Costs add up quickly. Select columns and filter partitions.

## study
- Use the BigQuery sandbox to load a CSV from GCS and query it.
- Sketch a Pub/Sub → Dataflow → BigQuery pipeline.

## resources
- [Google Cloud data analytics](https://cloud.google.com/solutions/data-analytics-and-ai) — product overview
- [BigQuery documentation](https://cloud.google.com/bigquery/docs) — official
