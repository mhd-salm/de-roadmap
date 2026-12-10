import { pyc } from './pyclient.js';
import { createEditor } from './editor.js';
import { el, store, toast } from './ui.js';
import { CSV_FILES } from './sample_data.js';

const STARTER = `# Welcome to the Python Lab! Real Python 3 runs in your browser.
# Ctrl+Enter runs the code. Variables are kept between runs (like a notebook)
# until you press Restart. The value of the last line is shown automatically.

import pandas as pd

orders = pd.read_csv("/data/orders.csv", parse_dates=["order_date"])
orders["status"].value_counts()`;

/** Render the result of a Python run (stdout, last value, error). */
export function renderPyResult(res) {
  const box = el('div', { class: 'py-result' });
  if (res.stdout) box.append(el('pre', { class: 'py-out' }, res.stdout));
  if (res.html) {
    const wrap = el('div', { class: 'py-html' });
    wrap.innerHTML = res.html; // pandas' own HTML table for DataFrames
    wrap.querySelectorAll('script, style').forEach((n) => n.remove());
    box.append(wrap);
  } else if (res.text) box.append(el('pre', { class: 'py-val' }, res.text));
  if (res.error) box.append(el('pre', { class: 'py-err' }, res.error));
  if (!res.stdout && !res.text && !res.html && !res.error) box.append(el('div', { class: 'res-ok' }, '✓ Ran successfully (no output).'));
  return box;
}

export function initPyLab(root) {
  const status = el('span', { class: 'lab-status' }, 'not loaded');
  const output = el('div', { class: 'py-console' }, el('div', { class: 'muted pad' }, 'Output appears here. The first run downloads Python (about 10 MB, then it is cached).'));
  const editorHost = el('div', { class: 'lab-editor' });
  let running = false;

  pyc.onStatus((s) => {
    status.textContent = s === 'ready' ? 'ready' : s;
    status.className = 'lab-status ' + (s === 'ready' ? 'ok' : s === 'not loaded' || s === 'stopped' ? '' : 'busy');
  });

  const files = el('details', { class: 'py-files' },
    el('summary', {}, '📁 Sample data files'),
    el('div', { class: 'small muted' }, 'The same shop data as the SQL lessons, ready to load with pandas or the csv module:'),
    el('ul', {}, Object.keys(CSV_FILES).map((n) => el('li', {},
      el('code', {}, `/data/${n}.csv`), ' ',
      el('a', { href: '#', onclick: (e) => { e.preventDefault(); editor.set(`import pandas as pd\n\ndf = pd.read_csv("/data/${n}.csv")\ndf.head()`); editor.focus(); } }, 'load')))));

  root.append(
    el('div', { class: 'lab-head' },
      el('div', { class: 'lab-title' }, '🐍 Python Lab', status),
      el('div', { class: 'small muted', style: 'margin-top:4px' }, 'Python 3.14 + pandas, NumPy, polars, DuckDB, SQLAlchemy, pyarrow (loaded automatically when you import them)'),
    ),
    editorHost,
    el('div', { class: 'lab-actions' },
      el('button', { class: 'primary', onclick: () => run() }, '▶ Run'),
      el('button', { title: 'Stop a program that is stuck (for example an endless loop)', onclick: () => { pyc.stop(); running = false; toast('Python stopped and restarted.'); } }, '■ Stop'),
      el('button', { title: 'Forget all variables and imports', onclick: async () => { await pyc.reset(); output.innerHTML = ''; output.append(el('div', { class: 'muted pad' }, 'Session restarted: all variables were cleared.')); } }, '↺ Restart'),
      el('button', { onclick: () => { output.innerHTML = ''; } }, 'Clear output'),
      el('span', { class: 'muted small' }, 'Ctrl+Enter to run'),
    ),
    files,
    el('div', { class: 'lab-panes' }, output),
  );

  const editor = createEditor(editorHost, store.get('pySql', STARTER), { onRun: () => run(), minHeight: '170px', language: 'python' });
  let saveTimer;
  editor.view.dom.addEventListener('keyup', () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.set('pySql', editor.get()), 400);
  });

  async function run(codeArg) {
    const code = (codeArg ?? editor.get());
    if (!code.trim() || running) return;
    running = true;
    if (output.querySelector('.muted.pad')) output.innerHTML = '';
    const entry = el('div', { class: 'py-entry' },
      el('pre', { class: 'py-in' }, code.length > 400 ? code.slice(0, 400) + '\n…' : code),
      el('div', { class: 'muted small pad-x' }, 'Running…'));
    output.prepend(entry);
    const t0 = performance.now();
    try {
      const res = await pyc.lab(code);
      entry.lastChild.remove();
      entry.append(el('div', { class: 'muted small' }, `${res.error ? '✗' : '✓'} ${(performance.now() - t0).toFixed(0)} ms`), renderPyResult(res));
    } catch (e) {
      entry.lastChild.remove();
      entry.append(el('pre', { class: 'py-err' }, e.message));
    } finally {
      running = false;
    }
  }

  return {
    async load(code, { runNow = true } = {}) {
      editor.set(code);
      store.set('pySql', code);
      if (runNow) await run(code);
      else editor.focus();
    },
  };
}
