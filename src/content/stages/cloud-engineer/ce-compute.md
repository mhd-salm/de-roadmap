id: ce-compute
title: Compute, autoscaling & right-sizing
level: intermediate
summary: Simulate target-tracking autoscaling and compare on-demand, reserved and spot pricing.
keywords: compute autoscaling ec2 vm instance spot reserved savings plan right sizing target tracking cpu utilisation cooldown

## explain
Choosing and running compute is a core cloud-engineer skill.

### Instance choices
VMs come in families: general purpose, compute-optimised, memory-optimised (Spark, in-memory), storage-optimised, GPU. **Right-size**: measure CPU, memory and I/O, then pick the smallest instance that fits with headroom.

### Pricing models
- **On-demand**: flexible, most expensive.
- **Reserved / savings plans**: commit for 1-3 years for large discounts on steady load.
- **Spot / preemptible**: up to ~90% cheaper, but can be reclaimed with short notice: great for fault-tolerant batch (Spark workers, CI) if jobs can retry or checkpoint.

### Autoscaling
An autoscaling group adds or removes instances based on a metric. **Target tracking** keeps a metric (e.g. average CPU) near a target by scaling proportionally. Use **cooldowns** or stabilisation windows to avoid thrashing, set **min and max** sizes, spread across zones, and scale on a metric that reflects real load (queue depth for workers).

## analogy
Staffing a restaurant: permanent staff (reserved) for steady demand, extra hourly staff (on-demand) for busy periods, and cheap standby helpers (spot) for tasks that can be interrupted.

## realWorld
Spark clusters run drivers on on-demand nodes and workers on spot, with autoscaling bounded by a maximum to cap cost.

## takeaways
- Right-size from measurements.
- Mix reserved (baseline), on-demand (flex) and spot (interruptible).
- Autoscale on meaningful metrics with min/max and cooldown.
- Design batch work to tolerate interruptions.

## example: Target-tracking scaling
```python
import math
def desired(current, metric, target, minimum=2, maximum=10):
    n = math.ceil(current * metric / target)
    return max(minimum, min(maximum, n))
for cpu in (90, 60, 30, 10):
    print(cpu, "->", desired(current=4, metric=cpu, target=60))
```
At 90% CPU on 4 instances with a 60% target, scale to 6; at 10% it shrinks, but never below the minimum of 2.

## example: Pricing comparison
```python
hours = 730
on_demand = 0.20
reserved = on_demand * 0.6          # ~40% discount
spot = on_demand * 0.3              # ~70% discount
for name, rate in (("on-demand", on_demand), ("reserved", reserved), ("spot", spot)):
    print(f"{name:10} ${rate * hours:7.2f} per month")
```
Illustrative discounts; spot only suits interruptible work.

## example: Simulating load over time with cooldown
```python
import math
load = [40, 80, 95, 95, 70, 30, 20, 20]       # total CPU "units"; each instance handles 30 at 100% target
instances, cooldown = 2, 0
history = []
for l in load:
    util = l / (instances * 30) * 100
    if cooldown == 0:
        want = max(1, min(8, math.ceil(l / (30 * 0.6))))
        if want != instances:
            instances, cooldown = want, 2           # wait 2 steps before scaling again
    else:
        cooldown -= 1
    history.append(instances)
print(history)
```
The cooldown stops the group from reacting to every small change, trading a little delay for stability.

## challenge: easy
Compute `n` = the number of instances needed to keep CPU at 50% for a total load of 150 "units" where one instance provides 100 units at 100% (round up, minimum 1).

### hint
`ceil(150 / (100 * 0.5))`

### solution
```python
import math
n = max(1, math.ceil(150 / (100 * 0.5)))
```

### check
```python
print(n)
```

### explain
Each instance should carry 50 units, so you need three.

## challenge: medium
Write `monthly(on_demand_rate, pct_reserved, pct_spot, hours=730)` returning the blended monthly cost: reserved at 60% of on-demand, spot at 30%, the rest on-demand (fractions of the fleet). Set `c = round(monthly(0.2, 0.5, 0.3), 2)` for 10 identical instances (multiply by 10).

### hint
Blended rate = od * (rem + 0.6 * res + 0.3 * spot).

### solution
```python
def monthly(od, res, spot, hours=730):
    rem = 1 - res - spot
    return od * hours * (rem + 0.6 * res + 0.3 * spot)
c = round(monthly(0.2, 0.5, 0.3) * 10, 2)
```

### check
```python
print(c)
```

### explain
Blending models like this guide fleet decisions.

## quiz
### Best use of spot instances?
- [ ] A primary database
- [x] Fault-tolerant, restartable batch work
- [ ] Single points of failure
- [ ] Stateful services with no backups
> They can be reclaimed at short notice.

### Why set a maximum in autoscaling?
- [ ] To save a setting
- [x] To cap cost if a metric misbehaves
- [ ] It is required by CPU
- [ ] To avoid minimum
> Runaway scaling is an expensive bug.

## mistake: Scaling on CPU for queue workers
Queue depth reflects pending work better. Scale on the right signal.

## mistake: Buying reservations before measuring
You commit to the wrong size. Measure first, then commit to baseline usage.

## study
- Look at utilisation graphs for an instance you own and decide whether to downsize.
- Set up an autoscaling group with target tracking in a free-tier sandbox.

## resources
- [AWS EC2 Auto Scaling](https://docs.aws.amazon.com/autoscaling/ec2/userguide/what-is-amazon-ec2-auto-scaling.html) — official
- [Spot instance best practices](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html) — official
