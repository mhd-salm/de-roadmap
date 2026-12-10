import { EditorView, basicSetup } from 'codemirror';
import { keymap } from '@codemirror/view';
import { Prec } from '@codemirror/state';
import { sql, PostgreSQL } from '@codemirror/lang-sql';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';

const SCHEMA = {
  customers: ['customer_id', 'first_name', 'last_name', 'email', 'city', 'country', 'signup_date'],
  products: ['product_id', 'name', 'category', 'price', 'stock'],
  orders: ['order_id', 'customer_id', 'order_date', 'status'],
  order_items: ['order_id', 'product_id', 'quantity', 'unit_price'],
  employees: ['employee_id', 'name', 'department', 'manager_id', 'salary', 'hire_date'],
};

const theme = EditorView.theme({
  '&': { fontSize: '13px', backgroundColor: '#0d0f14' },
  '.cm-content': { fontFamily: "'JetBrains Mono', ui-monospace, monospace" },
  '.cm-gutters': { backgroundColor: '#0d0f14', borderRight: '1px solid #1f2430' },
  '&.cm-focused': { outline: 'none' },
});

/** Create a SQL editor. onRun is called with Ctrl/Cmd+Enter. */
export function createEditor(parent, doc = '', { onRun, minHeight = '120px', language = 'sql' } = {}) {
  const runKeys = Prec.highest(
    keymap.of([
      { key: 'Mod-Enter', run: () => { onRun && onRun(); return true; } },
      { key: 'Shift-Enter', run: () => { onRun && onRun(); return true; } },
    ]),
  );
  const view = new EditorView({
    doc,
    parent,
    extensions: [
      runKeys,
      basicSetup,
      language === 'python' ? python() : sql({ dialect: PostgreSQL, schema: SCHEMA, upperCaseKeywords: true }),
      oneDark,
      theme,
      EditorView.theme({ '.cm-scroller, .cm-content': { minHeight } }),
      EditorView.lineWrapping,
    ],
  });
  return {
    view,
    get: () => view.state.doc.toString(),
    set: (text) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }),
    focus: () => view.focus(),
  };
}
