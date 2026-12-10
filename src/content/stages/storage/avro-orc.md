id: avro-orc
title: Avro & ORC
level: intermediate
summary: Build a mini Avro-style binary encoder (varints, zigzag, schema-driven) and see why schemas make formats compact and evolvable.
keywords: avro orc schema evolution varint zigzag binary serialization kafka schema registry row format

## explain
**Avro** is a compact **row-oriented** binary format where the **schema** (JSON) describes the data and is stored in the file header or in a **schema registry**. Values carry no field names or type tags, so records are small. Avro is the standard for **Kafka messages** and for data that is written record by record.

**ORC** is a **columnar** format like Parquet (strong in the Hive/Hadoop world), with stripes, indexes and compression.

| | Avro | Parquet / ORC |
|---|---|---|
| Layout | row | column |
| Best for | streaming, write-heavy, schema evolution | analytics scans |

### Schema evolution
Readers use the **writer's schema** plus their own **reader schema** and resolve differences: adding a field **with a default** is backward compatible; removing a field that had a default is forward compatible. Rules for safe changes are what registries enforce.

### Encoding tricks
Integers use **zigzag** (maps small negative numbers to small positives) then **varint** (7 bits per byte, high bit = "more bytes follow"). You will implement both.

## analogy
A form with printed field labels (JSON) wastes space; Avro is a form where both sides already hold the blank template, so only the filled-in answers travel.

## realWorld
Kafka topics with Confluent Schema Registry use Avro (or Protobuf); each message carries a small schema ID, and consumers fetch the schema once.

## takeaways
- Avro is row-based and schema-driven; Parquet and ORC are columnar.
- Schemas enable compact data and checked evolution.
- Add fields with defaults to stay compatible.
- Use a schema registry for streaming.

## example: Zigzag and varint
```python
def zigzag(n):
    return (n << 1) ^ (n >> 63)

def varint(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return bytes(out)

for v in (0, 1, -1, 2, 150, -150):
    print(v, zigzag(v), varint(zigzag(v)).hex())
```
Small numbers take one byte; -1 becomes 1 instead of a huge two's-complement value.

## example: Schema-driven encoding vs JSON
```python
import json

def zigzag(n): return (n << 1) ^ (n >> 63)
def varint(n):
    out = bytearray()
    while True:
        b = n & 0x7F; n >>= 7
        if n: out.append(b | 0x80)
        else: out.append(b); return bytes(out)

schema = [("id", "long"), ("name", "string"), ("age", "long")]
def encode(rec):
    out = b""
    for field, typ in schema:
        v = rec[field]
        if typ == "long":
            out += varint(zigzag(v))
        else:
            data = v.encode()
            out += varint(zigzag(len(data))) + data
    return out

rec = {"id": 1, "name": "Ann", "age": 31}
print(len(encode(rec)), len(json.dumps(rec)))
print(encode(rec).hex())
```
Six bytes instead of 35 for the JSON text: no field names are stored because the schema is shared.

## example: Compatible evolution
```python
old_record = {"id": 1, "name": "Ann"}
reader_schema = {"id": None, "name": None, "country": "unknown"}   # new field with default
resolved = {k: old_record.get(k, default) for k, default in reader_schema.items()}
print(resolved)
```
A reader with the new schema fills the missing field from its default, so old data stays readable.

## challenge: easy
Compute `z` = the zigzag encoding of each number in `[0, -1, 1, -2, 2]` as a list.

### starter
```python
def zigzag(n):
    return (n << 1) ^ (n >> 63)
nums = [0, -1, 1, -2, 2]
```

### hint
`[zigzag(n) for n in nums]`

### solution
```python
def zigzag(n):
    return (n << 1) ^ (n >> 63)
nums = [0, -1, 1, -2, 2]
z = [zigzag(n) for n in nums]
```

### check
```python
print(z)
```

### explain
Zigzag interleaves: 0,-1,1,-2,2 become 0,1,2,3,4, so small magnitudes stay small.

## challenge: medium
Write `decode_varint(b)` returning the integer encoded in the bytes object `b` (varint, little-endian 7-bit groups). Set `value = decode_varint(bytes([0xAC, 0x02]))`.

### hint
Add `(byte & 0x7F) << shift` and stop when the high bit is 0.

### solution
```python
def decode_varint(b):
    result, shift = 0, 0
    for byte in b:
        result |= (byte & 0x7F) << shift
        if not byte & 0x80:
            break
        shift += 7
    return result
value = decode_varint(bytes([0xAC, 0x02]))
```

### check
```python
print(value)
```

### explain
`0xAC 0x02` is 44 + (2 << 7) = 300.

## quiz
### Why is Avro compact?
- [ ] It compresses with zip
- [x] The schema is known to both sides, so values carry no field names or tags
- [ ] It is columnar
- [ ] It drops nulls
> Only the values are written.

### Which change is backward compatible?
- [ ] Removing a required field
- [x] Adding a field with a default
- [ ] Renaming a field with no alias
- [ ] Changing a type from string to int
> Defaults let readers cope with old data.

## mistake: Evolving without a registry or compatibility rules
Producers break consumers silently. Enforce compatibility checks in CI.

## mistake: Using Avro for analytics scans
Row layout reads every column. Convert to Parquet for analysis.

## study
- Write an Avro schema for orders and serialise records with `fastavro` locally.
- Compare Parquet vs ORC file sizes for the same data.

## resources
- [Apache Avro specification](https://avro.apache.org/docs/current/specification/) — official
- [Apache ORC docs](https://orc.apache.org/docs/) — official
