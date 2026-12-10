import { SCHEMA_SUMMARY } from './seed.js';
import { dbc } from './dbclient.js';
import { createEditor } from './editor.js';
import { el, store, renderTable, toast, dialog } from './ui.js';

const DEFAULT_DBS = [
  { name: 'shop', sample: true },
  { name: 'playground', sample: false },
];

const STARTER = `-- Welcome to the Postgres Lab! This is real PostgreSQL running in your browser.
-- Press Ctrl+Enter (or the Run button) to execute.

SELECT first_name, last_name, city, country
FROM customers
ORDER BY signup_date
LIMIT 5;`;

export function initLab(root) {
  let dbs = store.get('dbs', DEFAULT_DBS);
  let current = store.get('currentDb', 'shop');
  if (!dbs.find((d) => d.name === current)) current = dbs[0]?.name;
  let db = false; // true once the worker has the current database open
  let opening = null;
  let history = store.get('history', []);

  // ---------- layout ----------
  const select = el('select', { class: 'db-select', title: 'Current database' });
  const status = el('span', { class: 'lab-status' }, 'starting…');
  const schemaBox = el('div', { class: 'schema-list' });
  const resultsBox = el('div', { class: 'results' }, el('div', { class: 'muted pad' }, 'Results will appear here.'));
  const historyBox = el('div', { class: 'history-list' });
  const editorHost = el('div', { class: 'lab-editor' });

  const tabsBar = el('div', { class: 'lab-tabs' });
  const panes = { results: resultsBox, schema: el('div', {}, schemaBox), history: historyBox };
  let activeTab = 'results';
  function showTab(name) {
    activeTab = name;
    for (const [k, p] of Object.entries(panes)) p.style.display = k === name ? '' : 'none';
    tabsBar.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    if (name === 'schema') refreshSchema();
    if (name === 'history') renderHistory();
  }
  for (const [k, label] of [['results', 'Results'], ['schema', 'Tables'], ['history', 'History']]) {
    tabsBar.append(el('button', { 'data-tab': k, onclick: () => showTab(k) }, label));
  }

  root.append(
    el('div', { class: 'lab-head' },
      el('div', { class: 'lab-title' }, '🐘 Postgres Lab', status),
      el('div', { class: 'lab-dbbar' },
        el('label', {}, 'Database'), select,
        el('button', { title: 'Create a new database', onclick: createDb }, '+ New'),
        el('button', { title: 'Delete everything in this database and start again', onclick: resetDb }, '↺ Reset'),
        el('button', { class: 'danger-ghost', title: 'Delete this database', onclick: deleteDb }, '🗑'),
      ),
    ),
    editorHost,
    el('div', { class: 'lab-actions' },
      el('button', { class: 'primary', onclick: () => run() }, '▶ Run'),
      el('span', { class: 'muted small' }, 'Ctrl+Enter to run · runs every statement in the editor'),
      el('span', { class: 'spacer' }),
      el('button', { title: 'Show the sample schema', onclick: () => { editor.set(`/* Sample "shop" schema\n${SCHEMA_SUMMARY}\n*/\nSELECT * FROM customers;`); } }, 'Schema cheat sheet'),
      el('button', { onclick: () => { editor.set(''); editor.focus(); } }, 'Clear'),
    ),
    tabsBar,
    el('div', { class: 'lab-panes' }, resultsBox, panes.schema, historyBox),
  );
  showTab('results');

  const editor = createEditor(editorHost, store.get('labSql', STARTER), { onRun: () => run(), minHeight: '160px' });
  let saveTimer;
  editor.view.dom.addEventListener('keyup', () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.set('labSql', editor.get()), 400);
  });

  function renderSelect() {
    select.innerHTML = '';
    for (const d of dbs) select.append(el('option', { value: d.name, selected: d.name === current ? true : null }, d.name + (d.sample ? '  (sample data)' : '')));
  }
  select.addEventListener('change', () => switchDb(select.value));

  // ---------- database lifecycle ----------
  async function open(name) {
    status.textContent = 'loading…';
    status.className = 'lab-status busy';
    const meta = dbs.find((d) => d.name === name);
    const inited = store.get('inited', {});
    await dbc.open(name, !inited[name] && !!meta?.sample);
    if (!inited[name]) {
      inited[name] = true;
      store.set('inited', inited);
    }
    status.textContent = 'connected';
    status.className = 'lab-status ok';
    return true;
  }

  async function switchDb(name) {
    if (opening) await opening.catch(() => {});
    opening = (async () => {
      await dbc.close().catch(() => {});
      db = false;
      current = name;
      store.set('currentDb', name);
      renderSelect();
      db = await open(name);
      if (activeTab === 'schema') refreshSchema();
    })();
    try {
      await opening;
    } catch (e) {
      status.textContent = 'error';
      status.className = 'lab-status err';
      toast('Could not open database: ' + e.message, 'error');
    } finally {
      opening = null;
    }
  }

  async function wipe(name) {
    const inited = store.get('inited', {});
    delete inited[name];
    store.set('inited', inited);
    for (const n of [`/pglite/sqlmap-${name}`, `sqlmap-${name}`]) {
      await new Promise((res) => {
        const req = indexedDB.deleteDatabase(n);
        req.onsuccess = req.onerror = req.onblocked = () => res();
      });
    }
  }

  async function createDb() {
    const v = await dialog({
      title: 'Create a new database',
      body: 'Each database is saved in your browser and survives page reloads.',
      fields: [
        { name: 'name', label: 'Name (lowercase letters, numbers, _)', placeholder: 'my_school' },
        { name: 'sample', label: 'Start with the sample shop data', type: 'checkbox', value: false },
      ],
      okText: 'Create',
    });
    if (!v) return;
    if (!/^[a-z][a-z0-9_]{0,30}$/.test(v.name)) return toast('Use lowercase letters, digits and _ (start with a letter).', 'error');
    if (dbs.find((d) => d.name === v.name)) return toast('A database with that name already exists.', 'error');
    await wipe(v.name);
    dbs.push({ name: v.name, sample: v.sample });
    store.set('dbs', dbs);
    await switchDb(v.name);
    toast(`Database "${v.name}" created.`, 'success');
  }

  async function resetDb() {
    const meta = dbs.find((d) => d.name === current);
    const ok = await dialog({
      title: `Reset "${current}"?`,
      body: meta?.sample
        ? 'All tables and changes are deleted and the original sample shop data is loaded again. This cannot be undone.'
        : 'All tables and data in this database are deleted, leaving it empty. This cannot be undone.',
      okText: 'Reset',
      danger: true,
    });
    if (!ok) return;
    await dbc.close().catch(() => {});
    db = false;
    await wipe(current);
    await switchDb(current);
    toast(`"${current}" was reset.`, 'success');
  }

  async function deleteDb() {
    if (dbs.length <= 1) return toast('You need at least one database.', 'error');
    const ok = await dialog({ title: `Delete "${current}"?`, body: 'The database and all its data are permanently deleted.', okText: 'Delete', danger: true });
    if (!ok) return;
    const name = current;
    await dbc.close().catch(() => {});
    db = false;
    await wipe(name);
    dbs = dbs.filter((d) => d.name !== name);
    store.set('dbs', dbs);
    await switchDb(dbs[0].name);
    toast(`"${name}" deleted.`, 'success');
  }

  // ---------- running queries ----------
  async function run(sqlText) {
    const text = (sqlText ?? editor.get()).trim();
    if (!text) return;
    if (opening) await opening.catch(() => {});
    if (!db) return toast('Database is not ready yet.', 'error');
    showTab('results');
    resultsBox.innerHTML = '';
    resultsBox.append(el('div', { class: 'muted pad' }, 'Running…'));
    try {
      const { sets, ms } = await dbc.exec(text);
      resultsBox.innerHTML = '';
      const withCols = sets.filter((s) => s.fields.length);
      const shown = withCols.length ? withCols : sets.slice(-1);
      resultsBox.append(el('div', { class: 'res-meta' }, `✓ ${sets.length} statement${sets.length === 1 ? '' : 's'} executed in ${ms.toFixed(1)} ms on "${current}"`));
      shown.forEach((s, i) => {
        if (shown.length > 1) resultsBox.append(el('div', { class: 'res-label' }, `Result ${i + 1} of ${shown.length}`));
        resultsBox.append(renderTable(s));
      });
      addHistory(text, true);
      if (/\b(create|drop|alter)\b/i.test(text)) refreshSchemaSoon();
    } catch (e) {
      // If the error happened inside BEGIN … the transaction is now aborted; end it so the Lab stays usable.
      await dbc.rollback();
      resultsBox.innerHTML = '';
      resultsBox.append(renderError(e, text));
      addHistory(text, false);
    }
  }

  function renderError(e, text) {
    const box = el('div', { class: 'res-error' }, el('div', { class: 'err-title' }, '✗ ERROR: ' + e.message));
    if (e.position) {
      const pos = Number(e.position) - 1;
      const before = text.slice(0, pos);
      const line = before.split('\n').length;
      const col = pos - before.lastIndexOf('\n');
      box.append(el('div', {}, `at line ${line}, column ${col}`));
    }
    if (e.detail) box.append(el('div', {}, 'Detail: ' + e.detail));
    if (e.hint) box.append(el('div', {}, 'Hint: ' + e.hint));
    if (e.code) box.append(el('div', { class: 'muted small' }, 'SQLSTATE ' + e.code));
    box.append(el('div', { class: 'muted small' }, 'Nothing from this run was saved: statements run together count as one transaction, so an error undoes all of them (unless the run contained its own COMMIT before the error).'));
    return box;
  }

  function addHistory(sqlText, ok) {
    history = [{ sql: sqlText, ok, db: current, at: Date.now() }, ...history.filter((h) => h.sql !== sqlText)].slice(0, 60);
    store.set('history', history);
  }

  function renderHistory() {
    historyBox.innerHTML = '';
    if (!history.length) return historyBox.append(el('div', { class: 'muted pad' }, 'No queries yet.'));
    historyBox.append(el('div', { class: 'pad-x' }, el('button', { class: 'small', onclick: () => { history = []; store.set('history', []); renderHistory(); } }, 'Clear history')));
    for (const h of history) {
      historyBox.append(
        el('div', { class: 'history-item ' + (h.ok ? 'ok' : 'bad'), title: 'Click to load into the editor', onclick: () => { editor.set(h.sql); editor.focus(); } },
          el('div', { class: 'h-meta' }, (h.ok ? '✓ ' : '✗ ') + h.db + ' · ' + new Date(h.at).toLocaleString()),
          el('pre', {}, h.sql.length > 300 ? h.sql.slice(0, 300) + '…' : h.sql)),
      );
    }
  }

  let schemaTimer;
  function refreshSchemaSoon() {
    clearTimeout(schemaTimer);
    schemaTimer = setTimeout(() => { if (activeTab === 'schema') refreshSchema(); }, 100);
  }

  async function refreshSchema() {
    if (opening) await opening.catch(() => {});
    if (!db) return;
    try {
      const rows = await dbc.query(`
        SELECT c.table_name, t.table_type, c.column_name, c.data_type, c.is_nullable
        FROM information_schema.columns c
        JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
        WHERE c.table_schema = 'public'
        ORDER BY c.table_name, c.ordinal_position`);
      const mvRows = await dbc.query(`SELECT matviewname AS name FROM pg_matviews WHERE schemaname = 'public' ORDER BY 1`);
      schemaBox.innerHTML = '';
      const groups = {};
      for (const row of rows) (groups[row.table_name] ||= { type: row.table_type, cols: [] }).cols.push(row);
      if (!Object.keys(groups).length && !mvRows.length) {
        schemaBox.append(el('div', { class: 'muted pad' }, 'No tables yet. Try:  CREATE TABLE students (id SERIAL PRIMARY KEY, name TEXT);'));
        return;
      }
      for (const [name, g] of Object.entries(groups)) {
        const details = el('details', { open: true },
          el('summary', {},
            el('span', { class: 'tname' }, (g.type === 'VIEW' ? '👁 ' : '▦ ') + name),
            el('button', { class: 'small', onclick: (e) => { e.preventDefault(); run(`SELECT * FROM ${name} LIMIT 100;`); } }, 'Preview')),
          el('ul', {}, g.cols.map((c) => el('li', {}, el('span', {}, c.column_name), el('span', { class: 'ctype' }, c.data_type + (c.is_nullable === 'NO' ? ' · not null' : ''))))),
        );
        schemaBox.append(details);
      }
      for (const m of mvRows) {
        schemaBox.append(el('details', {}, el('summary', {}, el('span', { class: 'tname' }, '◈ ' + m.name + ' (materialized view)'),
          el('button', { class: 'small', onclick: (e) => { e.preventDefault(); run(`SELECT * FROM ${m.name} LIMIT 100;`); } }, 'Preview'))));
      }
    } catch (e) {
      schemaBox.innerHTML = '';
      schemaBox.append(el('div', { class: 'res-error' }, e.message));
    }
  }

  renderSelect();
  switchDb(current);

  return {
    /** Put SQL in the editor and (optionally) run it. Examples need the sample data, so switch to it if needed. */
    async load(sqlText, { runNow = true } = {}) {
      const meta = dbs.find((d) => d.name === current);
      if (!meta?.sample) {
        const sample = dbs.find((d) => d.sample);
        if (sample) {
          toast(`Switched to "${sample.name}" because examples use the sample shop data.`);
          await switchDb(sample.name);
        }
      }
      editor.set(sqlText);
      store.set('labSql', sqlText);
      if (runNow) await run(sqlText);
      else editor.focus();
    },
  };
}
