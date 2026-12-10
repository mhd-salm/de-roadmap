id: rag-pipelines
title: RAG ingestion pipelines
level: advanced
summary: Chunk documents with overlap, upsert idempotently by content hash and measure retrieval with recall at k.
keywords: rag retrieval augmented generation chunking overlap embedding index upsert content hash recall at k evaluation pipeline

## explain
**Retrieval-augmented generation (RAG)** gives a language model relevant passages from your own data. The data engineering is the **ingestion pipeline**:

1. **Extract** text from PDFs, wikis and tickets, plus metadata (source, owner, updated time, access group).
2. **Chunk** into passages of a few hundred tokens with **overlap**, so a sentence at a boundary is not cut off from its context.
3. **Embed** each chunk with one model (record the model name and version).
4. **Upsert** into the vector store with a **stable id** such as a hash of source id plus chunk text. Re-running must not create duplicates, and unchanged chunks need no re-embedding (saves money).
5. **Delete** chunks whose source was removed or changed.
6. **Serve** with metadata filters (access control comes from the source system, never from the model).
7. **Evaluate** with a labelled set of questions and the chunk that answers each. **Recall@k** = share of questions whose correct chunk appears in the top k results.

Without evaluation you cannot tell whether a change to chunk size or embedding model helped.

## analogy
A library that re-indexes the shelves every night: each book gets one card with a stable number, changed books get a new card, removed books lose theirs, and a quiz checks that the librarian can still find the answer to ten known questions.

## realWorld
A company chat assistant answered from stale policies because the index was never updated when documents changed. Hash-based upserts plus deletion of removed sources keep the index in sync, and a nightly recall@5 test catches regressions.

## takeaways
- Chunk with overlap and keep source metadata on every chunk.
- Idempotent upserts by content hash; skip unchanged chunks.
- Enforce permissions with metadata filters from the source.
- Measure retrieval with recall@k before and after each change.

## example: Chunking with overlap
```python
def chunk(words, size, overlap):
    step = size - overlap
    return [words[i:i + size] for i in range(0, max(len(words) - overlap, 1), step)]
text = "a b c d e f g h i j".split()
for c in chunk(text, size=4, overlap=1):
    print(" ".join(c))
```
Each chunk repeats the last word of the previous one, so context survives the boundary.

## example: Idempotent upsert by content hash
```python
import hashlib
index = {}
def upsert(source, text):
    cid = hashlib.sha256(f"{source}|{text}".encode()).hexdigest()[:10]
    new = cid not in index
    index[cid] = {"source": source, "text": text}
    return new
batch = [("doc1", "refunds take 5 days"), ("doc1", "contact support"), ("doc2", "shipping is free")]
print([upsert(s, t) for s, t in batch])
print([upsert(s, t) for s, t in batch])
print(len(index))
```
The second run embeds nothing new and the index still holds 3 chunks.

## example: Recall@k
```python
def recall_at_k(results, truth, k):
    hits = sum(truth[q] in results[q][:k] for q in truth)
    return round(hits / len(truth), 2)
results = {"q1": ["c3", "c1", "c9"], "q2": ["c5", "c6", "c7"], "q3": ["c2", "c8", "c4"]}
truth = {"q1": "c1", "q2": "c7", "q3": "c9"}
print(recall_at_k(results, truth, 1), recall_at_k(results, truth, 3))
```
Recall rises with k, but returning more chunks costs tokens and can distract the model.

## example: Removing stale chunks
```python
index = {"a": "doc1", "b": "doc1", "c": "doc2"}
current_ids = {"a", "c"}          # chunks produced by the latest run
removed = [cid for cid in index if cid not in current_ids]
for cid in removed:
    del index[cid]
print(removed, sorted(index))
```
When a document is edited its old chunks must disappear, or answers cite outdated text.

## challenge: easy
Write `chunk(words, size, overlap)` as above and set `n` = number of chunks for 20 words, size 6 and overlap 2.

### hint
Step is `size - overlap`; stop once the last words are covered.

### solution
```python
def chunk(words, size, overlap):
    step = size - overlap
    return [words[i:i + size] for i in range(0, max(len(words) - overlap, 1), step)]
n = len(chunk(list(range(20)), 6, 2))
```

### check
```python
print(n)
```

### explain
With a step of 4 the starts are 0, 4, 8, 12, 16, so the last chunk is short.

## challenge: medium
Implement `sync(index, new_chunks)` where `index` is a dict id to text and `new_chunks` is a dict id to text for one source. Remove ids missing from `new_chunks`, add or update the rest, and return `(added, removed)` as sorted lists of ids. Set `r = sync(index, new)`.

### starter
```python
index = {"c1": "old a", "c2": "old b", "c3": "old c"}
new = {"c2": "old b", "c3": "changed c", "c4": "new d"}
```

### hint
A chunk counts as added when its id is new; removed when its id is not in `new_chunks`.

### solution
```python
index = {"c1": "old a", "c2": "old b", "c3": "old c"}
new = {"c2": "old b", "c3": "changed c", "c4": "new d"}
def sync(index, new_chunks):
    removed = sorted(set(index) - set(new_chunks))
    added = sorted(set(new_chunks) - set(index))
    for cid in removed:
        del index[cid]
    index.update(new_chunks)
    return added, removed
r = sync(index, new)
```

### check
```python
print(r, sorted(index.items()))
```

### explain
In a real pipeline ids are content hashes, so a changed chunk appears as one removed id and one added id.

## quiz
### Why use overlap when chunking?
- [ ] To increase storage
- [x] So context at chunk boundaries is not lost
- [ ] To speed up embedding
- [ ] To remove duplicates
> A sentence cut at a boundary loses its meaning.

### How do you keep a RAG index from filling with duplicates on reruns?
- [ ] Delete everything first
- [x] Use a stable content-hash id and upsert
- [ ] Use random ids
- [ ] Re-embed every time
> Idempotent writes make reruns safe.

### What does recall@5 measure?
- [ ] The latency of five requests
- [x] The share of questions whose correct chunk is in the top 5 results
- [ ] The answer quality of the model
- [ ] Index size
> It evaluates retrieval alone.

## mistake: Enforcing access control inside the prompt
The model cannot be trusted to hide documents. Filter by the user's permissions at retrieval time.

## mistake: No evaluation set
You cannot tell if a new chunk size helped. Keep a small labelled question set and track recall@k.

## study
- Build a labelled set of 20 questions for one document collection and compute recall@3 for two chunk sizes.
- Add an `updated_at` check so only changed documents are re-embedded.

## resources
- [Anthropic documentation](https://docs.claude.com/) — building with Claude
- [pgvector](https://github.com/pgvector/pgvector) — vector storage in Postgres
