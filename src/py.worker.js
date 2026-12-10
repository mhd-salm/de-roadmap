// Python (Pyodide) runs here, in a Web Worker, so the page never freezes.
import { CSV_FILES } from './sample_data.js';

export const PYODIDE_VERSION = '314.0.8';
const INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

const HELPER = `
import ast, contextlib, inspect, io, linecache, traceback, sys

_lab_ns = {'__name__': '__main__'}

def _format_error(e, code):
    frames = [f for f in traceback.extract_tb(e.__traceback__) if f.filename == '<cell>']
    lines = []
    if frames:
        lines.append('Traceback (most recent call last):')
        for f in frames:
            where = f'  line {f.lineno}' + ('' if f.name == '<module>' else f', in {f.name}')
            lines.append(where)
            if f.line:
                lines.append('    ' + f.line.strip())
    lines.append(''.join(traceback.format_exception_only(type(e), e)).strip())
    return '\\n'.join(lines)

async def _run_cell(code, ns):
    """Run code like a notebook cell: capture output, show the value of a last bare expression,
    and allow top-level await (for asyncio examples)."""
    linecache.cache['<cell>'] = (len(code), None, code.splitlines(True), '<cell>')
    buf = io.StringIO()
    result_text = result_html = error = None
    flags = ast.PyCF_ALLOW_TOP_LEVEL_AWAIT
    with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
        try:
            tree = ast.parse(code, '<cell>', 'exec')
            last = None
            if tree.body and isinstance(tree.body[-1], ast.Expr):
                last = ast.Expression(tree.body.pop().value)
            r = eval(compile(tree, '<cell>', 'exec', flags=flags), ns)
            if inspect.iscoroutine(r):
                await r
            if last is not None:
                val = eval(compile(last, '<cell>', 'eval', flags=flags), ns)
                if inspect.iscoroutine(val):
                    val = await val
                if val is not None:
                    result_text = repr(val)
                    if hasattr(val, '_repr_html_'):
                        try:
                            result_html = val._repr_html_()
                        except Exception:
                            pass
        except BaseException as e:
            error = _format_error(e, code)
    return {'stdout': buf.getvalue(), 'text': result_text, 'html': result_html, 'error': error}

async def _run_isolated(code, check):
    ns = {'__name__': '__main__'}
    first = await _run_cell(code, ns)
    if first['error'] or not check:
        first['check'] = None
        return first
    second = await _run_cell(check, ns)
    first['check'] = second['stdout'] + (second['text'] + '\\n' if second['text'] else '')
    if second['error']:
        first['error'] = 'Your code ran, but the checker failed:\\n' + second['error']
    return first

def _lab_reset():
    _lab_ns.clear()
    _lab_ns['__name__'] = '__main__'
`;

let pyodide = null;
let ready = null;

function init() {
  if (!ready) {
    ready = (async () => {
      post({ status: 'Downloading Python…' });
      const { loadPyodide } = await import(/* @vite-ignore */ `${INDEX_URL}pyodide.mjs`);
      pyodide = await loadPyodide({ indexURL: INDEX_URL });
      pyodide.FS.mkdirTree('/data');
      for (const [name, csv] of Object.entries(CSV_FILES)) pyodide.FS.writeFile(`/data/${name}.csv`, csv);
      pyodide.runPython(HELPER);
      post({ status: 'ready' });
    })();
  }
  return ready;
}

function post(msg) {
  self.postMessage(msg);
}

async function loadImports(code) {
  // zoneinfo needs the time zone database, which Pyodide ships as a separate package.
  if (/\bzoneinfo\b/.test(code)) await pyodide.loadPackage('tzdata', { messageCallback: () => {}, errorCallback: () => {} });
  // pandas 3 uses pyarrow when it is installed. If pyarrow arrives *after* pandas was imported,
  // Parquet I/O breaks, so the first time pandas is needed we load both together.
  if (/\b(pandas|pyarrow|parquet)\b/.test(code) && !pyodide.loadedPackages.pyarrow && !self.__pandasImported) {
    post({ status: 'Loading pandas + pyarrow…' });
    await pyodide.loadPackage(['pandas', 'pyarrow'], { messageCallback: () => {}, errorCallback: () => {} });
  }
  if (/\bpandas\b/.test(code)) self.__pandasImported = true;
  await pyodide.loadPackagesFromImports(code, {
    messageCallback: (m) => { if (/^Loading /.test(m)) post({ status: m.replace(/,? ?(from|in) .*$/, '…') }); },
    errorCallback: () => {},
  });
}

function toJs(proxy) {
  const obj = proxy.toJs({ dict_converter: Object.fromEntries });
  proxy.destroy();
  return obj;
}

const ops = {
  init: async () => { await init(); return true; },
  async lab(code) {
    await init();
    await loadImports(code);
    const res = toJs(await pyodide.globals.get('_run_cell')(code, pyodide.globals.get('_lab_ns')));
    post({ status: 'ready' });
    return res;
  },
  async isolated(code, check) {
    await init();
    await loadImports(code + '\n' + (check || ''));
    const res = toJs(await pyodide.globals.get('_run_isolated')(code, check || null));
    post({ status: 'ready' });
    return res;
  },
  async reset() {
    await init();
    pyodide.runPython('_lab_reset()');
    return true;
  },
};

self.onmessage = async ({ data: { id, op, args } }) => {
  try {
    self.postMessage({ id, result: await ops[op](...args) });
  } catch (e) {
    self.postMessage({ id, error: { message: String(e.message || e) } });
  }
};
