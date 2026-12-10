id: py-modules
order: 10
title: Modules, Packages, venv & pip
level: intermediate
icon: 📦
prereqs: py-files
keywords: import module package __init__ __name__ __main__ venv virtual environment pip requirements.txt pyproject uv dependency pinning
summary: Split code into modules and packages, isolate each project in a virtual environment, and manage dependencies.

## explain
### Modules and imports
Any `.py` file is a **module**. A folder of modules (traditionally with an `__init__.py`) is a **package**.
```python
import math                     # use as math.sqrt(2)
from statistics import mean     # use as mean([...])
import pandas as pd             # alias by convention
from pipeline.transform import clean_orders
```
Avoid `from module import *`: it hides where names come from and can overwrite your own names.

Python searches for modules in the script's folder, then the folders in `sys.path` (the standard library and installed packages).

### `if __name__ == "__main__":`
When a file is **run directly**, its `__name__` is `"__main__"`; when it is **imported**, `__name__` is the module name. Put "run the script" code under this guard so importing the module (for tests or reuse) does not trigger it.
```python
def main():
    ...

if __name__ == "__main__":
    main()
```

### A typical project layout
```
orders-pipeline/
├── pyproject.toml        # project metadata + dependencies
├── README.md
├── src/orders_pipeline/
│   ├── __init__.py
│   ├── extract.py
│   ├── transform.py
│   └── load.py
└── tests/
    └── test_transform.py
```

### Virtual environments
Each project needs its own isolated set of packages, otherwise project A's pandas version breaks project B.
```bash
python -m venv .venv                 # create
source .venv/bin/activate            # Linux/macOS  (Windows: .venv\Scripts\activate)
python -m pip install pandas==3.0.2  # install into this environment only
python -m pip freeze > requirements.txt
python -m pip install -r requirements.txt   # recreate it elsewhere
deactivate
```
Never commit `.venv` to Git; commit the dependency list instead.

### Dependency management
- **requirements.txt**: simple list of pinned packages (`pandas==3.0.2`).
- **pyproject.toml**: the modern standard for project metadata and dependencies.
- **uv** (fast, all-in-one: `uv init`, `uv add pandas`, `uv run`), **Poetry** and **pip-tools** manage environments and lock files so every machine installs exactly the same versions.

Pin versions for applications and pipelines so a new library release cannot break production overnight.

### In this Lab
The browser Lab uses Pyodide. Packages such as pandas, NumPy, polars, DuckDB, SQLAlchemy and pyarrow are **loaded automatically when you import them**. `pip` and virtual environments are for your own computer.

## analogy
A virtual environment is a separate toolbox per job. Your plumbing toolbox and your electrical toolbox do not get mixed up, and lending one out does not empty the other.

## realWorld
Every real pipeline repository has a dependency file, a virtual environment (or a Docker image), and code split into modules (`extract.py`, `transform.py`, `load.py`). Airflow DAGs import your pipeline package; CI installs pinned dependencies before running tests.

## takeaways
- A `.py` file is a module; import what you need explicitly.
- Guard script entry points with `if __name__ == "__main__":`.
- One virtual environment per project; never install project packages globally.
- Pin dependency versions and commit the dependency file, not the environment.
- `python -m pip` makes sure you use the pip of the active Python.

## example: Importing from the standard library
```python
import math
import statistics as stats
from datetime import date

print(math.sqrt(16), math.ceil(4.1), math.floor(4.9))
print(stats.mean([24.99, 89.5, 39.0]), stats.median([1, 3, 2, 10]))
print(date(2024, 7, 4).isoformat())
```
The standard library ships with Python: no installation needed.

## example: What __name__ is
```python
import math
print(__name__)
print(math.__name__)
```
Code you run directly is the `"__main__"` module, which is why the `if __name__ == "__main__":` guard works.

## example: Creating and importing your own module
```python
import sys, importlib
from pathlib import Path

pkg = Path("/tmp/mylib")
pkg.mkdir(exist_ok=True)
(pkg / "cleaning.py").write_text(
    'def clean_email(e):\n'
    '    return e.strip().lower() or None\n'
    '\n'
    'if __name__ == "__main__":\n'
    '    print("running cleaning.py directly")\n',
    encoding="utf-8",
)
if str(pkg) not in sys.path:
    sys.path.insert(0, str(pkg))
importlib.invalidate_caches()

import cleaning
print(cleaning.clean_email("  Bob@Example.COM "))
print(cleaning.clean_email("   "))
print(cleaning.__name__)
```
We write a module file, add its folder to `sys.path`, and import it. The guarded `print` does **not** run on import, because `__name__` is `"cleaning"`, not `"__main__"`.

