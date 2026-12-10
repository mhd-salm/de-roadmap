id: docker
title: Docker & containers
level: beginner
summary: Understand images, layers and caching, and lint a Dockerfile for the mistakes that slow builds and leak secrets.
keywords: docker container image layer cache dockerfile build copy run from entrypoint compose registry

## explain
A **container** runs a process with its own filesystem, network and dependencies, isolated from the host but sharing its kernel. An **image** is the read-only template; a container is a running instance. Images are built from a **Dockerfile**, each instruction making a **layer**.

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["python", "job.py"]
```

### Layer caching
Docker reuses a layer if the instruction and everything before it are unchanged. Once one layer changes, **all later layers rebuild**. So order from least to most frequently changing: base image, system packages, dependency files, install, then your code.

### Good practice
Small base images, pinned versions, a non-root user, a `.dockerignore`, **never bake secrets into images**, one process per container. Use **Docker Compose** to run a multi-service stack locally (app + Postgres + Airflow).

Docker cannot run in the browser, so you will model layer caching and write a simple Dockerfile linter in Python.

## analogy
An image is a sealed lunchbox prepared from a recipe; containers are lunches served from it. Layers are the stacked compartments: if you change the bottom one, you must repack everything above it.

## realWorld
Every Airflow, Spark-on-Kubernetes and dbt deployment ships as an image, so "it works on my machine" becomes "it works in this image".

## takeaways
- Image = template of layers; container = running instance.
- Put rarely-changing steps first to maximise the build cache.
- Never put secrets in the image or Dockerfile.
- Pin versions and use a `.dockerignore`.

## example: Simulating the layer cache
```python
def build(dockerfile, changed_files, cache):
    rebuilt, invalid = [], False
    for instr, inputs in dockerfile:
        if invalid or any(f in changed_files for f in inputs) or instr not in cache:
            invalid = True
            rebuilt.append(instr)
        cache.add(instr)
    return rebuilt

good = [("FROM python", []), ("COPY requirements.txt", ["requirements.txt"]), ("RUN pip install", []), ("COPY . .", ["app.py", "job.py"])]
bad  = [("FROM python", []), ("COPY . .", ["app.py", "job.py", "requirements.txt"]), ("RUN pip install", [])]

cache = set()
build(good, set(), cache); build(bad, set(), cache)
print("good, code changed:", build(good, {"app.py"}, cache))
print("bad,  code changed:", build(bad, {"app.py"}, cache))
```
With the dependency install before the code copy, a code change rebuilds only the last layer. In the bad order the expensive `pip install` reruns every time.

## example: A tiny Dockerfile linter
```python
dockerfile = """
FROM python:latest
COPY . .
RUN pip install -r requirements.txt
ENV API_KEY=abc123
USER root
"""
def lint(text):
    issues = []
    lines = [l.strip() for l in text.strip().splitlines()]
    for l in lines:
        if l.startswith("FROM") and l.endswith(":latest"):
            issues.append("pin the base image version")
        if l.startswith("ENV") and any(w in l.upper() for w in ("KEY", "SECRET", "PASSWORD", "TOKEN")):
            issues.append("do not put secrets in ENV")
    idx = {l.split()[0]: i for i, l in enumerate(lines)}
    if lines.index("COPY . .") < next(i for i, l in enumerate(lines) if l.startswith("RUN pip")):
        issues.append("copy requirements before the code for caching")
    if "USER root" in lines or not any(l.startswith("USER") for l in lines):
        issues.append("run as a non-root user")
    return issues
for i in lint(dockerfile):
    print("-", i)
```
Real linters such as `hadolint` check dozens of rules like these.

## example: Environment config instead of baked secrets
```python
import os
os.environ["DB_URL"] = "postgresql://user@db:5432/app"   # in real life: docker run -e / secrets manager
print(os.environ.get("DB_URL"))
```
Configuration and secrets are injected when the container runs, never stored in the image.

## challenge: easy
Write `bad_from(lines)` returning the `FROM` lines that use the `:latest` tag or no tag at all. Set `bad = bad_from(lines)`.

### starter
```python
lines = ["FROM python:3.12-slim", "FROM node:latest", "FROM ubuntu", "RUN echo hi"]
def bad_from(lines):
    ...
```

### hint
For FROM lines, check `":" not in image or image.endswith(":latest")`.

### solution
```python
lines = ["FROM python:3.12-slim", "FROM node:latest", "FROM ubuntu", "RUN echo hi"]
def bad_from(lines):
    out = []
    for l in lines:
        if l.startswith("FROM"):
            image = l.split()[1]
            if ":" not in image or image.endswith(":latest"):
                out.append(l)
    return out
bad = bad_from(lines)
```

### check
```python
print(bad)
```

### explain
Unpinned images change under you, making builds irreproducible.

## challenge: medium
Given an ordered list of `(instruction, changed)` where `changed` says whether its inputs changed, compute how many layers are rebuilt: the first changed layer and all after it. Set `n_rebuilt`.

### starter
```python
layers = [("FROM", False), ("COPY req", False), ("RUN pip", False), ("COPY src", True), ("CMD", False)]
```

### hint
Find the first index with `changed=True`; rebuilt = `len(layers) - index`.

### solution
```python
layers = [("FROM", False), ("COPY req", False), ("RUN pip", False), ("COPY src", True), ("CMD", False)]
first = next((i for i, (_, c) in enumerate(layers) if c), len(layers))
n_rebuilt = len(layers) - first
```

### check
```python
print(n_rebuilt)
```

### explain
Everything after the first changed layer is invalidated, which is why source code comes late in the file.

## quiz
### Why copy `requirements.txt` before the source code?
- [ ] Alphabetical order
- [x] So the slow dependency install layer is cached when only code changes
- [ ] Docker requires it
- [ ] To reduce image size only
> Layers above the change are reused.

### Where should passwords go?
- [ ] ENV in the Dockerfile
- [x] Injected at runtime (env vars, secrets manager)
- [ ] COPY'd into the image
- [ ] Comments
> Image layers are readable by anyone who can pull the image.

## mistake: Running as root
A compromised process then has root in the container. Add `USER app`.

## mistake: Giant images
Using full OS images and leaving build caches bloats pulls. Use slim bases and multi-stage builds.

## study
- Containerise one of your Python scripts and run it with `docker run`.
- Write a `docker-compose.yml` with your script and a Postgres service.

## resources
- [Docker: get started](https://docs.docker.com/get-started/) — official
- [Dockerfile best practices](https://docs.docker.com/build/building/best-practices/) — official
