// Every page is a black, pannable canvas. Some also have a side panel (a Lab or a stage guide).
import { initCanvas } from './canvas.js';
import { createCardFactory, md } from './card.js';
import { el, store } from './ui.js';
import { STAGES, itemToTopic } from './tracks.js';
import { STAGE_LAB } from './stagelabs.js';
import { initLab } from './lab.js';
import { initPyLab } from './pylab.js';
import { sqlEngine, pyEngine } from './engines.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const LEVEL_NAMES = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', expert: 'Expert', tool: 'Libraries & tools' };

/** Build the page skeleton: canvas viewport + optional resizable side panel. */
function makeShell(host, { panelKey, panelClass = 'lab', legend }) {
  const page = el('div', { class: 'page', hidden: true });
  const viewport = el('section', { class: 'viewport' });
  const world = el('div', { class: 'world' });
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'edges');
  const nodes = el('div', { class: 'nodes' });
  world.append(svg, nodes);
  viewport.append(world);
  if (legend) viewport.append(el('div', { class: 'legend' }, legend));
  page.append(viewport);

  let panel = null, panelOpen = false;
  const shell = { page, viewport, world, svg, nodes, panel: null, hasPanel: !!panelKey };
  if (panelKey) {
    const splitter = el('div', { class: 'splitter', title: 'Drag to resize' });
    panel = el('aside', { class: panelClass });
    page.append(splitter, panel);
    shell.panel = panel;
    let width = store.get(panelKey + 'Width', Math.round(Math.min(560, Math.max(360, window.innerWidth * 0.36))));
    // On a phone the panel is a full-screen overlay: start with the roadmap visible and open the panel on demand.
    const phone = () => window.matchMedia('(max-width: 700px)').matches;
    panelOpen = phone() ? false : store.get(panelKey + 'Open', true);
    const apply = () => {
      panel.style.width = panelOpen ? width + 'px' : '0px';
      panel.classList.toggle('closed', !panelOpen);
      splitter.style.display = panelOpen ? '' : 'none';
    };
    apply();
    shell.togglePanel = () => { panelOpen = !panelOpen; if (!phone()) store.set(panelKey + 'Open', panelOpen); apply(); return panelOpen; };
    shell.isPanelOpen = () => panelOpen;
    splitter.addEventListener('pointerdown', (e) => {
      splitter.setPointerCapture(e.pointerId);
      const move = (ev) => { width = Math.min(window.innerWidth - 300, Math.max(340, window.innerWidth - ev.clientX)); apply(); };
      const up = () => {
        splitter.removeEventListener('pointermove', move);
        splitter.removeEventListener('pointerup', up);
        store.set(panelKey + 'Width', width);
      };
      splitter.addEventListener('pointermove', move);
      splitter.addEventListener('pointerup', up);
    });
  }
  host.append(page);
  return shell;
}

function legendFor(levels, hint) {
  return [
    ...levels.map((l) => el('span', {}, el('i', { class: `dot ${l}` }), LEVEL_NAMES[l])),
    el('span', { class: 'hint' }, hint),
  ];
}

const HINT = 'Drag empty space to pan · scroll to zoom · drag boxes to move · click a box to open it';

/** Snake layout: one row (band) per level, rows alternate direction so the road winds downwards. */
function bandLayout(topics, levels, nodesHost, { colW = 350, bandH = 400 } = {}) {
  const pos = {};
  const rows = levels.filter((l) => topics.some((t) => t.level === l));
  const maxCols = Math.max(...rows.map((l) => topics.filter((t) => t.level === l).length));
  rows.forEach((level, li) => {
    topics.filter((t) => t.level === level).forEach((t, j) => {
      const col = li % 2 === 0 ? j : maxCols - 1 - j;
      pos[t.id] = { x: 120 + col * colW, y: 80 + li * bandH + (j % 2 ? 120 : 0) };
    });
    nodesHost.append(el('div', { class: `band-label ${level}`, style: `top:${80 + li * bandH - 70}px; left:-60px` },
      `${li + 1} · ${LEVEL_NAMES[level].toUpperCase()}`));
  });
  return pos;
}

/** Plain snake grid in the given order (used by stage pages and the home roadmap). */
function gridLayout(ids, { perRow = 4, colW = 350, rowH = 300, x0 = 120, y0 = 80, zig = 0 } = {}) {
  const pos = {};
  ids.forEach((id, i) => {
    const row = Math.floor(i / perRow), j = i % perRow;
    const col = row % 2 === 0 ? j : perRow - 1 - j;
    pos[id] = { x: x0 + col * colW, y: y0 + row * rowH + (j % 2 ? zig : 0) };
  });
  return pos;
}

