id: serverless
title: Serverless & event-driven data
level: intermediate
summary: Compute cost and cold starts for functions, and design event-driven pipelines that react to new files.
keywords: serverless lambda cloud functions azure functions event driven s3 trigger cold start concurrency cost idempotent sqs

## explain
**Serverless** means you deploy code and the provider runs it on demand, scales it to zero and bills per use (invocations x duration x memory). Examples: AWS Lambda, Google Cloud Functions/Run, Azure Functions; serverless data services: Athena, BigQuery, Glue, Snowpipe.

### Event-driven pipelines
A new file lands in object storage → an **event** triggers a function → it validates/converts the file (CSV to Parquet) and writes the result or sends a message to a queue. Benefits: no idle servers, automatic scaling, low cost for spiky or small workloads.

### Things to know
- **Limits**: maximum run time (e.g. 15 min on Lambda), memory, payload size, temporary disk. Not for long heavy jobs: use batch (Glue, Spark, containers).
- **Cold starts**: first invocation after idle includes startup time.
- **At-least-once delivery**: events can arrive twice, so handlers must be **idempotent**.
- **Concurrency** can overwhelm downstream systems; set limits. Use **dead-letter queues** for failed events.
- **Cost**: cheap at low volume; at constant heavy load a container or VM may cost less.

## analogy
Taxi vs owning a car: great when you travel occasionally; if you drive all day every day, owning is cheaper.

## realWorld
Each file arriving in `s3://raw/` triggers a function that checks its schema and writes a Parquet copy to the curated zone; bad files go to a quarantine prefix.

## takeaways
- Serverless = pay per use, scales to zero, with limits.
- Event handlers must be idempotent; use dead-letter queues.
- Use batch services for long, heavy processing.
- Compare costs at your real volume.

## example: Cost of a function
```python
def monthly_cost(invocations, avg_ms, memory_gb, per_million=0.20, per_gb_second=0.0000166667):
    request_cost = invocations / 1_000_000 * per_million
    compute_cost = invocations * (avg_ms / 1000) * memory_gb * per_gb_second
    return round(request_cost + compute_cost, 2)
print(monthly_cost(1_000_000, 200, 0.5))
print(monthly_cost(500_000_000, 200, 0.5))
```
Serverless is cheap at a million invocations (about 1.87 USD here); at 500 million it is about 933 USD (illustrative prices; check current rates).

## example: An event handler that is idempotent
```python
processed = set()
output = {}
def handle(event):
    key = (event["bucket"], event["key"], event["etag"])
    if key in processed:
        return "skipped duplicate"
    processed.add(key)
    output[event["key"]] = event["key"].replace(".csv", ".parquet")
    return "converted"

e = {"bucket": "raw", "key": "orders/2024-06-01.csv", "etag": "abc"}
print(handle(e), handle(e))
print(output)
```
The same event delivered twice produces one output.

## example: Dead-letter handling
```python
events = [{"key": "a.csv"}, {"key": "bad.txt"}, {"key": "c.csv"}]
ok, dead = [], []
for e in events:
    try:
        if not e["key"].endswith(".csv"):
            raise ValueError("unsupported file type")
        ok.append(e["key"])
    except ValueError as err:
        dead.append((e["key"], str(err)))
print(ok, dead)
```
Failures go to a dead-letter queue with the reason, so one bad file does not block the rest and nothing is lost.

## challenge: easy
Compute `cost` = invocations x GB-seconds: 2,000,000 invocations at 100 ms with 1 GB memory, in GB-seconds (a number).

### hint
`2_000_000 * 0.1 * 1`

### solution
```python
cost = 2_000_000 * 0.1 * 1
```

### check
```python
print(cost)
```

### explain
Billing is based on GB-seconds plus a per-request fee.

## challenge: medium
Write a function `break_even(serverless_per_call, vm_per_month)` returning the number of calls per month at which the VM becomes cheaper (a whole number, rounded to the nearest call to avoid floating-point noise). Set `n = break_even(0.0000025, 30)`.

### hint
`round(vm_per_month / serverless_per_call)`

### solution
```python
def break_even(serverless_per_call, vm_per_month):
    return round(vm_per_month / serverless_per_call)
n = break_even(0.0000025, 30)
```

### check
```python
print(n)
```

### explain
Above 12 million calls a month this workload would be cheaper on the VM, ignoring operations effort.

## quiz
### Why must event handlers be idempotent?
- [ ] For speed
- [x] Events can be delivered more than once
- [ ] Functions never fail
- [ ] It is a pricing rule
> At-least-once delivery means duplicates.

### When is serverless a poor fit?
- [ ] Spiky workloads
- [x] Long-running heavy jobs with constant load
- [ ] Small file conversions
- [ ] Event reactions
> Time limits and cost at steady high load.

## mistake: Unbounded concurrency
A burst of events can overwhelm a database. Set a concurrency limit.

## mistake: Ignoring cold starts for latency-sensitive paths
Keep functions small or use provisioned concurrency.

## study
- Write an S3-triggered function that converts CSV to Parquet (locally with a test event).
- Estimate cost for your volume with the provider's calculator.

## resources
- [AWS Lambda developer guide](https://docs.aws.amazon.com/lambda/latest/dg/welcome.html) — official
- [Serverless Land patterns](https://serverlessland.com/patterns) — event-driven patterns
