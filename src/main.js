import './style.css';
import { parseTopic } from './parse.js';
import { initLab } from './lab.js';
import { initPyLab } from './pylab.js';
import { sqlEngine, pyEngine } from './engines.js';
import { store } from './ui.js';
import { dbc } from './dbclient.js';
import { pyc } from './pyclient.js';
import { STAGES, stageById } from './tracks.js';
import { lessonPage, stagePage, homePage } from './pages.js';
import { initSidebar } from './sidebar.js';

// ---------- lesson content ----------
const load = (files) => Object.entries(files).map(([path, src]) => parseTopic(src, path)).sort((a, b) => a.order - b.order);
const sqlTopics = load(import.meta.glob('./content/*.md', { query: '?raw', import: 'default', eager: true }));
const pyTopics = load(import.meta.glob('./content/python/*.md', { query: '?raw', import: 'default', eager: true }));
const lessonTopics = { sql: sqlTopics, python: pyTopics };

// Hands-on lessons for the other stages: src/content/stages/<stage-id>/*.md (matched to stage items by id).
const stageLessons = {};
for (const [path, src] of Object.entries(import.meta.glob('./content/stages/*/*.md', { query: '?raw', import: 'default', eager: true }))) {
  const stageId = path.match(/stages\/([^/]+)\//)[1];
  const t = parseTopic(src, path);
  (stageLessons[stageId] ||= {})[t.id] = t;
}

// ---------- progress helpers (shared by home, sidebar and top bar) ----------
const PROGRESS_KEY = { sql: 'progress', python: 'py.progress' };
function stageProgress(s) {
  const key = PROGRESS_KEY[s.id] || `stage.${s.id}.progress`;
  const list = lessonTopics[s.id] || s.items;
  const p = store.get(key, {});
  return [list.filter((t) => p[t.id]?.done).length, list.length];
}
function stageHref(s, topicId) {
  const base = s.page || `#/stage/${s.id}`;
  return topicId ? `${base}?topic=${encodeURIComponent(topicId)}` : base;
}
function topicTitle(s, id) {
  const list = lessonTopics[s.id];
  return list ? list.find((t) => t.id === id)?.title : null;
}

// ---------- pages (created the first time they are visited) ----------
const pagesHost = document.getElementById('pages');
const pages = {};
let current = null;

function onProgress() {
  updateTopbar();
  pages.home?.refresh();
  sidebar.refresh();
}

const factories = {
  home: () => homePage(pagesHost, { stageProgress, stageHref }),
  sql: () => lessonPage(pagesHost, {
    id: 'sql', title: 'SQL & PostgreSQL', topics: sqlTopics, levels: ['beginner', 'intermediate', 'advanced', 'expert'],
    prefix: '', progressKey: 'progress', notesPrefix: 'notes.', draftPrefix: 'draft.', panelKey: 'lab', panelLabel: '🐘 Lab',
    initLab, makeEngine: sqlEngine, onProgress,
  }),
  python: () => lessonPage(pagesHost, {
    id: 'python', title: 'Python for Data', topics: pyTopics, levels: ['beginner', 'intermediate', 'tool', 'advanced', 'expert'],
    prefix: 'py.', progressKey: 'py.progress', notesPrefix: 'py.notes.', draftPrefix: 'py.draft.', panelKey: 'py.lab', panelLabel: '🐍 Lab',
    initLab: initPyLab, makeEngine: pyEngine, onProgress,
  }),
};
for (const s of STAGES) if (!s.page) factories['stage:' + s.id] = () => stagePage(pagesHost, s, { onProgress, go: (st) => { location.hash = stageHref(st); }, lessons: stageLessons[s.id] || {} });

// ---------- router: #/  #/sql  #/python  #/stage/<id>   (optional ?topic=<id>) ----------
function parseHash() {
  const [path, query = ''] = location.hash.replace(/^#/, '').split('?');
  const parts = path.split('/').filter(Boolean);
  const topic = new URLSearchParams(query).get('topic');
  if (!parts.length) return { key: 'home', topic };
  if (parts[0] === 'stage' && stageById[parts[1]]) {
    const s = stageById[parts[1]];
    return { key: s.page ? s.page.slice(2) : 'stage:' + s.id, topic };
  }
  if (factories[parts[0]]) return { key: parts[0], topic };
  return { key: 'home', topic };
}

function route() {
  const { key, topic } = parseHash();
  if (!pages[key]) pages[key] = factories[key]();
  const page = pages[key];
  if (current !== page) {
    if (current) current.shell.page.hidden = true;
    page.shell.page.hidden = false;
    current = page;
    store.set('lastPage', location.hash || '#/');
    document.getElementById('search').value = '';
    page.canvas.highlight('');
    page.canvas.shown();
    if (key === 'python') pyc.init().catch(() => {}); // start downloading Python in the background
    if (key === 'sql') setTimeout(() => dbc.warm().catch(() => {}), 800);
  }
  if (topic && page.topics.some((t) => t.id === topic)) {
    requestAnimationFrame(() => { page.canvas.goTo(topic); page.canvas.openTopic(topic); });
  }
  updateTopbar();
}

function updateTopbar() {
  if (!current) return;
  const [done, total] = current.progress();
  document.getElementById('progress-fill').style.width = `${total ? (done / total) * 100 : 0}%`;
  document.getElementById('progress-text').textContent = current.id === 'home' ? `${done} / ${total} topics overall` : `${done} / ${total} topics`;
  document.getElementById('page-sub').textContent = current.id === 'home' ? '' : '· ' + current.title;
  document.title = current.id === 'home' ? 'Data Engineer Roadmap' : `${current.title} · Data Engineer Roadmap`;
  document.querySelectorAll('#quick-tabs a').forEach((a) => a.classList.toggle('active', a.dataset.page === current.id));
  const labBtn = document.getElementById('btn-toggle-lab');
  labBtn.hidden = !current.shell.hasPanel;
  if (current.shell.hasPanel) {
    labBtn.textContent = current.panelLabel;
    labBtn.classList.toggle('active', current.shell.isPanelOpen());
  }
  document.getElementById('btn-reset-layout').hidden = false;
}

// ---------- top bar tools act on the current page ----------
document.getElementById('btn-fit').onclick = () => current.canvas.fit();
document.getElementById('btn-zoom-in').onclick = () => current.canvas.zoomIn();
document.getElementById('btn-zoom-out').onclick = () => current.canvas.zoomOut();
document.getElementById('btn-reset-layout').onclick = () => current.canvas.resetLayout();
document.getElementById('btn-toggle-lab').onclick = () => { current.shell.togglePanel?.(); updateTopbar(); };

const search = document.getElementById('search');
search.addEventListener('input', () => current.canvas.highlight(search.value));
search.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const q = search.value.trim().toLowerCase();
    if (!q) return;
    const hit = current.topics.find((t) => (t.title + ' ' + t.summary + ' ' + (t.keywords || '')).toLowerCase().includes(q));
    if (hit) { current.canvas.goTo(hit.id); current.canvas.openTopic(hit.id); }
  }
  if (e.key === 'Escape') { search.value = ''; current.canvas.highlight(''); search.blur(); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.target.closest('input, textarea, [contenteditable], .cm-editor')) { e.preventDefault(); search.focus(); }
});

const sidebar = initSidebar({
  button: document.getElementById('btn-menu'),
  panel: document.getElementById('sidebar'),
  scrim: document.getElementById('scrim'),
  stageProgress, stageHref, topicTitle,
});

window.addEventListener('hashchange', route);
const markReady = () => document.getElementById('app').classList.add('ready');
if (!location.hash) {
  // Open the page you were on last time (without its ?topic, so no card pops open by surprise).
  const last = store.get('lastPage', '#/').split('?')[0];
  history.replaceState(null, '', last);
}
route();
markReady();
