id: ce-networking
title: VPC design & CIDR planning
level: intermediate
summary: Plan non-overlapping address space for VPCs and subnets, and reason about public vs private routing.
keywords: vpc subnet cidr route table nat gateway internet gateway security group peering overlap private public

## explain
A **VPC** (virtual private cloud) is your isolated network in a region. You carve it into **subnets**, one or more per availability zone.

- **Public subnet**: route table sends `0.0.0.0/0` to an **internet gateway**; resources may have public IPs. Put load balancers and bastions here.
- **Private subnet**: no direct route from the internet; outbound traffic goes through a **NAT gateway** in a public subnet. Put databases, workers, warehouses connectors here.
- **Security groups** (stateful, per resource) and **network ACLs** (stateless, per subnet) filter traffic.
- **Peering / transit gateways / VPN / private endpoints** connect networks. **CIDR ranges of connected networks must not overlap**, so plan address space for the whole organisation before building.

Rules of thumb: choose a big VPC (`/16`), subnets of `/20`-`/24`, leave room to grow, and spread across at least two zones.

## analogy
The VPC is a campus: public subnets are the visitor lobby, private subnets are the offices behind badge doors, the NAT gateway is the mail room that sends letters out but accepts no walk-ins.

## realWorld
A data platform runs workers and databases in private subnets across three zones, reaches S3 through a gateway endpoint (no internet), and exposes only an API load balancer publicly.

## takeaways
- Plan CIDRs globally; overlapping ranges cannot be peered.
- Public = route to internet gateway; private = via NAT or none.
- Spread subnets over multiple zones.
- Use security groups with least privilege.

## example: Carving a VPC
```python
import ipaddress
vpc = ipaddress.ip_network("10.20.0.0/16")
subnets = list(vpc.subnets(new_prefix=20))
plan = {
    "public-a": subnets[0], "public-b": subnets[1],
    "private-a": subnets[2], "private-b": subnets[3],
}
for name, net in plan.items():
    print(name, net, net.num_addresses)
```
Each `/20` has 4,096 addresses (clouds reserve a few). 12 more `/20` blocks remain for growth.

## example: Detecting overlaps
```python
import ipaddress
nets = {"prod": "10.0.0.0/16", "dev": "10.1.0.0/16", "onprem": "10.0.128.0/17"}
parsed = {k: ipaddress.ip_network(v) for k, v in nets.items()}
names = sorted(parsed)
for i, a in enumerate(names):
    for b in names[i + 1:]:
        if parsed[a].overlaps(parsed[b]):
            print("overlap:", a, b)
```
`onprem` sits inside `prod`'s range, so the two could not be connected without renumbering.

## example: Is an instance reachable?
```python
def reachable_from_internet(subnet):
    return subnet["route_to_igw"] and subnet["public_ip"]
print(reachable_from_internet({"route_to_igw": True, "public_ip": True}))
print(reachable_from_internet({"route_to_igw": False, "public_ip": False}))
```
Both a route and a public address are required for inbound internet access.

## challenge: easy
Set `n` to how many `/24` subnets fit in a `/16`.

### hint
`len(list(net.subnets(new_prefix=24)))` or `2 ** (24 - 16)`.

### solution
```python
import ipaddress
n = len(list(ipaddress.ip_network("10.0.0.0/16").subnets(new_prefix=24)))
```

### check
```python
print(n)
```

### explain
Each extra prefix bit doubles the number of subnets: 8 extra bits give 256.

## challenge: medium
Given `ranges`, set `conflicts` to the sorted list of tuple pairs `(a, b)` of names whose networks overlap.

### starter
```python
ranges = {"a": "10.0.0.0/16", "b": "10.0.8.0/24", "c": "192.168.0.0/24", "d": "10.1.0.0/16"}
```

### hint
Compare all pairs with `ip_network(x).overlaps(ip_network(y))`.

### solution
```python
import ipaddress, itertools
ranges = {"a": "10.0.0.0/16", "b": "10.0.8.0/24", "c": "192.168.0.0/24", "d": "10.1.0.0/16"}
conflicts = sorted((x, y) for x, y in itertools.combinations(sorted(ranges), 2)
                   if ipaddress.ip_network(ranges[x]).overlaps(ipaddress.ip_network(ranges[y])))
```

### check
```python
print(conflicts)
```

### explain
Run a check like this before connecting networks or onboarding a new account.

## quiz
### What makes a subnet "public"?
- [ ] Its name
- [x] A route to an internet gateway for 0.0.0.0/0
- [ ] Having a big CIDR
- [ ] Having a security group
> Routing decides, not naming.

### Why can't overlapping VPCs be peered?
- [ ] Cost
- [x] The router could not tell which network an address belongs to
- [ ] A cloud rule about zones
- [ ] Peering needs public IPs
> Addresses must be unique across connected networks.

## mistake: Tiny VPCs
A `/24` VPC runs out of addresses quickly and cannot easily be resized. Start large.

## mistake: Databases in public subnets
Exposing them invites attacks. Keep them private and reach them via bastion, VPN or private endpoints.

## study
- Draw a three-zone VPC with public and private subnets and a NAT gateway per zone.
- Read about VPC endpoints for S3/Storage to avoid NAT costs.

## resources
- [AWS VPC user guide](https://docs.aws.amazon.com/vpc/latest/userguide/what-is-amazon-vpc.html) — official
- [Python ipaddress](https://docs.python.org/3/library/ipaddress.html) — official
