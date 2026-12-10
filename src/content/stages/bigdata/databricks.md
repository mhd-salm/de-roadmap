id: databricks
title: Databricks & the lakehouse platform
level: tool
summary: Understand clusters, DBUs, Delta tables and Unity Catalog, and estimate job cost the way Databricks bills it.
keywords: databricks lakehouse delta unity catalog cluster dbu job cluster photon notebook workflow autoloader dlt

## explain
**Databricks** is a managed platform around Apache Spark and **Delta Lake**, running in your cloud account.

### Main pieces
- **Workspaces, notebooks, repos, jobs/workflows** for development and scheduling.
- **Compute**: **all-purpose clusters** (interactive, more expensive) and **job clusters** (created for a run, cheaper); **SQL warehouses** for BI; **serverless** options. **Photon** is a faster vectorised engine. Autoscaling and auto-termination control cost.
- **Delta Lake** tables (ACID, time travel, MERGE) are the default format.
- **Unity Catalog**: central governance with a three-level namespace `catalog.schema.table`, grants, lineage, row/column security and audit.
- **Auto Loader** (incremental file ingestion), **Delta Live Tables / Lakeflow pipelines** (declarative pipelines with quality expectations), **Structured Streaming**, MLflow for ML.

### Cost model
You pay **cloud VM cost** plus **DBUs** (Databricks Units: a per-hour usage unit that depends on instance type and workload type). Rule: `cost = hours × nodes × (vm_rate + dbu_per_node_hour × dbu_price)`. Job clusters have lower DBU prices than all-purpose; auto-terminate idle clusters; use spot workers for fault-tolerant jobs.

## analogy
Databricks is a managed kitchen built around a powerful stove (Spark): you bring recipes (code) and pay for kitchen time and staff (VMs plus DBUs).

## realWorld
A medallion pipeline: Auto Loader ingests files into bronze Delta tables, jobs build silver and gold, and Unity Catalog governs who sees what.

## takeaways
- Delta Lake plus Unity Catalog form the core of the platform.
- Use job clusters for scheduled work, not all-purpose.
- Cost = VM cost + DBUs: estimate before running.
- Auto-terminate idle compute.

## example: Estimating job cost
```python
def job_cost(hours, nodes, vm_rate, dbu_per_node_hour, dbu_price):
    return round(hours * nodes * (vm_rate + dbu_per_node_hour * dbu_price), 2)

# Illustrative numbers only; check current prices.
job = job_cost(hours=2, nodes=8, vm_rate=0.50, dbu_per_node_hour=1.0, dbu_price=0.15)       # job cluster
interactive = job_cost(hours=2, nodes=8, vm_rate=0.50, dbu_per_node_hour=1.0, dbu_price=0.40)  # all-purpose
print(job, interactive)
```
Same VMs, same hours: the interactive price per DBU makes it much costlier for scheduled work.

## example: Three-level names
```python
def parse(name):
    catalog, schema, table = name.split(".")
    return {"catalog": catalog, "schema": schema, "table": table}
print(parse("prod.sales.orders"))
```
Unity Catalog grants apply at each level: usage on the catalog and schema, then SELECT on the table.

## example: Grant checking in Unity Catalog style
```python
grants = {("analysts", "catalog:prod"): {"USE CATALOG"}, ("analysts", "schema:prod.sales"): {"USE SCHEMA"}, ("analysts", "table:prod.sales.orders"): {"SELECT"}}
def can_select(group, table):
    catalog, schema, _ = table.split(".")
    return ("USE CATALOG" in grants.get((group, f"catalog:{catalog}"), set())
            and "USE SCHEMA" in grants.get((group, f"schema:{catalog}.{schema}"), set())
            and "SELECT" in grants.get((group, f"table:{table}"), set()))
print(can_select("analysts", "prod.sales.orders"), can_select("analysts", "prod.sales.customers"))
```
SELECT alone is not enough: the user also needs access to the containing catalog and schema.

## challenge: easy
Compute `cost` for a job running 3 hours on 4 nodes with vm_rate 0.4, 1 DBU per node-hour and a DBU price of 0.15 (use the formula, rounded to 2 decimals).

### hint
`3 * 4 * (0.4 + 1 * 0.15)`

### solution
```python
cost = round(3 * 4 * (0.4 + 1 * 0.15), 2)
```

### check
```python
print(cost)
```

### explain
Both the VM and DBU components scale with hours and nodes.

## challenge: medium
Write `savings(interactive, job)` returning the percentage saved (1 decimal) by moving a nightly job from interactive to a job cluster. Set `pct = savings(100.0, 60.0)`.

### hint
`(interactive - job) / interactive * 100`

### solution
```python
def savings(interactive, job):
    return round((interactive - job) / interactive * 100, 1)
pct = savings(100.0, 60.0)
```

### check
```python
print(pct)
```

### explain
Switching compute type is one of the easiest cost wins.

## quiz
### Which compute type for a nightly scheduled job?
- [ ] All-purpose cluster
- [x] Job cluster
- [ ] A laptop
- [ ] Notebook cell
> It is cheaper and ephemeral.

### What is a DBU?
- [ ] A disk unit
- [x] A unit of Databricks processing billed per hour on top of VM cost
- [ ] A database
- [ ] A table format
> It depends on instance and workload type.

## mistake: Leaving all-purpose clusters running
They bill while idle. Set auto-termination.

## mistake: Ignoring Unity Catalog
Per-workspace permissions drift. Govern centrally.

## study
- Use the Databricks free edition to build a bronze/silver/gold pipeline.
- Estimate the cost of one of your jobs with the pricing calculator.

## resources
- [Databricks documentation](https://docs.databricks.com/) — official
- [Unity Catalog overview](https://docs.databricks.com/aws/en/data-governance/unity-catalog/) — official