## example: Where modules come from
```python
import sys
import json
print(sys.version.split()[0])
print(json.__file__)
for p in sys.path[:4]:
    print(p)
```
Every module object knows the file it came from (`__file__`). `sys.path` is the list of folders Python searches when you import; installed third-party packages live in a `site-packages` folder inside your environment.

## challenge: easy
Import the `statistics` module **with the alias** `st`, and set `middle` to the median of `[24.99, 89.50, 39.00, 279.99, 32.00]` using it.

### hint
`import statistics as st`, then `st.median([...])`.

### solution
```python
import statistics as st
middle = st.median([24.99, 89.50, 39.00, 279.99, 32.00])
```

### check
```python
print(middle, st.__name__)
```

### explain
The median of five numbers is the third one after sorting: 39.0.

## challenge: medium
Write a module file `/tmp/mylib2/pricing.py` (create the folder) containing a function `with_tax(amount, rate=0.2)` that returns `round(amount * (1 + rate), 2)`. Then import it and set `result = pricing.with_tax(100)`.

### starter
```python
import sys, importlib
from pathlib import Path

folder = Path("/tmp/mylib2")
folder.mkdir(exist_ok=True)
```

### hint
Use `(folder / "pricing.py").write_text("def with_tax(amount, rate=0.2):\n    return round(amount * (1 + rate), 2)\n")`, add the folder to `sys.path`, call `importlib.invalidate_caches()`, then `import pricing`.

### solution
```python
import sys, importlib
from pathlib import Path

folder = Path("/tmp/mylib2")
folder.mkdir(exist_ok=True)
(folder / "pricing.py").write_text("def with_tax(amount, rate=0.2):\n    return round(amount * (1 + rate), 2)\n", encoding="utf-8")
if str(folder) not in sys.path:
    sys.path.insert(0, str(folder))
importlib.invalidate_caches()
import pricing
result = pricing.with_tax(100)
```

### check
```python
print(result, pricing.with_tax(50, rate=0.1))
```

### explain
In a real project you would not write files from code; you would create `pricing.py` in your editor. The mechanics of the import are the same.

## quiz
### What is `__name__` inside a file you run directly?
- [ ] The file name
- [x] `"__main__"`
- [ ] `None`
- [ ] `"main"`
> When imported, it is the module's name instead.

### Why use a virtual environment?
- [ ] It makes Python faster
- [x] It isolates each project's packages and versions
- [ ] It is required to run scripts
- [ ] It encrypts your code
> Different projects can need different, incompatible versions of the same library.

### What should you commit to Git?
- [ ] The `.venv` folder
- [x] `pyproject.toml` / `requirements.txt` with pinned versions
- [ ] Your installed site-packages
- [ ] Nothing about dependencies
> The dependency file lets anyone recreate the environment.

### Why is `from pandas import *` discouraged?
- [ ] It is slower
- [ ] It does not work
- [x] It hides where names come from and can overwrite your own names
- [ ] It imports nothing
> Explicit imports make code readable and prevent name clashes.

## mistake: Installing into the wrong Python
Running `pip install` can target a different Python than the one you use. Use `python -m pip install ...` inside the activated environment.

## mistake: Naming your file like a library
A file called `pandas.py` or `json.py` in your project shadows the real library, giving confusing errors such as "module has no attribute read_csv". Rename it.

## mistake: Unpinned dependencies in production
Without pinned versions, a new major release (for example pandas 3.0's string and copy-on-write changes) can break a pipeline that worked yesterday.

## study
- On your computer, create a project folder with a virtual environment and install pandas into it.
- Split one of your scripts into `extract.py`, `transform.py` and `main.py` and import between them.
- Try `uv` on a fresh project and compare it with venv + pip.

## resources
- [Modules](https://docs.python.org/3/tutorial/modules.html) — official tutorial
- [Virtual Environments and Packages](https://docs.python.org/3/tutorial/venv.html) — official tutorial
- [Python Packaging User Guide](https://packaging.python.org/en/latest/) — pyproject.toml and packaging
- [uv docs](https://docs.astral.sh/uv/) — fast project and dependency manager
