// Hamburger sidebar: the whole data engineering roadmap as a list, hidden until opened.
import { el } from './ui.js';
import { STAGES } from './tracks.js';

export function initSidebar({ button, panel, scrim, stageProgress, stageHref, topicTitle }) {
  let open = false;
  const setOpen = (v) => {
    open = v;
    document.body.classList.toggle('sidebar-open', open);
    button.setAttribute('aria-expanded', String(open));
    panel.setAttribute('aria-hidden', String(!open));
    if (open) render();
  };
  button.addEventListener('click', () => setOpen(!open));
  scrim.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) setOpen(false); });
  panel.addEventListener('click', (e) => { if (e.target.closest('a[href^="#"]')) setOpen(false); });

  const expanded = new Set();

  function render() {
    const current = location.hash.match(/^#\/(?:stage\/)?([\w-]+)/)?.[1] || '';
    if (current) expanded.add(current);
    let total = 0, totalDone = 0;
    const list = el('ol', { class: 'sb-stages' });
    STAGES.forEach((s, i) => {
      const [d, n] = stageProgress(s);
      total += n; totalDone += d;
      const pct = n ? Math.round((d / n) * 100) : 0;
      const items = s.items
        ? s.items.map((it) => [it.title, it.id, it.icon, it.level === 'tool'])
        : [...s.chips.map(([l, id]) => [l, id, '', false]), ...s.tools.map(([l, id]) => [l, id, '📦', true])];
      const learn = items.filter((x) => !x[3]);
      const tools = items.filter((x) => x[3]);
      const isOpen = expanded.has(s.id);
      const li = el('li', { class: 'sb-stage' + (isOpen ? ' open' : '') + (current === s.id ? ' current' : ''), style: `--c:${s.color}` },
        i === STAGES.length - 1 ? el('div', { class: 'sb-sep' }, 'After data engineering') : null,
        el('div', { class: 'sb-row' },
          el('button', { class: 'sb-toggle', title: isOpen ? 'Hide topics' : 'Show topics', onclick: () => { isOpen ? expanded.delete(s.id) : expanded.add(s.id); render(); } }, isOpen ? '▾' : '▸'),
          el('a', { class: 'sb-link', href: stageHref(s) },
            el('span', { class: 'sb-num' }, String(i + 1).padStart(2, '0')),
            el('span', { class: 'sb-icon' }, s.icon),
            el('span', { class: 'sb-title' }, s.title),
            el('span', { class: 'sb-pct' }, pct ? pct + '%' : '')),
        ),
        el('div', { class: 'sb-bar' }, el('div', { style: `width:${pct}%` })),
        isOpen ? el('div', { class: 'sb-items' },
          el('div', { class: 'sb-group' }, 'Learn'),
          learn.map(([label, id, icon]) => el('a', { href: stageHref(s, id) }, (icon ? icon + ' ' : '') + (topicTitle(s, id) || label))),
          tools.length ? el('div', { class: 'sb-group' }, s.id === 'python' ? 'Libraries' : 'Libraries & tools') : null,
          tools.map(([label, id, icon]) => el('a', { class: 'tool', href: stageHref(s, id) }, (icon ? icon + ' ' : '') + label)),
        ) : null,
      );
      list.append(li);
    });
    panel.innerHTML = '';
    panel.append(
      el('div', { class: 'sb-head' },
        el('div', {},
          el('div', { class: 'sb-kicker' }, 'Your path'),
          el('h2', {}, 'Data Engineering Roadmap')),
        el('button', { class: 'icon', title: 'Close (Esc)', onclick: () => setOpen(false) }, '✕')),
      el('div', { class: 'sb-total' },
        el('div', { class: 'progress-bar wide' }, el('div', { id: 'sb-total-fill', style: `width:${total ? (totalDone / total) * 100 : 0}%` })),
        el('span', {}, `${totalDone} / ${total} topics done`)),
      el('a', { class: 'sb-home', href: '#/' }, '🗺 Open the big roadmap (zoomable)'),
      list,
      backupBox(),
    );
  }

  /** Export / import everything saved in this browser (progress, notes, sticky notes, box positions, drafts). */
  function backupBox() {
    const file = el('input', { type: 'file', accept: 'application/json', style: 'display:none' });
    file.addEventListener('change', async () => {
      const f = file.files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        const keys = Object.keys(data).filter((k) => k.startsWith('sqlmap.') && typeof data[k] === 'string');
        if (!keys.length) throw new Error('no data');
        if (!confirm(`Restore ${keys.length} saved items? This replaces matching notes and progress in this browser.`)) return;
        keys.forEach((k) => localStorage.setItem(k, data[k]));
        location.reload();
      } catch { alert('That file is not a valid backup from this app.'); }
    });
    return el('div', { class: 'sb-backup' },
      el('div', { class: 'sb-group' }, 'Your data (saved in this browser)'),
      el('button', { onclick: () => {
        const data = {};
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k.startsWith('sqlmap.')) data[k] = localStorage.getItem(k);
        }
        const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })), download: `roadmap-backup-${new Date().toISOString().slice(0, 10)}.json` });
        a.click();
        URL.revokeObjectURL(a.href);
      } }, '⬇ Back up notes & progress'),
      el('button', { onclick: () => file.click() }, '⬆ Restore a backup'),
      file);
  }
  return { open: () => setOpen(true), close: () => setOpen(false), refresh: () => open && render() };
}