function countDone(progressKey, topics) {
  const p = store.get(progressKey, {});
  return topics.filter((t) => p[t.id]?.done).length;
}

// =====================================================================================
// Lesson pages (SQL, Python): topics from markdown, runnable examples, practice, a Lab.
// =====================================================================================
export function lessonPage(host, { id, title, topics, levels, prefix, progressKey, notesPrefix, draftPrefix, panelKey, panelLabel, initLab, makeEngine, onProgress }) {
  const shell = makeShell(host, { panelKey, legend: legendFor(levels, HINT) });
  const lab = initLab(shell.panel);
  const engine = makeEngine(lab);
  let canvas;
  const cards = createCardFactory({
    topics, engine, progressKey, notesPrefix, draftPrefix,
    onProgress: () => { canvas?.refreshDone(); onProgress(); },
  });
  canvas = initCanvas({
    viewport: shell.viewport, world: shell.world, svg: shell.svg, nodesHost: shell.nodes,
    topics, prefix, progressKey,
    defaultPositions: bandLayout(topics, levels, shell.nodes),
    isDone: cards.isDone,
    openCard: (tid, close) => cards.openCard(tid, close, (other) => { canvas.goTo(other); canvas.openTopic(other); }),
  });
  return {
    id, title, shell, canvas, topics, panelLabel, lab,
    progress: () => [countDone(progressKey, topics), topics.length],
  };
}

// =====================================================================================
// Stage pages: one per big roadmap stage, built from tracks.js.
// =====================================================================================
/** Combine a stage item (reading card) with its optional hands-on lesson (examples, practice, quiz). */
function mergeLesson(base, lesson) {
  if (!lesson) return base;
  const seen = new Set(base.resources.map((r) => r.url));
  const hasTakeaways = lesson.takeaways?.length > 0;
  return {
    ...base,
    explain: lesson.explain || base.explain,
    analogy: lesson.analogy, realWorld: lesson.realWorld, syntax: lesson.syntax,
    takeaways: hasTakeaways ? lesson.takeaways : base.takeaways,
    takeawaysTitle: hasTakeaways ? undefined : base.takeawaysTitle,
    examples: lesson.examples, challenges: lesson.challenges, quiz: lesson.quiz, mistakes: lesson.mistakes,
    study: lesson.study?.length ? lesson.study : base.study,
    resources: [...lesson.resources.filter((r) => !seen.has(r.url)), ...base.resources],
    keywords: `${base.keywords} ${lesson.keywords || ''}`,
  };
}

