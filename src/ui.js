import { formatValue } from './db.js';

// ---------- localStorage helpers ----------
export const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem('sqlmap.' + key);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    localStorage.setItem('sqlmap.' + key, JSON.stringify(value));
  },
};

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Render a result set as an HTML table. */
export function renderTable(set, maxRows = 500) {
  if (!set.fields.length) return el('div', { class: 'res-ok' }, '✓ Statement executed successfully (no rows returned).');
  const table = el('table', { class: 'res-table' });
  table.append(el('thead', {}, el('tr', {}, el('th', { class: 'rownum' }, '#'), set.fields.map((f) => el('th', {}, f)))));
  const tbody = el('tbody');
  set.rows.slice(0, maxRows).forEach((row, i) => {
    tbody.append(
      el('tr', {}, el('td', { class: 'rownum' }, i + 1), row.map((v) => {
        const f = formatValue(v);
        return f === null ? el('td', { class: 'null' }, 'NULL') : el('td', {}, f);
      })),
    );
  });
  table.append(tbody);
  const wrap = el('div', { class: 'res-wrap' }, table);
  const info = el('div', { class: 'res-info' }, `${set.rows.length} row${set.rows.length === 1 ? '' : 's'}`);
  if (set.rows.length > maxRows) info.append(` (showing first ${maxRows})`);
  return el('div', {}, info, wrap);
}

export function toast(msg, kind = 'info') {
  let host = document.getElementById('toasts');
  if (!host) {
    host = el('div', { id: 'toasts' });
    document.body.append(host);
  }
  const t = el('div', { class: `toast ${kind}` }, msg);
  host.append(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3100);
}

/** Small modal dialog. fields: [{name,label,type,value,placeholder}] → resolves with values or null. */
export function dialog({ title, body, fields = [], okText = 'OK', danger = false }) {
  return new Promise((resolve) => {
    const inputs = {};
    const form = el('form', { class: 'dialog' },
      el('h3', {}, title),
      body ? el('p', {}, body) : null,
      fields.map((f) => {
        const input = f.type === 'checkbox'
          ? el('input', { type: 'checkbox', checked: f.value ? true : null })
          : el('input', { type: f.type || 'text', value: f.value || '', placeholder: f.placeholder || '' });
        inputs[f.name] = input;
        return el('label', { class: f.type === 'checkbox' ? 'check' : '' }, f.type === 'checkbox' ? [input, ' ', f.label] : [f.label, input]);
      }),
      el('div', { class: 'dialog-actions' },
        el('button', { type: 'button', onclick: () => close(null) }, 'Cancel'),
        el('button', { type: 'submit', class: danger ? 'danger' : 'primary' }, okText)),
    );
    const backdrop = el('div', { class: 'backdrop' }, form);
    function close(v) { backdrop.remove(); resolve(v); }
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const out = {};
      for (const [k, i] of Object.entries(inputs)) out[k] = i.type === 'checkbox' ? i.checked : i.value.trim();
      close(out);
    });
    backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(null); });
    document.body.append(backdrop);
    const first = form.querySelector('input');
    (first || form.querySelector('button.primary, button.danger'))?.focus();
  });
}
