id: networking
title: Networking basics
level: beginner
summary: IP addresses, CIDR blocks, ports, DNS and HTTP: what you need to connect services together.
keywords: ip cidr subnet port dns http https tcp tls ipaddress status codes

## explain
Data systems talk over networks: a pipeline calls an API, Airflow talks to a database, a Spark job reads from object storage. When "it can't connect", you need a mental model.

### Addresses and ports
An **IP address** identifies a host (`10.0.1.25`). A **port** identifies a service on that host (PostgreSQL 5432, HTTPS 443, SSH 22). **DNS** turns names into IPs.

### CIDR blocks
`10.0.0.0/24` means "the first 24 bits are fixed", leaving 8 bits for hosts: 256 addresses. Cloud networks (VPCs and subnets) are planned with CIDR. Private ranges: `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`.

### HTTP
Request = method + URL + headers (+ body). Response = status code + headers + body. Status classes: **2xx** success, **3xx** redirect, **4xx** client error (401 not authenticated, 403 forbidden, 404 missing, 429 slow down), **5xx** server error (retry with backoff).

### Debug order when a connection fails
1. DNS resolves? 2. Route/firewall/security group allows the port? 3. Service listening? 4. TLS and credentials valid?

## analogy
IP = building address, port = apartment number, DNS = the phone book, firewall = the doorman checking a guest list.

## realWorld
A pipeline can't reach a private database because the subnet's security group does not allow port 5432 from the worker: a networking problem, not a code bug.

## takeaways
- CIDR `/n` leaves 32-n host bits.
- Know common ports: 22, 80, 443, 5432, 3306, 9092.
- 4xx = your request is wrong, 5xx = their problem (retry).
- Debug in layers: DNS, route, firewall, service, auth.

## example: CIDR maths
```python
import ipaddress
net = ipaddress.ip_network("10.0.1.0/24")
print(net.num_addresses, net.netmask, net.broadcast_address)
print(ipaddress.ip_address("10.0.1.77") in net)
print(ipaddress.ip_address("10.0.2.1") in net)
```
A `/24` has 256 addresses; clouds reserve a few of them in each subnet.

## example: Splitting a network into subnets
```python
import ipaddress
vpc = ipaddress.ip_network("10.0.0.0/16")
subnets = list(vpc.subnets(new_prefix=18))
for s in subnets:
    print(s, s.num_addresses)
print(vpc.is_private)
```
A `/16` splits into four `/18` blocks, a typical layout for public/private subnets across zones.

## example: Parsing a URL
```python
from urllib.parse import urlparse, parse_qs
u = urlparse("https://api.example.com:8443/v1/orders?page=2&limit=50")
print(u.scheme, u.hostname, u.port, u.path)
print(parse_qs(u.query))
```
Knowing the parts of a URL helps you read API docs and build requests safely.

## challenge: easy
Use `ipaddress` to set `hosts` to the number of addresses in `192.168.10.0/26`.

### hint
`ip_network(...).num_addresses`

### solution
```python
import ipaddress
hosts = ipaddress.ip_network("192.168.10.0/26").num_addresses
```

### check
```python
print(hosts)
```

### explain
32 - 26 = 6 host bits, so 2^6 = 64 addresses.

## challenge: medium
Given the list `ips` below, set `private` to the sorted list of those that are private addresses (use `ipaddress`).

```python
ips = ["10.1.2.3", "8.8.8.8", "192.168.0.7", "172.20.0.1", "1.1.1.1"]
```

### starter
```python
ips = ["10.1.2.3", "8.8.8.8", "192.168.0.7", "172.20.0.1", "1.1.1.1"]
# private = ...
```

### hint
`ipaddress.ip_address(x).is_private`

### solution
```python
import ipaddress
ips = ["10.1.2.3", "8.8.8.8", "192.168.0.7", "172.20.0.1", "1.1.1.1"]
private = sorted(ip for ip in ips if ipaddress.ip_address(ip).is_private)
```

### check
```python
print(private)
```

### explain
Private addresses are not routable on the public internet, so services using them need a VPN, peering or a NAT gateway to reach outside.

## challenge: hard
Write `classify(status)` returning `"retry"` for 429 and 5xx, `"fail"` for other 4xx, `"ok"` for 2xx/3xx. Set `results = [classify(s) for s in (200, 301, 404, 429, 503)]`.

### hint
Check 429 before the general 4xx rule.

### solution
```python
def classify(status):
    if status == 429 or 500 <= status < 600:
        return "retry"
    if 400 <= status < 500:
        return "fail"
    return "ok"
results = [classify(s) for s in (200, 301, 404, 429, 503)]
```

### check
```python
print(results)
```

### explain
Retrying a 404 never helps, but a 429 or 503 is usually temporary: retry with exponential backoff.

## quiz
### How many addresses are in a /24?
- [ ] 24
- [ ] 128
- [x] 256
- [ ] 1024
> 2^(32-24) = 256.

### Which status means "you are authenticated but not allowed"?
- [ ] 401
- [x] 403
- [ ] 404
- [ ] 500
> 401 means not authenticated; 403 means forbidden.

## mistake: Retrying every error
Retrying a 400 or 404 only wastes time. Retry network errors, 429 and 5xx, with backoff and a limit.

## study
- Draw a VPC with public and private subnets and write the CIDR for each.
- Use `curl -v` against a public API and read the status line and headers.

## resources
- [MDN: HTTP overview](https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview) — clear reference
- [Python ipaddress docs](https://docs.python.org/3/library/ipaddress.html) — official