export function stagePage(host, stage, { onProgress, go, lessons = {} }) {
  const kind = STAGE_LAB[stage.id] || null;
  const topics = stage.items.map((it, i) => mergeLesson(itemToTopic(it, stage, i), lessons[it.id]));
  const hasLab = !!kind && topics.some((t) => t.examples.length || t.challenges.length);
  const levels = ['beginner', 'intermediate', 'advanced', 'expert', 'tool'].filter((l) => topics.some((t) => t.level === l));
  const shell = makeShell(host, { panelKey: 'stage', panelClass: 'lab', legend: legendFor(levels, HINT) });
  const prefix = `stage.${stage.id}.`;
  const progressKey = prefix + 'progress';

  // Side panel: a Guide tab and (when the stage has hands-on lessons) a Lab tab.
  const guideHost = el('div', { class: 'guide' });
  const labHost = el('div', { class: 'lab-host', hidden: true });
  const guideBtn = el('button', { class: 'active', onclick: () => setTab('guide') }, '📋 Guide');
  const labBtn = el('button', { onclick: () => setTab('lab') }, kind === 'sql' ? '🐘 Postgres Lab' : '🐍 Python Lab');
  const tabBar = el('div', { class: 'panel-tabs', hidden: !hasLab }, guideBtn, labBtn);
  shell.panel.append(tabBar, guideHost, labHost);
  function setTab(which) {
    guideHost.hidden = which !== 'guide';
    labHost.hidden = which !== 'lab';
    guideBtn.classList.toggle('active', which === 'guide');
    labBtn.classList.toggle('active', which === 'lab');
  }
  let lab = null, engine = null;
  if (hasLab) {
    lab = kind === 'sql' ? initLab(labHost) : initPyLab(labHost);
    const base = kind === 'sql' ? sqlEngine(lab) : pyEngine(lab);
    engine = {
      ...base,
      openInLab: (code, opts) => {
        if (!shell.isPanelOpen()) shell.togglePanel();
        setTab('lab');
        return base.openInLab(code, opts);
      },
    };
  }

  let canvas;
  const cards = createCardFactory({
    topics, engine, progressKey, notesPrefix: prefix + 'notes.', draftPrefix: prefix + 'draft.',
    onProgress: () => { canvas?.refreshDone(); renderGuide(); onProgress(); },
  });
  canvas = initCanvas({
    viewport: shell.viewport, world: shell.world, svg: shell.svg, nodesHost: shell.nodes,
    topics, prefix, progressKey,
    defaultPositions: gridLayout(topics.map((t) => t.id), { perRow: 3, colW: 360, rowH: 280, zig: 60 }),
    isDone: cards.isDone,
    openCard: (tid, close) => cards.openCard(tid, close, (other) => { canvas.goTo(other); canvas.openTopic(other); }),
  });

  const idx = STAGES.indexOf(stage);
  const prev = STAGES[idx - 1], next = STAGES[idx + 1];
  const handsOn = topics.filter((t) => t.examples.length || t.challenges.length).length;

  function renderGuide() {
    const done = countDone(progressKey, topics);
    const pct = Math.round((done / topics.length) * 100);
    guideHost.innerHTML = '';
    guideHost.append(el('div', { class: 'guide-body' },
      el('div', { class: 'guide-kicker', style: `color:${stage.color}` }, `Stage ${String(idx + 1).padStart(2, '0')} of ${STAGES.length}`),
      el('h2', {}, `${stage.icon} ${stage.title}`),
      el('p', { class: 'lead' }, stage.summary),
      el('div', { class: 'guide-prog' }, el('div', { class: 'progress-bar wide' }, el('div', { style: `width:${pct}%;background:${stage.color}` })), el('span', {}, `${done} / ${topics.length} done`)),
      hasLab ? el('div', { class: 'callout hint' }, el('b', {}, '🧪 Hands-on: '),
        `${handsOn} of ${topics.length} topics have runnable examples and practice tasks. Use the `, el('a', { href: '#', onclick: (e) => { e.preventDefault(); setTab('lab'); } }, kind === 'sql' ? 'Postgres Lab tab' : 'Python Lab tab'),
        ' above to experiment on your own.') : null,
      el('h3', {}, 'Why it matters'),
      el('div', { class: 'md', html: md(stage.why) }),
      el('div', { class: 'callout world' }, el('b', {}, '🏗 Stage project'), el('div', { class: 'md', html: md(stage.project) })),
      el('h3', {}, 'In this stage'),
      el('ol', { class: 'guide-list' }, topics.map((t) => el('li', { class: cards.isDone(t.id) ? 'done' : '' },
        el('a', { href: '#', onclick: (e) => { e.preventDefault(); canvas.goTo(t.id); canvas.openTopic(t.id); } }, `${t.icon} ${t.title}`),
        t.examples.length || t.challenges.length ? el('span', { class: 'tag hands' }, 'hands-on') : null,
        t.level === 'tool' ? el('span', { class: 'tag tool' }, 'tool') : el('span', { class: `tag ${t.level}` }, t.level)))),
      el('div', { class: 'guide-nav' },
        prev ? el('a', { href: '#', onclick: (e) => { e.preventDefault(); go(prev); } }, `← ${prev.icon} ${prev.title}`) : el('span'),
        next ? el('a', { href: '#', onclick: (e) => { e.preventDefault(); go(next); } }, `${next.icon} ${next.title} →`) : el('span')),
    ));
  }
  renderGuide();
  return {
    id: 'stage:' + stage.id, title: stage.title, shell, canvas, topics, panelLabel: hasLab ? '📋 Guide & Lab' : '📋 Guide',
    labKind: hasLab ? kind : null,
    progress: () => [countDone(progressKey, topics), topics.length],
  };
}

