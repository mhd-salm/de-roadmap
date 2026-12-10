id: kubernetes
title: Kubernetes: the reconcile loop
level: intermediate
summary: Learn pods, deployments and the control loop that drives actual state toward desired state.
keywords: kubernetes k8s pod deployment replicaset service reconcile controller desired state yaml scheduler resources limits

## explain
**Kubernetes (K8s)** runs containers across a cluster of machines and keeps them running as you declared.

- **Pod**: the smallest unit; one or more containers sharing network and storage.
- **Deployment**: declares "run N replicas of this pod template" and handles rolling updates and rollbacks (it manages ReplicaSets).
- **Service**: a stable name/IP that load-balances to matching pods; **Ingress** exposes HTTP.
- **ConfigMap / Secret**: configuration and sensitive values; **Job / CronJob**: run-to-completion batch work (common for data jobs).
- **Resource requests and limits**: CPU and memory you need vs the maximum; the scheduler places pods using requests.
- **Namespaces** separate teams or environments.

### The core idea: reconciliation
Controllers constantly compare **desired state** (your YAML) with **actual state** and act to close the gap: a pod dies, the ReplicaSet notices fewer than N and creates one. You declare, Kubernetes converges.

Data platforms use K8s to run Airflow, Spark (on Kubernetes), Flink and microservices. You will simulate the reconcile loop.

## analogy
A thermostat: you set 21°; it keeps measuring and heating or cooling until the room matches, no matter what disturbs it.

## realWorld
Airflow's KubernetesExecutor launches each task as a pod with specific CPU and memory requests and removes it when done.

## takeaways
- You declare desired state; controllers reconcile.
- Deployments keep N replicas and roll out updates.
- Set resource requests and limits.
- Use Jobs/CronJobs for batch, Secrets for sensitive config.

## example: A reconcile loop
```python
def reconcile(desired, pods):
    actions = []
    if len(pods) < desired:
        for i in range(desired - len(pods)):
            actions.append("create pod")
    elif len(pods) > desired:
        actions.append(f"delete {len(pods) - desired} pods")
    return actions

pods = ["p1", "p2", "p3"]
print(reconcile(3, pods))
pods.remove("p2")                  # a pod crashes
print(reconcile(3, pods))
print(reconcile(2, pods + ["p4"]))   # scale down to 2
```
The same function handles failures and scaling: it only compares desired and actual.

## example: Rolling update
```python
def rolling_update(replicas, old, new, max_unavailable=1):
    state = [old] * replicas
    history = []
    for i in range(replicas):
        state[i] = new                       # replace one pod at a time
        history.append(list(state))
    return history
for step in rolling_update(3, "v1", "v2"):
    print(step)
```
At every step most pods keep serving, so users see no downtime.

## example: Scheduling with resource requests
```python
nodes = {"n1": {"cpu": 4, "mem": 8}, "n2": {"cpu": 2, "mem": 4}}
def schedule(pod, nodes):
    for name, free in sorted(nodes.items()):
        if free["cpu"] >= pod["cpu"] and free["mem"] >= pod["mem"]:
            free["cpu"] -= pod["cpu"]; free["mem"] -= pod["mem"]
            return name
    return "Pending"
print([schedule({"cpu": 2, "mem": 3}, nodes) for _ in range(4)])
```
Pods are placed using their **requests**; when nothing fits, a pod stays `Pending`: a classic cause of "my job never starts".

## challenge: easy
Write `needed(desired, running)` returning how many pods to create (never negative). Set `r = [needed(5, 3), needed(2, 4), needed(3, 3)]`.

### hint
`max(desired - running, 0)`

### solution
```python
def needed(desired, running):
    return max(desired - running, 0)
r = [needed(5, 3), needed(2, 4), needed(3, 3)]
```

### check
```python
print(r)
```

### explain
Controllers act only on the difference.

## challenge: medium
Using the `schedule` idea (first node in name order with enough CPU and memory), place pods `pods` in order and set `placement` to the list of node names or `"Pending"`.

### starter
```python
nodes = {"a": {"cpu": 2, "mem": 4}, "b": {"cpu": 4, "mem": 8}}
pods = [{"cpu": 2, "mem": 2}, {"cpu": 2, "mem": 4}, {"cpu": 3, "mem": 2}, {"cpu": 1, "mem": 1}]
```

### hint
Subtract requests from the chosen node's free resources.

### solution
```python
nodes = {"a": {"cpu": 2, "mem": 4}, "b": {"cpu": 4, "mem": 8}}
pods = [{"cpu": 2, "mem": 2}, {"cpu": 2, "mem": 4}, {"cpu": 3, "mem": 2}, {"cpu": 1, "mem": 1}]
def schedule(pod):
    for name in sorted(nodes):
        f = nodes[name]
        if f["cpu"] >= pod["cpu"] and f["mem"] >= pod["mem"]:
            f["cpu"] -= pod["cpu"]; f["mem"] -= pod["mem"]
            return name
    return "Pending"
placement = [schedule(p) for p in pods]
```

### check
```python
print(placement)
```

### explain
The third pod needs 3 CPUs but only 2 remain on node `b`, so it stays Pending until capacity appears.

## quiz
### What does a Deployment ensure?
- [ ] One container per node
- [x] A declared number of pod replicas, with rolling updates
- [ ] Persistent storage
- [ ] DNS
> The controller recreates pods that disappear.

### A pod stays Pending. Likely cause?
- [ ] The image is too small
- [x] No node has enough free CPU or memory for its requests
- [ ] The Service is missing
- [ ] Too many Secrets
> Check `kubectl describe pod` events.

## mistake: No resource requests or limits
Pods get unpredictable performance, or one job starves others. Set both.

## mistake: Using `latest` image tags
Rollbacks and reproducibility break. Use immutable version tags or digests.

## study
- Run a local cluster with kind or minikube and deploy a Deployment and a CronJob.
- Delete a pod and watch it get recreated.

## resources
- [Kubernetes concepts](https://kubernetes.io/docs/concepts/) — official
- [Kubernetes basics tutorial](https://kubernetes.io/docs/tutorials/kubernetes-basics/) — official, interactive
