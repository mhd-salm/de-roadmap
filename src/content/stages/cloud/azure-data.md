id: azure-data
title: The Azure data stack
level: tool
summary: Map data needs to Azure services (ADLS Gen2, Data Factory, Synapse, Databricks, Fabric, Event Hubs) and practise Data Factory-style expressions.
keywords: azure adls gen2 data factory adf synapse fabric databricks event hubs stream analytics purview key vault pipeline expression

## explain
A typical Azure data platform:
- **ADLS Gen2** (Azure Data Lake Storage on Blob Storage): hierarchical namespace, ACLs, the lake.
- **Azure Data Factory (ADF)** / Synapse pipelines: orchestration and data movement with 100+ connectors, **mapping data flows** (Spark under the hood), triggers, parameters and expressions.
- **Azure Synapse Analytics**: warehouse (dedicated SQL pool), serverless SQL over the lake, Spark pools.
- **Microsoft Fabric**: a unified SaaS analytics platform (OneLake, lakehouse, warehouse, pipelines, Power BI). Microsoft continues to evolve Fabric; check current guidance and certification paths.
- **Azure Databricks**: managed Databricks with Azure integration.
- **Event Hubs** (streaming, Kafka-compatible), **Stream Analytics**, **Azure Functions**.
- **Purview** (governance/catalog), **Key Vault** (secrets and keys), **Microsoft Entra ID** (identity and RBAC), **Azure Monitor**.
- **Azure SQL / Cosmos DB** for operational data.

### Choosing
Low-code orchestration and copy → ADF. SQL warehouse on Azure → Synapse or Fabric warehouse. Spark-heavy engineering → Databricks (or Fabric/Synapse Spark). Streaming → Event Hubs + Stream Analytics/Flink/Databricks.

### ADF expressions
ADF parameterises pipelines with expressions such as `@concat('raw/', formatDateTime(pipeline().TriggerTime, 'yyyy/MM/dd'))` and `@equals(activity('Lookup').output.count, 0)`. You will write a tiny evaluator for such functions.

## analogy
Azure's stack is a connected office suite: Data Factory is the courier, ADLS the filing room, Synapse/Fabric the analysts' desks, Purview the records office, Key Vault the safe.

## realWorld
An ADF pipeline copies on-premises SQL Server tables to ADLS daily, a Databricks or Fabric job transforms them, and Power BI reads the gold layer.

## takeaways
- ADLS Gen2 is the lake; ADF moves and orchestrates.
- Synapse/Fabric/Databricks cover analytics and Spark.
- Secrets in Key Vault, identity in Entra ID with RBAC.
- Parameterise pipelines with expressions, never hard-code dates or paths.

## example: A mini ADF expression evaluator
```python
from datetime import datetime
FUNCS = {
    "concat": lambda *a: "".join(map(str, a)),
    "toUpper": lambda s: s.upper(),
    "formatDateTime": lambda d, fmt: d.strftime(fmt.replace("yyyy", "%Y").replace("MM", "%m").replace("dd", "%d")),
    "equals": lambda a, b: a == b,
}
def call(name, *args):
    return FUNCS[name](*args)
trigger = datetime(2024, 6, 7)
path = call("concat", "raw/orders/", call("formatDateTime", trigger, "yyyy/MM/dd"), "/data.csv")
print(path)
print(call("equals", 0, 0))
```
Parameterised paths by trigger time make pipelines rerunnable for any date.

## example: Choosing a service
```python
def pick(need):
    return {
        "copy_on_prem": "Data Factory (self-hosted integration runtime)",
        "lake": "ADLS Gen2",
        "spark": "Azure Databricks / Fabric / Synapse Spark",
        "streaming": "Event Hubs",
        "secrets": "Key Vault",
        "governance": "Purview",
    }.get(need, "unknown")
print([pick(n) for n in ("lake", "secrets", "governance")])
```

## example: RBAC scope inheritance
```python
assignments = [("alice", "Storage Blob Data Reader", "/subscriptions/s1")]
def has_access(user, role, scope):
    return any(u == user and r == role and scope.startswith(s) for u, r, s in assignments)
print(has_access("alice", "Storage Blob Data Reader", "/subscriptions/s1/resourceGroups/rg/storage/lake"))
print(has_access("alice", "Storage Blob Data Reader", "/subscriptions/s2/resourceGroups/rg"))
```
A role assigned at a higher scope (subscription) is inherited by everything beneath it: assign at the lowest scope that works.

## challenge: easy
Build the path `"raw/2024/06/07/"` for `date(2024, 6, 7)` using string formatting (like ADF's `formatDateTime`). Set `path`.

### hint
`d.strftime("raw/%Y/%m/%d/")`

### solution
```python
from datetime import date
path = date(2024, 6, 7).strftime("raw/%Y/%m/%d/")
```

### check
```python
print(path)
```

### explain
Date-partitioned folders match the partitioned layouts you learned in the storage stage.

## challenge: medium
Implement `has_access(assignments, user, scope)` returning True if any assignment for the user has a scope that is a prefix of `scope`. Set `r` for scopes `"/sub/a/rg1/x"`, `"/sub/b/y"` with `assignments = [("bob", "/sub/a")]`.

### starter
```python
assignments = [("bob", "/sub/a")]
```

### hint
`scope.startswith(s)`

### solution
```python
assignments = [("bob", "/sub/a")]
def has_access(assignments, user, scope):
    return any(u == user and scope.startswith(s) for u, s in assignments)
r = [has_access(assignments, "bob", sc) for sc in ("/sub/a/rg1/x", "/sub/b/y")]
```

### check
```python
print(r)
```

### explain
Inheritance down the scope tree is why broad assignments are risky.

## quiz
### Which service orchestrates and copies data on Azure with low code?
- [ ] Key Vault
- [x] Azure Data Factory
- [ ] Purview
- [ ] Event Hubs
> ADF pipelines and connectors.

### Where should connection secrets be stored?
- [ ] In the pipeline JSON
- [x] In Key Vault, referenced by the pipeline
- [ ] In the Git repo
- [ ] In a wiki
> Never store secrets in definitions.

## mistake: Hard-coded dates and paths in pipelines
Reruns and backfills break. Use parameters and expressions.

## mistake: Assigning roles at subscription scope
Everyone inherits too much. Assign at the narrowest scope.

## study
- Build an ADF pipeline that copies a CSV from Blob Storage to ADLS with a date parameter.
- Compare Fabric, Synapse and Databricks for your use case.

## resources
- [Azure data architecture guide](https://learn.microsoft.com/en-us/azure/architecture/data-guide/) — official
- [Azure Data Factory documentation](https://learn.microsoft.com/en-us/azure/data-factory/) — official
