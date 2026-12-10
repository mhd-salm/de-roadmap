id: embeddings-vector
title: Embeddings & vector search
level: intermediate
summary: Compare vectors with cosine similarity, run exact nearest-neighbour search with NumPy and see why approximate indexes exist.
keywords: embeddings vector similarity cosine dot product nearest neighbour ann hnsw ivf pgvector faiss recall numpy

## explain
An **embedding** is a list of numbers (a vector) produced by a model so that similar things are close together. Real embeddings have hundreds or thousands of dimensions; the ideas below work with 2 or 3.

- **Dot product**: `sum(a_i * b_i)`.
- **Cosine similarity**: the dot product of the two vectors divided by the product of their lengths. It ignores length and compares direction, from -1 to 1. If vectors are normalised to length 1, cosine equals the dot product.
- **Exact search** (brute force) compares the query to every vector: O(n * d). Fine up to about a million vectors.
- **Approximate nearest neighbour (ANN)** indexes avoid scanning everything: **HNSW** (a navigable graph) and **IVF** (cluster the vectors, search only the nearest clusters). They trade a little **recall** for large speedups.
- Stores: **pgvector** (Postgres), OpenSearch, Qdrant, Milvus, Pinecone, FAISS (library). Combine vector search with **metadata filters** (tenant, date, access rights).

Embedding dimensions and model choice affect cost: storage is `n * d * 4` bytes for float32.

## analogy
Think of a map where every document is a pin placed near similar documents. Searching is dropping a pin for your question and reading the nearest pins.

## realWorld
A support portal embeds all help articles. A customer's question is embedded the same way and the five nearest articles are returned, filtered to the customer's product line and language.

## takeaways
- Use the same embedding model for documents and queries.
- Cosine similarity compares direction; normalise to make it a dot product.
- Exact search scales to about millions; ANN beyond that.
- Always combine vector search with metadata filters.

## example: Cosine similarity
```python
import math
def cosine(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    return dot / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))
print(round(cosine([1, 0], [1, 0]), 3), round(cosine([1, 0], [0, 1]), 3), round(cosine([1, 1], [2, 2]), 3))
```
Same direction gives 1, perpendicular gives 0, and length does not matter.

## example: Exact top-k with NumPy
```python
import numpy as np
docs = {"cats": [1.0, 0.1], "dogs": [0.9, 0.3], "stocks": [0.0, 1.0], "bonds": [0.1, 0.9]}
names = list(docs)
M = np.array([docs[n] for n in names])
M = M / np.linalg.norm(M, axis=1, keepdims=True)
q = np.array([0.95, 0.2]); q = q / np.linalg.norm(q)
scores = M @ q
top = np.argsort(-scores)[:2]
print([(names[i], round(float(scores[i]), 3)) for i in top])
```
Normalising once lets you rank every document with a single matrix-vector product.

## example: IVF idea and recall
```python
import numpy as np
rng = np.random.default_rng(0)
X = np.vstack([rng.normal(c, 0.3, (200, 2)) for c in [(0, 0), (5, 0), (0, 5), (5, 5)]])
centers = np.array([(0, 0), (5, 0), (0, 5), (5, 5)], dtype=float)
assign = np.argmin(((X[:, None] - centers[None]) ** 2).sum(-1), axis=1)
q = np.array([4.6, 0.3])
exact = int(np.argmin(((X - q) ** 2).sum(1)))
near = int(np.argmin(((centers - q) ** 2).sum(1)))
cand = np.where(assign == near)[0]
approx = int(cand[np.argmin(((X[cand] - q) ** 2).sum(1))])
print(exact == approx, len(cand), "of", len(X))
```
Searching only the nearest cluster compares 200 vectors instead of 800 and found the same neighbour. When a query sits near a cluster border, the true neighbour can be in another cluster, which is why ANN has recall below 100%.

## challenge: easy
Compute `sim` = cosine similarity of `[3, 4]` and `[4, 3]` rounded to 4 decimals.

### hint
Dot is 24; both lengths are 5.

### solution
```python
import math
a, b = [3, 4], [4, 3]
sim = round(sum(x * y for x, y in zip(a, b)) / (math.hypot(*a) * math.hypot(*b)), 4)
```

### check
```python
print(sim)
```

### explain
24 / 25 = 0.96: nearly the same direction.

## challenge: medium
Write `top_k(query, docs, k)` returning the names of the k most cosine-similar documents, best first. Set `r = top_k([1, 0], docs, 2)`.

### starter
```python
docs = {"a": [1, 0.1], "b": [0, 1], "c": [0.8, 0.5], "d": [-1, 0]}
```

### hint
Compute cosine for every doc, sort descending, slice.

### solution
```python
import math
docs = {"a": [1, 0.1], "b": [0, 1], "c": [0.8, 0.5], "d": [-1, 0]}
def cos(a, b):
    return sum(x * y for x, y in zip(a, b)) / (math.hypot(*a) * math.hypot(*b))
def top_k(query, docs, k):
    return sorted(docs, key=lambda n: -cos(query, docs[n]))[:k]
r = top_k([1, 0], docs, 2)
```

### check
```python
print(r)
```

### explain
Brute force is correct and simple; ANN indexes approximate this same ranking faster.

## quiz
### Why normalise vectors to length 1?
- [ ] To shrink storage
- [x] Cosine similarity then equals the dot product, which is cheaper
- [ ] To remove noise
- [ ] It is required by pgvector
> Direction is what matters for cosine.

### What does ANN trade for speed?
- [ ] Correctness of the metric
- [x] A small loss in recall
- [ ] Metadata filters
- [ ] Dimensionality
> It may miss some true neighbours.

## mistake: Mixing embedding models
Vectors from different models are not comparable. Re-embed everything when you change the model.

## mistake: Ignoring filters
Searching all tenants and filtering afterwards leaks data or returns too few results. Filter during the search.

## study
- Install pgvector locally and run a nearest-neighbour query with `<=>`.
- Measure recall of an IVF index against brute force on your own vectors.

## resources
- [pgvector](https://github.com/pgvector/pgvector) — Postgres extension
- [FAISS wiki](https://github.com/facebookresearch/faiss/wiki) — ANN library
