// How code in topic cards is run and checked, for each language.
import { compareResults } from './db.js';
import { dbc } from './dbclient.js';
import { pyc } from './pyclient.js';
import { renderTable, el } from './ui.js';
import { renderPyResult } from './pylab.js';

export function sqlEngine(lab) {
  return {
    lang: 'sql',
    exampleNote: 'Every example runs against the sample shop database. "Run here" uses a private copy of it, so nothing you run here changes your Lab data. "Open in Lab" copies the query to the side panel, where you can change it.',
    practiceNote: 'Write a query that answers each task. "Check" runs your query and the model answer on fresh copies of the shop database and compares the results. Column names don\'t need to match, but the values and number of columns do.',
    async runExample(code) {
      return renderTable(await dbc.isolated(code), 50);
    },
    async check(code, c, cache, i) {
      if (!cache[i]) cache[i] = await dbc.isolated(c.solution, c.check);
      const got = await dbc.isolated(code, c.check);
      const res = compareResults(got, cache[i], !!c.ordered);
      const node = el('div', {},
        c.check ? el('div', { class: 'muted small' }, 'Result of the check query run after your SQL:') : null,
        renderTable(got, 30));
      return { ok: res.ok, message: res.message, el: node };
    },
    openInLab: (code, opts) => lab.load(code, opts),
  };
}

const norm = (s) => (s || '').replace(/\r/g, '').split('\n').map((l) => l.trimEnd()).join('\n').trim();

export function pyEngine(pylab) {
  return {
    lang: 'python',
    exampleNote: '"Run here" runs the example in a fresh, private Python session. "Open in Lab" copies it to the Python Lab, where you can change it and keep your variables. The first run downloads Python (about 10 MB), and pandas takes a few more seconds the first time.',
    practiceNote: 'Write code that solves each task. "Check" runs your code and the model answer in fresh Python sessions, then runs the same checker code after each and compares the output. Variable and function names given in the task must match.',
    async runExample(code) {
      return renderPyResult(await pyc.isolated(code));
    },
    async check(code, c, cache, i) {
      if (!cache[i]) cache[i] = await pyc.isolated(c.solution, c.check);
      const got = await pyc.isolated(code, c.check);
      const expected = cache[i];
      const out = (r) => norm(c.check ? r.check : (r.stdout || '') + (r.text ? '\n' + r.text : ''));
      const node = el('div', {}, renderPyResult(c.check ? { stdout: got.check, error: got.error } : got));
      if (got.error) return { ok: false, message: 'Your code raised an error (see below).', el: node };
      if (out(got) === out(expected)) return { ok: true, message: 'Correct! Your output matches the expected output.', el: node };
      node.append(el('details', { class: 'expected' }, el('summary', {}, 'Show the expected output'), el('pre', { class: 'py-out' }, out(expected))));
      return { ok: false, message: c.check ? 'The checker got a different result from your code.' : 'Your output is different from the expected output.', el: node };
    },
    openInLab: (code, opts) => pylab.load(code, opts),
  };
}
