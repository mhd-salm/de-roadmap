// Small rich-text helpers for sticky notes: a Word-style toolbar, plus a sanitiser so only safe formatting is kept.
import { el, escapeHtml } from './ui.js';

const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'UL', 'OL', 'LI', 'BR', 'DIV', 'P', 'FONT']);

/** Keep only simple formatting tags (and font sizes 1 to 7). Everything else is unwrapped or dropped. */
export function cleanHtml(html) {
  const doc = new DOMParser().parseFromString('<body>' + html, 'text/html');   // an inert document: nothing runs
  const walk = (node) => {
    for (const c of [...node.childNodes]) {
      if (c.nodeType === 3) continue;
      if (c.nodeType !== 1 || c.tagName === 'SCRIPT' || c.tagName === 'STYLE') { c.remove(); continue; }
      walk(c);
      if (!ALLOWED.has(c.tagName)) { c.replaceWith(...c.childNodes); continue; }
      for (const a of [...c.attributes]) if (!(c.tagName === 'FONT' && a.name === 'size' && /^[1-7]$/.test(a.value))) c.removeAttribute(a.name);
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

/** Old plain-text notes become simple HTML with line breaks. */
export const plainToHtml = (text) => escapeHtml(text || '').replace(/\n/g, '<br>');

const TOOLS = [
  ['B', 'bold', 'Bold (Ctrl+B)'], ['I', 'italic', 'Italic (Ctrl+I)'], ['U', 'underline', 'Underline (Ctrl+U)'], ['S', 'strikeThrough', 'Strikethrough'],
  ['A−', 'smaller', 'Smaller text'], ['A+', 'bigger', 'Bigger text'],
  ['•', 'insertUnorderedList', 'Bullet list'], ['1.', 'insertOrderedList', 'Numbered list'], ['⌫', 'removeFormat', 'Clear formatting'],
];

/** The font size (1 to 7, 3 is normal) at the start of the selection. queryCommandValue is unreliable here, so read the DOM. */
function currentSize(editor) {
  const sel = getSelection();
  if (!sel.rangeCount) return 3;
  const r = sel.getRangeAt(0);
  let n = r.startContainer;
  if (n.nodeType === 1 && n.childNodes[r.startOffset]) n = n.childNodes[r.startOffset];
  const e = n.nodeType === 1 ? n : n.parentElement;
  const f = (e && e.closest('font[size]')) || (e && e.querySelector?.('font[size]'));
  return f && editor.contains(f) ? parseInt(f.getAttribute('size'), 10) : 3;
}

/** A formatting bar for a contenteditable `editor`. Calls `onChange` after each change. */
export function richToolbar(editor, onChange) {
  const buttons = [];
  const refresh = () => {
    for (const [b, cmd] of buttons) if (['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList'].includes(cmd)) {
      let on = false; try { on = document.queryCommandState(cmd); } catch { /* not supported */ }
      b.classList.toggle('on', on);
    }
  };
  const run = (cmd) => {
    editor.focus({ preventScroll: true });
    if (cmd === 'smaller' || cmd === 'bigger') {
      const cur = currentSize(editor);
      document.execCommand('fontSize', false, String(Math.min(7, Math.max(1, cur + (cmd === 'bigger' ? 1 : -1)))));
    } else document.execCommand(cmd, false, null);
    onChange();
    refresh();
  };
  const bar = el('div', { class: 'sticky-tools' }, TOOLS.map(([label, cmd, title]) => {
    const b = el('button', { class: 'st-btn st-' + cmd, type: 'button', title }, label);
    // Keep the text selection: stop the button from taking focus away from the note.
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => run(cmd));
    buttons.push([b, cmd]);
    return b;
  }));
  for (const ev of ['keyup', 'mouseup', 'focus', 'touchend']) editor.addEventListener(ev, refresh);
  return bar;
}
