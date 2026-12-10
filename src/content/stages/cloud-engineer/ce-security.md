id: ce-security
title: Cloud security: guardrails, encryption & secrets
level: advanced
summary: Model organisation-level guardrails (SCPs), envelope encryption and secret rotation.
keywords: cloud security scp guardrail kms envelope encryption secrets manager rotation least privilege mfa audit cloudtrail

## explain
### Layers of defence
1. **Identity**: SSO + MFA, roles over users, short-lived credentials, least privilege.
2. **Guardrails** (organisation policies / **SCPs**): permissions ceilings applied to whole accounts: "nobody may disable audit logging or use regions outside the EU". Effective permission = what the identity policy allows **and** the guardrail allows.
3. **Network**: private subnets, security groups, private endpoints.
4. **Data protection**: encrypt at rest and in transit; **envelope encryption**: a **data key** encrypts the data, and a **master key** (KMS) encrypts the data key, so the master key never leaves the key service and rotating it is cheap.
5. **Secrets**: stored in a secrets manager, fetched at runtime, **rotated** automatically, never in code.
6. **Detection**: audit logs (CloudTrail / Cloud Audit Logs / Activity Log), alerts on risky events, config scanning for public buckets and open ports.

## analogy
A building has a perimeter fence (guardrails), badge readers (IAM), locked rooms (network), safes (encryption), and cameras (audit logs). No single layer is enough.

## realWorld
An SCP prevents anyone, even admins, from turning off CloudTrail or creating resources in unapproved regions, so a compromised admin account still cannot hide its tracks.

## takeaways
- Effective permissions = identity policy AND guardrail.
- Use envelope encryption with managed keys.
- Secrets live in a manager and are rotated.
- Log everything, and alert on the risky events.

## example: Guardrail plus identity policy
```python
from fnmatch import fnmatch
def permitted(rules, action):
    ok = False
    for effect, pattern in rules:
        if fnmatch(action, pattern):
            if effect == "Deny":
                return False
            ok = True
    return ok

identity = [("Allow", "*")]                                    # an admin
scp = [("Allow", "*"), ("Deny", "cloudtrail:StopLogging"), ("Deny", "cloudtrail:DeleteTrail")]
def effective(action):
    return permitted(identity, action) and permitted(scp, action)
print(effective("s3:GetObject"), effective("cloudtrail:StopLogging"))
```
Even a full admin cannot stop logging: the guardrail intersects with the identity policy.

## example: Envelope encryption
```python
import os, hashlib
def xor(data, key):
    stream = (hashlib.sha256(key + bytes([i // 32])).digest()[i % 32] for i in range(len(data)))
    return bytes(a ^ b for a, b in zip(data, stream))      # toy cipher, for illustration only

master_key = os.urandom(16)                  # never leaves the KMS
data_key = os.urandom(16)
ciphertext = xor(b"secret customer data", data_key)
wrapped_key = xor(data_key, master_key)      # store this next to the ciphertext
# decrypt: unwrap data key with the master key, then decrypt the data
recovered = xor(ciphertext, xor(wrapped_key, master_key))
print(recovered)
```
The stored artefacts are the ciphertext and the wrapped data key. Rotating the master key only requires re-wrapping the small data keys. (Real systems use AES-GCM, not this toy cipher.)

## example: Secret rotation check
```python
from datetime import date
secrets = {"db-password": date(2024, 1, 10), "api-token": date(2024, 5, 20), "legacy-key": date(2022, 3, 1)}
today = date(2024, 6, 1)
max_age_days = 90
overdue = sorted(name for name, last in secrets.items() if (today - last).days > max_age_days)
print(overdue)
```
Automated checks find credentials that were not rotated in time.

## challenge: easy
Given `buckets` (name to public flag), set `risky` to the sorted list of public bucket names.

### starter
```python
buckets = {"raw": False, "exports": True, "backup": False, "web": True}
```

### hint
`sorted(n for n, p in buckets.items() if p)`

### solution
```python
buckets = {"raw": False, "exports": True, "backup": False, "web": True}
risky = sorted(n for n, p in buckets.items() if p)
```

### check
```python
print(risky)
```

### explain
Config scanners run this kind of check across the whole estate continuously.

## challenge: medium
Apply an allowed-regions guardrail: `resources` is a list of `(name, region)`; set `violations` to the sorted names whose region is not in `ALLOWED`.

### starter
```python
ALLOWED = {"eu-west-1", "eu-central-1"}
resources = [("db", "eu-west-1"), ("bucket", "us-east-1"), ("vm", "eu-central-1"), ("queue", "ap-south-1")]
```

### hint
Filter on `region not in ALLOWED`.

### solution
```python
ALLOWED = {"eu-west-1", "eu-central-1"}
resources = [("db", "eu-west-1"), ("bucket", "us-east-1"), ("vm", "eu-central-1"), ("queue", "ap-south-1")]
violations = sorted(n for n, r in resources if r not in ALLOWED)
```

### check
```python
print(violations)
```

### explain
Data-residency rules are commonly enforced with exactly this kind of organisation policy.

## quiz
### What is the effective permission with an SCP?
- [ ] Whatever the identity policy allows
- [x] What both the identity policy and the SCP allow
- [ ] What the SCP allows only
- [ ] Anything for admins
> SCPs set a ceiling, they do not grant permissions.

### Why envelope encryption?
- [ ] It makes data smaller
- [x] The master key stays in KMS and rotation only re-wraps small data keys
- [ ] It is faster to write
- [ ] It removes the need for keys
> It scales encryption without exposing the master key.

## mistake: Using root or shared admin accounts
No accountability and huge blast radius. Use SSO roles with MFA.

## mistake: Logging disabled or unprotected
Without audit logs you cannot investigate incidents. Protect logging with guardrails.

## study
- Enable audit logging and set an alert for root account use in a sandbox account.
- Read your cloud's shared responsibility model and list your duties.

## resources
- [AWS Organisations SCPs](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps.html) — official
- [AWS KMS concepts](https://docs.aws.amazon.com/kms/latest/developerguide/concepts.html) — envelope encryption
