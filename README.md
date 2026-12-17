# Data Engineer Roadmap

An interactive, zoomable roadmap for becoming a data engineer (and then a cloud engineer). It includes full
lesson pages for SQL (with real PostgreSQL in the browser) and Python (with real Python, pandas, NumPy,
DuckDB, Polars and more in the browser).

## Run it
```powershell
cd sql-roadmap
npm install      # first time only
npm run dev
```
Then open http://localhost:5173

## Pages
| Address | What it is |
|---|---|
| `#/` | **Home:** the whole data engineering roadmap as 16 stages. Zoom in to see the topics and libraries inside each stage, and the checkpoint projects between stages. Zoom in further for "why it matters". |
| `#/sql` | **SQL & PostgreSQL:** 33 in-depth lessons (now including recursive CTEs, LATERAL, GROUPING SETS/FILTER, MERGE/upserts, gaps-and-islands/sessions and query tuning) plus the Postgres Lab |
| `#/python` | **Python for Data:** 27 in-depth lessons (basics → pandas, DuckDB/Polars, APIs, testing, ETL, concurrency, production, typed models, pytest for data, retries/logging, packaging/config) plus the Python Lab |
| `#/stage/<id>` | One page per other stage (modeling, databases, storage, pipelines, orchestration, big data, streaming, warehouses, DevOps, cloud, governance, career, cloud engineer). Each has its subtopics, a guide panel with the stage project, and a Lab tab (Python or Postgres). All 110 topics across these stages have hands-on lessons with runnable examples, auto-checked practice and quizzes. |

Add `?topic=<id>` to jump straight to a topic, for example `#/python?topic=pandas-clean`.

The **☰ button** in the top bar opens a sidebar with the whole roadmap, your progress per stage, and every topic and library.

## How to use it
- **Canvas:** drag empty space to pan, scroll to zoom, drag boxes to move them. Each page saves its own layout.
- **Click a box:** a detailed card opens on the canvas. Drag it by its header, resize it from the bottom-right corner.
  Its tabs are Learn, Examples, Practice (checked automatically), Quiz, Mistakes, How to study and Notes.
- **Side panel:** the Postgres Lab on the SQL page, the Python Lab on the Python page, and a stage guide on the other stages.
  The Python Lab downloads Python the first time (it is then cached by the browser), and loads libraries when you import them.
- `/` focuses the search for the current page.

## Editing the content
- SQL lessons: `src/content/*.md`. Python lessons: `src/content/python/*.md` (the format is described at the top of `src/parse.js`).
- Stage lessons: `src/content/stages/<stage-id>/<topic-id>.md` (same format; the id must match a topic in `src/tracks.js`; `src/stagelabs.js` says whether a stage uses the SQL or Python Lab).
- Stages, subtopics and resources for the roadmap: `src/tracks.js`.

After editing, run the checks:
```powershell
npm run verify
```
```powershell
$env:PYTHON = "path\to\python.exe"; npm run verify:py
```
`verify` (optionally with a name filter such as `verify modeling`) runs every SQL example and challenge solution against the sample database. `verify:py` runs every Python
example and solution with a local Python. Use Python 3.12+ with the same library versions as the browser
(pandas 3.0.2, numpy, duckdb 1.5.1, polars 1.33.1, pyarrow 22, sqlalchemy, pydantic, tzdata).