// =====================================================================================
// Home: the whole Data Engineer roadmap. Zooming in reveals more detail (semantic zoom).
// =====================================================================================
export function homePage(host, { stageProgress, stageHref }) {
  const shell = makeShell(host, {
    legend: [
      el('span', {}, '🔍 Zoom in to see the topics and libraries inside each stage; zoom in more for why it matters and the stage project'),
      el('span', { class: 'hint' }, 'Click a stage to open its page · click a topic chip to jump straight to it'),
    ],
  });
  shell.viewport.classList.add('home', 'z1');
  const W = 460, H = 360;
  const topics = STAGES.map((s, i) => ({
    id: s.id, title: s.title, summary: s.summary, level: 'stage', order: i + 1, prereqs: [], examples: [], challenges: [],
    keywords: [...(s.items || []).map((it) => it.title), ...(s.chips || []).map((c) => c[0]), ...(s.tools || []).map((c) => c[0])].join(' '),
  }));

  function chipsFor(s) {
    if (s.items) {
      return {
        learn: s.items.filter((it) => it.level !== 'tool').map((it) => [it.title, it.id, it.icon]),
        tools: s.items.filter((it) => it.level === 'tool').map((it) => [it.title, it.id, it.icon]),
      };
    }
    return { learn: s.chips.map(([l, id]) => [l, id]), tools: s.tools.map(([l, id]) => [l, id]) };
  }

  const progEls = {};
  function renderNode(t, i) {
    const s = STAGES[i];
    const c = chipsFor(s);
    const chip = ([label, tid, icon]) => el('button', { class: 'chip', title: `Open “${label}”`, onclick: () => { location.hash = stageHref(s, tid); } }, (icon ? icon + ' ' : '') + label);
    const bar = el('div', { class: 'st-bar' }, el('div'));
    const pctText = el('span', { class: 'st-pct' });
    progEls[s.id] = { bar: bar.firstChild, text: pctText };
    return el('div', { class: 'node stage', 'data-id': s.id, tabindex: 0, style: `--c:${s.color}` },
      el('div', { class: 'st-top' },
        el('span', { class: 'st-num' }, `STAGE ${String(i + 1).padStart(2, '0')}`),
        s.page ? el('span', { class: 'st-badge' }, 'Lessons + Lab') : null,
        pctText),
      el('div', { class: 'st-head' }, el('span', { class: 'st-icon' }, s.icon), el('div', { class: 'st-title' }, s.title)),
      bar,
      el('div', { class: 'st-sum' }, s.summary),
      el('div', { class: 'st-detail' },
        el('div', { class: 'st-group' }, '📘 Learn'),
        el('div', { class: 'chips' }, c.learn.map(chip)),
        c.tools.length ? el('div', { class: 'st-group' }, s.id === 'python' ? '📦 Libraries' : '🧰 Libraries & tools') : null,
        c.tools.length ? el('div', { class: 'chips tools' }, c.tools.map(chip)) : null),
      el('div', { class: 'st-deep' },
        el('div', { class: 'st-why' }, el('b', {}, 'Why it matters: '), s.why),
        el('button', { class: 'st-open primary', onclick: () => { location.hash = stageHref(s); } }, 'Open page →')),
    );
  }

  // "In-between" checkpoints on the road, visible when zoomed in.
  const milestones = STAGES.slice(0, -1).map((s, i) => {
    const m = el('button', { class: 'milestone', title: s.project, onclick: () => { location.hash = stageHref(s); } },
      el('span', { class: 'ms-label' }, `🏁 Checkpoint ${i + 1}`),
      el('span', { class: 'ms-text' }, s.project));
    shell.nodes.append(m);
    return m;
  });
  function placeMilestones(center) {
    STAGES.slice(0, -1).forEach((s, i) => {
      const a = center(s.id), b = center(STAGES[i + 1].id);
      milestones[i].style.left = (a.x + b.x) / 2 + 'px';
      milestones[i].style.top = (a.y + b.y) / 2 + 'px';
    });
  }

  let zoomClass = 'z1';
  const canvas = initCanvas({
    viewport: shell.viewport, world: shell.world, svg: shell.svg, nodesHost: shell.nodes,
    topics, prefix: 'home.', nodeW: W, nodeH: H, renderNode,
    defaultPositions: gridLayout(topics.map((t) => t.id), { perRow: 4, colW: 680, rowH: 560, zig: 0 }),
    onNodeClick: (sid, target) => {
      if (target?.closest?.('.chip, .st-open')) return; // their own handlers navigate
      location.hash = stageHref(STAGES.find((s) => s.id === sid));
    },
    onZoom: (k) => {
      const z = k < 0.62 ? 'z1' : k < 1.05 ? 'z2' : 'z3';
      if (z !== zoomClass) { shell.viewport.classList.replace(zoomClass, z); zoomClass = z; }
    },
    onEdges: placeMilestones,
  });

  function refresh() {
    for (const s of STAGES) {
      const [d, n] = stageProgress(s);
      const pct = n ? Math.round((d / n) * 100) : 0;
      progEls[s.id].bar.style.width = pct + '%';
      progEls[s.id].text.textContent = pct ? `${pct}%` : '';
      canvas.nodeEl(s.id).classList.toggle('done', n > 0 && d === n);
    }
  }
  refresh();
  return {
    id: 'home', title: 'Data Engineer Roadmap', shell, canvas, topics, panelLabel: null,
    refresh,
    progress: () => STAGES.reduce((acc, s) => { const [d, n] = stageProgress(s); return [acc[0] + d, acc[1] + n]; }, [0, 0]),
  };
}
