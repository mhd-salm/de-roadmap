id: encoding
title: Text, bytes & data formats
level: beginner
summary: Bytes vs characters, UTF-8, Base64, and the trade-offs between CSV, JSON and other formats.
keywords: utf-8 unicode bytes base64 csv json jsonl encoding decode mojibake

## explain
Files and networks carry **bytes**; programs work with **text**. **Encoding** maps text to bytes; **UTF-8** is the standard (ASCII-compatible, variable width: 1-4 bytes per character). Decoding with the wrong encoding gives garbage ("mojibake" such as `cafÃ©`).

### Formats
| Format | Good for | Watch out |
|---|---|---|
| CSV | simple tables | no types, quoting rules, delimiters in data |
| JSON | nested API data | verbose, no schema, no dates |
| JSON Lines | one record per line, streamable | still text |
| Parquet/Avro | analytics / messaging | binary, need tools |

### Base64
Encodes bytes as printable characters (about 33% bigger). Used to embed binary in JSON or headers. **It is not encryption.**

### Always
Say the encoding explicitly (`open(path, encoding="utf-8")`), and never assume a CSV delimiter or quote rule.

## analogy
Encoding is a code book. Writing with one book and reading with another produces nonsense, even though the bytes are untouched.

## realWorld
A pipeline reading a Windows-exported CSV (cp1252) as UTF-8 fails or corrupts customer names. Specifying the encoding at the boundary fixes it.

## takeaways
- Bytes are not text: decode on input, encode on output.
- Use UTF-8 and state it explicitly.
- Base64 is encoding, not encryption.
- Prefer JSON Lines over one giant JSON array for large data.

## example: Characters vs bytes
```python
s = "café €"
b = s.encode("utf-8")
print(len(s), len(b))
print(b)
print(b.decode("utf-8"))
```
`é` takes 2 bytes and `€` takes 3, so the byte length exceeds the character count.

## example: Mojibake
```python
raw = "café".encode("utf-8")
print(raw.decode("latin-1"))
try:
    raw.decode("ascii")
except UnicodeDecodeError as e:
    print("error:", e.reason)
```
Wrong decoder, wrong text. Always agree on the encoding with the data producer.

## example: CSV quoting and JSON Lines
```python
import csv, io, json
rows = [{"id": 1, "note": 'said "hi", left'}, {"id": 2, "note": "ok"}]
buf = io.StringIO()
w = csv.DictWriter(buf, fieldnames=["id", "note"], lineterminator="\n")
w.writeheader(); w.writerows(rows)
print(buf.getvalue())
print("\n".join(json.dumps(r) for r in rows))
```
The csv module quotes fields containing commas and quotes correctly; do not build CSV by joining strings.

## challenge: easy
Set `n_bytes` to the number of bytes in the UTF-8 encoding of `"naïve ☕"`.

### hint
`len(text.encode("utf-8"))`

### solution
```python
n_bytes = len("naïve ☕".encode("utf-8"))
```

### check
```python
print(n_bytes)
```

### explain
`ï` is 2 bytes, `☕` is 3 bytes, and the other 5 characters (including the space) are 1 byte each.

## challenge: medium
Convert the `records` list below to JSON Lines: set `jsonl` to a string with one compact JSON object per line (keys sorted, no trailing newline).

```python
records = [{"b": 2, "a": 1}, {"id": 7, "tags": ["x", "y"]}]
```

### starter
```python
records = [{"b": 2, "a": 1}, {"id": 7, "tags": ["x", "y"]}]
# jsonl = ...
```

### hint
`json.dumps(r, sort_keys=True)`, joined with `"\n"`.

### solution
```python
import json
records = [{"b": 2, "a": 1}, {"id": 7, "tags": ["x", "y"]}]
jsonl = "\n".join(json.dumps(r, sort_keys=True) for r in records)
```

### check
```python
print(jsonl)
```

### explain
JSON Lines can be processed one line at a time, so a huge file never has to fit in memory.

## challenge: hard
Round-trip a binary payload: set `token` to the URL-safe Base64 text of `bytes([250, 251, 252, 253])` and `back` to the decoded bytes.

### hint
`base64.urlsafe_b64encode(...)` returns bytes; call `.decode()`.

### solution
```python
import base64
data = bytes([250, 251, 252, 253])
token = base64.urlsafe_b64encode(data).decode()
back = base64.urlsafe_b64decode(token)
```

### check
```python
print(token)
print(list(back))
```

### explain
URL-safe Base64 uses `-` and `_` instead of `+` and `/`, so it is safe inside URLs.

## quiz
### Why can `len(s) != len(s.encode())`?
- [ ] Python has a bug
- [x] Some characters take more than one byte in UTF-8
- [ ] Encoding removes characters
- [ ] Only for numbers
> UTF-8 is variable width.

### Is Base64 a way to protect secrets?
- [ ] Yes
- [x] No, anyone can decode it
- [ ] Only with a key
- [ ] Yes if used twice
> It is a reversible representation, not encryption.

## mistake: Building CSV by string joining
Commas, quotes and newlines inside values break it. Use the `csv` module or a DataFrame writer.

## mistake: Relying on the default encoding
The default differs per machine. Always pass `encoding="utf-8"`.

## study
- Open a CSV with the wrong encoding on purpose and fix it.
- Convert a nested JSON API response to flat rows.

## resources
- [Python Unicode HOWTO](https://docs.python.org/3/howto/unicode.html) — official
- [JSON Lines format](https://jsonlines.org/) — the spec
