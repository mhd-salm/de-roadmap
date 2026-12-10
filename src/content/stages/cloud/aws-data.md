id: aws-data
title: The AWS data stack
level: tool
summary: Map data needs to AWS services (S3, Glue, Athena, Redshift, Kinesis, EMR) and compute simple cost and design decisions.
keywords: aws s3 glue athena redshift emr kinesis lake formation iam step functions mwaa data catalog service selection

## explain
A typical AWS data platform:
- **S3**: the data lake (raw, curated, serving prefixes; lifecycle rules; encryption; versioning).
- **AWS Glue**: serverless ETL (Spark), crawlers and the **Glue Data Catalog** (shared metadata for Athena, Redshift Spectrum, EMR).
- **Athena**: serverless SQL over S3 (pay per data scanned).
- **Redshift**: columnar warehouse (provisioned or Serverless).
- **EMR**: managed Hadoop/Spark/Flink clusters when you need control.
- **Kinesis / MSK**: streaming; **Firehose** to load to S3/Redshift; **DMS** for database migration and CDC.
- **Step Functions / MWAA (managed Airflow) / EventBridge**: orchestration and events.
- **Lake Formation + IAM**: access control; **CloudWatch/CloudTrail**: monitoring and audit.
- **Lambda**: small event-driven transformations.

### Choosing
Ad-hoc SQL on lake files → Athena. Heavy, concurrent BI on modeled data → Redshift. Custom Spark → Glue (serverless) or EMR (control). Event reactions → Lambda. Keep data in S3 in open formats (Parquet, Iceberg) so engines are interchangeable.

## analogy
S3 is the warehouse floor; Glue is the forklift crew; Athena and Redshift are different ways of reading the inventory.

## realWorld
Files land in S3, a Glue job converts them to partitioned Parquet and updates the catalog, Athena serves analysts, Redshift hosts the heavy dashboards, MWAA orchestrates it.

## takeaways
- S3 plus the Glue Catalog are the foundation.
- Pick the engine by workload: Athena, Redshift, Glue, EMR, Lambda.
- Prefer open formats and partitioning.
- Control access centrally and log everything.

## example: A service selector
```python
def pick(need):
    rules = [
        (lambda n: n["task"] == "adhoc_sql" and n["data"] == "s3", "Athena"),
        (lambda n: n["task"] == "bi" and n["concurrency"] == "high", "Redshift"),
        (lambda n: n["task"] == "etl" and n["ops"] == "none", "Glue"),
        (lambda n: n["task"] == "etl" and n["ops"] == "custom", "EMR"),
        (lambda n: n["task"] == "react_to_file", "Lambda"),
    ]
    return next((svc for test, svc in rules if test(need)), "re-think the requirement")
print(pick({"task": "adhoc_sql", "data": "s3"}))
print(pick({"task": "etl", "ops": "custom"}))
print(pick({"task": "bi", "concurrency": "high"}))
```
Decision rules like these are what scenario questions test.

## example: S3 storage classes and lifecycle cost
```python
gb = 10_000
price = {"standard": 0.023, "infrequent": 0.0125, "glacier_ir": 0.004}   # illustrative USD per GB-month
for tier, p in price.items():
    print(f"{tier:11} ${gb * p:8.2f} per month")
```
Lifecycle rules move cold data to cheaper classes automatically (prices illustrative; check the current price list).

## example: Athena cost of a query
```python
def athena_usd(gb_scanned, per_tb=5.0):
    return round(gb_scanned / 1000 * per_tb, 2)
print(athena_usd(500), athena_usd(500 * 0.12))
```
Converting CSV to Parquet and selecting few columns cut the bill without changing the question.

## challenge: easy
Compute `monthly` = the S3 Standard cost for 5,000 GB at 0.023 USD per GB-month.

### hint
`5000 * 0.023`

### solution
```python
monthly = round(5000 * 0.023, 2)
```

### check
```python
print(monthly)
```

### explain
Storage is cheap; scanning and moving data is where cost often hides.

## challenge: medium
Write `pick(task)` returning `"Athena"` for `"adhoc_sql"`, `"Redshift"` for `"bi"`, `"Glue"` for `"etl"`, `"Kinesis"` for `"streaming"`, otherwise `"unknown"`. Set `r = [pick(t) for t in ("bi", "streaming", "ml")]`.

### hint
A dict with `.get(task, "unknown")`.

### solution
```python
def pick(task):
    return {"adhoc_sql": "Athena", "bi": "Redshift", "etl": "Glue", "streaming": "Kinesis"}.get(task, "unknown")
r = [pick(t) for t in ("bi", "streaming", "ml")]
```

### check
```python
print(r)
```

### explain
Real selection also weighs cost, skills and existing tools.

## quiz
### Where is the Glue Data Catalog used?
- [ ] Only by Glue
- [x] As shared table metadata for Athena, Redshift Spectrum, EMR and Glue
- [ ] For IAM
- [ ] For billing
> One catalog, many engines.

### Best service for ad-hoc SQL over files in S3?
- [ ] EMR always
- [x] Athena
- [ ] Lambda
- [ ] DynamoDB
> Serverless, pay per data scanned.

## mistake: Keeping data in CSV on S3
Athena scans everything. Convert to partitioned Parquet.

## mistake: One giant bucket with no structure or lifecycle
Costs creep and access is messy. Use zones, prefixes and lifecycle rules.

## study
- Build a mini lake in a free-tier account: S3 + Glue crawler + Athena query.
- Read the AWS Well-Architected Data Analytics Lens.

## resources
- [AWS analytics overview](https://aws.amazon.com/big-data/datalakes-and-analytics/) — services map
- [AWS Glue documentation](https://docs.aws.amazon.com/glue/) — official
