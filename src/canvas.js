// Infinite pannable / zoomable canvas with draggable topic nodes and draggable detail cards.
import { el, store } from './ui.js';
import { cleanHtml, plainToHtml, richToolbar } from './richtext.js';

const LEVEL_LABEL = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', expert: 'Expert', tool: 'Library / Tool' };

/** Default box for a learning topic. */
function topicNode(t, i) {
  return el('div', { class: `node ${t.level}`, 'data-id': t.id, tabindex: 0 },
    el('div', { class: 'node-top' },
      el('span', { class: 'node-num' }, String(i + 1).padStart(2, '0')),
      el('span', { class: 'node-level' }, t.group || LEVEL_LABEL[t.level] || ''),
      el('span', { class: 'node-check' }, '✓')),
    el('div', { class: 'node-title' }, (t.icon ? t.icon + ' ' : '') + t.title),
    el('div', { class: 'node-sum' }, t.summary),
    el('div', { class: 'node-foot' },
      t.examples.length ? el('span', {}, `🧪 ${t.examples.length} examples`) : el('span', {}, t.takeaways?.length ? `📋 ${t.takeaways.length} things to learn` : ''),
      t.challenges.length ? el('span', { class: 'node-solved' }, `🎯 0/${t.challenges.length}`) : el('span', {}, '')));
}

/**
 * Options: prefix (storage namespace), nodeW/nodeH, renderNode(t, i), onNodeClick(id, target),
 * onZoom(k), progressKey, openCard(id, close) for detail cards.
 */
export function initCanvas({ viewport, world, svg, nodesHost, topics, defaultPositions, openCard, isDone = () => false,
  prefix = '', nodeW = 290, nodeH = 156, renderNode = topicNode, onNodeClick, onZoom, onEdges, progressKey = 'progress', road = true }) {
  const NODE_W = nodeW, NODE_H = nodeH;
  const K = (name) => prefix + name;
  let cam = store.get(K('camera'), { x: 60, y: 40, k: 0.85 });
  if (!(cam.k >= 0.2 && cam.k <= 2) || !isFinite(cam.x) || !isFinite(cam.y)) cam = { x: 60, y: 40, k: 0.85 };
  let positions = { ...defaultPositions, ...store.get(K('positions_v2'), {}) };
  const cardPositions = store.get(K('cardPositions'), {});
  const nodeEls = {};
  const cards = {}; // topicId -> { el, x, y }
  let zTop = 10;

  // Dot grid on its own GPU layer: moving it is a cheap transform instead of repainting the whole background.
  const GRID = 28;
  const grid = el('div', { class: 'grid' });
  viewport.prepend(grid);

  // Camera updates are batched to one per animation frame.
  let camFrame = 0;
  let lastGridSize = 0;
  let idleTimer;
  function renderCam() {
    camFrame = 0;
    world.style.transform = `translate3d(${cam.x}px, ${cam.y}px, 0) scale(${cam.k})`;
    let s = GRID * cam.k;
    if (s > 0 && isFinite(s)) while (s < 16) s *= 2; // keep dots from getting crowded when zoomed out
    else s = GRID;
    if (s !== lastGridSize) { grid.style.backgroundSize = `${s}px ${s}px`; lastGridSize = s; } // only repaints on zoom
    const ox = ((cam.x % s) + s) % s, oy = ((cam.y % s) + s) % s;
    grid.style.transform = `translate3d(${ox - s}px, ${oy - s}px, 0)`;
    if (onZoom) onZoom(cam.k);
  }
  function applyCam() {
    // While moving, keep the world on its own layer (smooth); when idle, drop it so text is re-drawn sharp.
    viewport.classList.add('moving');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => viewport.classList.remove('moving'), 180);
    if (!camFrame) camFrame = requestAnimationFrame(renderCam);
  }
  let camSaveTimer;
  function saveCam() {
    clearTimeout(camSaveTimer);
    camSaveTimer = setTimeout(() => store.set(K('camera'), cam), 250);
  }

  // ---------- pan & zoom ----------
  let pan = null;
  const fingers = new Map(); // pointers currently down on empty canvas (for two-finger pinch zoom on phones)
  let pinch = null;
  viewport.addEventListener('pointerdown', (e) => {
    if (e.target !== viewport && e.target !== world && e.target !== svg && e.target !== nodesHost) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { viewport.setPointerCapture(e.pointerId); } catch { /* not an active pointer */ }
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: cam.k, camX: cam.x, camY: cam.y, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      pan = null;
      return;
    }
    pan = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y };
    viewport.classList.add('panning');
  });
  viewport.addEventListener('pointermove', (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && fingers.size >= 2) {
      const [a, b] = [...fingers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const r = viewport.getBoundingClientRect();
      const k = Math.min(2, Math.max(0.2, pinch.k * (d / pinch.d)));
      const wx = (pinch.mx - r.left - pinch.camX) / pinch.k;   // the world point that was between the fingers
      const wy = (pinch.my - r.top - pinch.camY) / pinch.k;
      cam.k = k;
      cam.x = (mx - r.left) - wx * k;
      cam.y = (my - r.top) - wy * k;
      applyCam();
      return;
    }
    if (!pan) return;
    cam.x = pan.cx + (e.clientX - pan.sx);
    cam.y = pan.cy + (e.clientY - pan.sy);
    applyCam();
  });
  const endPan = (e) => {
    if (e?.pointerId !== undefined) fingers.delete(e.pointerId);
    if (fingers.size < 2 && pinch) { pinch = null; saveCam(); }
    if (!pan) return;
    pan = null;
    viewport.classList.remove('panning');
    saveCam();
  };
  viewport.addEventListener('pointerup', endPan);
  viewport.addEventListener('pointercancel', endPan);

  function zoomAt(factor, cx, cy) {
    const k = Math.min(2, Math.max(0.2, cam.k * factor));
    const wx = (cx - cam.x) / cam.k;
    const wy = (cy - cam.y) / cam.k;
    cam.k = k;
    cam.x = cx - wx * k;
    cam.y = cy - wy * k;
    applyCam();
    saveCam();
  }
  // Wheel events can fire many times per frame; add them up and zoom once per frame.
  let wheelAcc = 0, wheelX = 0, wheelY = 0, wheelFrame = 0;
  viewport.addEventListener('wheel', (e) => {
    // Let scrollable content inside cards scroll normally.
    const scroller = e.target.closest('.card-body, .res-wrap, .cm-scroller, .sticky-text');
    if (scroller && !e.ctrlKey) {
      const canScroll = scroller.scrollHeight > scroller.clientHeight || scroller.scrollWidth > scroller.clientWidth;
      if (canScroll) return;
    }
    e.preventDefault();
    const r = viewport.getBoundingClientRect();
    wheelAcc += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    wheelX = e.clientX - r.left;
    wheelY = e.clientY - r.top;
    if (!wheelFrame) wheelFrame = requestAnimationFrame(() => {
      wheelFrame = 0;
      const d = Math.max(-300, Math.min(300, wheelAcc));
      wheelAcc = 0;
      zoomAt(Math.exp(-d * 0.0015), wheelX, wheelY);
    });
  }, { passive: false });

  // ---------- edges ----------
  function center(id) {
    const p = positions[id];
    return { x: p.x + NODE_W / 2, y: p.y + NODE_H / 2 };
  }
  function curve(a, b) {
    // Horizontal-ish neighbours get an S-curve; vertical jumps get a vertical S-curve.
    if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) {
      const dx = (b.x - a.x) * 0.5;
      return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`;
    }
    const dy = (b.y - a.y) * 0.5;
    return `M${a.x},${a.y} C${a.x},${a.y + dy} ${b.x},${b.y - dy} ${b.x},${b.y}`;
  }
  let edgeFrame = 0;
  function scheduleEdges() {
    if (!edgeFrame) edgeFrame = requestAnimationFrame(() => { edgeFrame = 0; drawEdges(); });
  }
  function drawEdges() {
    let d = '';
    const parts = [];
    const road = new Set();
    // The main road: topic 1 → 2 → 3 … in learning order.
    for (let i = 1; road && i < topics.length; i++) {
      const prev = topics[i - 1], t = topics[i];
      road.add(prev.id + '>' + t.id);
      const p = curve(center(prev.id), center(t.id));
      parts.push(`<path class="road-glow ${t.level}" d="${p}"/><path class="road ${t.level}" d="${p}"/>`);
    }
    // Extra prerequisite links (faint, dashed).
    for (const t of topics) {
      for (const pre of t.prereqs || []) {
        if (!positions[pre] || road.has(pre + '>' + t.id)) continue;
        parts.push(`<path class="edge ${t.level}" d="${curve(center(pre), center(t.id))}"/>`);
      }
    }
    for (const [id, c] of Object.entries(cards)) {
      const a = center(id);
      const b = { x: c.x, y: c.y + 30 };
      d += `<path class="card-link" d="M${a.x},${a.y} L${b.x},${b.y}"/>`;
    }
    // Strings tying sticky notes to their boxes (a little sag, a pin at the note).
    for (const [id, list] of Object.entries(stickies)) {
      if (!positions[id]) continue;
      const c = center(id);
      for (const s of list) {
        const b = { x: positions[id].x + s.dx + stickyW(s) / 2, y: positions[id].y + s.dy + 9 };
        // Tie the string to the box edge that faces the note.
        const a = { x: b.x >= c.x ? positions[id].x + NODE_W : positions[id].x, y: c.y };
        const mx = (a.x + b.x) / 2, my = Math.max(a.y, b.y) + 45 + Math.abs(b.x - a.x) * 0.1;
        d += `<path class="sticky-string" d="M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}"/><circle class="sticky-knot" cx="${a.x}" cy="${a.y}" r="4"/><circle class="sticky-pin" cx="${b.x}" cy="${b.y}" r="5"/>`;
      }
    }
    svg.innerHTML = parts.join('') + d;
    if (onEdges) onEdges(center);
  }

  // ---------- nodes ----------
  function makeDraggable(target, handle, getPos, setPos, onClick) {
    let drag = null;
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button, input, textarea, select, a, .cm-editor')) return;
      e.stopPropagation();
      const p = getPos();
      drag = { sx: e.clientX, sy: e.clientY, px: p.x, py: p.y, moved: false, target: e.target };
      handle.setPointerCapture(e.pointerId);
      target.style.zIndex = ++zTop;
    });
    handle.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = (e.clientX - drag.sx) / cam.k;
      const dy = (e.clientY - drag.sy) / cam.k;
      if (!drag.moved && Math.hypot(dx, dy) * cam.k < 4) return;
      drag.moved = true;
      target.classList.add('dragging');
      setPos(drag.px + dx, drag.py + dy);
    });
    handle.addEventListener('pointerup', () => {
      if (!drag) return;
      const wasMoved = drag.moved;
      const downTarget = drag.target;
      drag = null;
      target.classList.remove('dragging');
      if (!wasMoved && onClick) onClick(downTarget);
      if (wasMoved) setPos(null, null, true);
    });
  }

  // ---------- notes pinned to boxes ----------
  // Under every box sits a small tag: "＋ note" pins a sticky note to the box with a string.
  // Stickies are stored relative to their box, so they follow it.
  const stickies = store.get(K('stickies'), {});
  const tagEls = {};     // topicId -> { root, add, count }
  const stickyEls = {};  // sticky id -> element
  const STICKY_W = window.matchMedia?.("(pointer: coarse), (max-width: 700px)").matches ? 196 : 176;
  const COLORS = ['#fde68a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#0f172a', '#312e81'];
  const DARK = new Set(['#0f172a', '#312e81']);   // dark notes get light text
  const STICKY_MIN_W = 130, STICKY_MIN_H = 90, STICKY_MAX = 520;
  const stickyW = (s) => s.w || STICKY_W;
  let stickySaveTimer;
  const saveStickies = () => { clearTimeout(stickySaveTimer); stickySaveTimer = setTimeout(() => store.set(K('stickies'), stickies), 200); };
  const firstLine = (text) => String(text || '').split('\n').map((s) => s.trim()).find(Boolean) || '';

  function refreshTag(id) {
    const tag = tagEls[id];
    if (!tag) return;
    const n = (stickies[id] || []).length;
    tag.count.textContent = n ? `📌 ${n}` : '';
    tag.root.classList.toggle('has', n > 0);
  }
  function placeAttachments(id) {
    const p = positions[id];
    const tag = tagEls[id];
    if (tag) { tag.root.style.left = p.x + 'px'; tag.root.style.top = (p.y + NODE_H + 6) + 'px'; }
    for (const s of stickies[id] || []) {
      const e = stickyEls[s.id];
      if (e) { e.style.left = (p.x + s.dx) + 'px'; e.style.top = (p.y + s.dy) + 'px'; }
    }
  }
  function renderSticky(id, s) {
    // The note is a small rich-text editor (bold, italic, sizes, lists). Old plain-text notes still open fine.
    const ta = el('div', { class: 'sticky-text', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'data-placeholder': 'Write a note…', spellcheck: 'true' });
    ta.innerHTML = s.html ? cleanHtml(s.html) : plainToHtml(s.text);
    const sync = () => {
      s.text = ta.innerText.replace(/\u00a0/g, ' ').trim();
      if (!s.text && ta.querySelector('li') === null) ta.innerHTML = '';   // so the grey placeholder shows again
      s.html = s.text || ta.querySelector('li') ? ta.innerHTML : '';
      mini.textContent = firstLine(s.text) || 'Empty note';
      saveStickies();
    };
    ta.addEventListener('input', sync);
    // Paste as plain text so text copied from web pages or Word does not bring in its own styles.
    ta.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
    const tools = richToolbar(ta, sync);
    const paper = el('div', { class: 'sticky', style: `--sc:${s.color}` });
    const mini = el('span', { class: 'sticky-mini' });
    const applySize = () => {
      paper.classList.toggle('dark', DARK.has(s.color));
      paper.classList.toggle('min', !!s.min);
      paper.style.width = stickyW(s) + 'px';
      paper.style.height = s.h && !s.min ? s.h + 'px' : '';
      mini.textContent = firstLine(s.text) || 'Empty note';
      minBtn.textContent = s.min ? '▢' : '–';
      minBtn.title = s.min ? 'Expand this note' : 'Minimise this note';
    };
    const minBtn = el('button', { class: 'sticky-min', onclick: () => { s.min = !s.min; applySize(); saveStickies(); scheduleEdges(); } });
    const dots = COLORS.map((c) => el('button', { class: 'sticky-dot', style: `background:${c}`, title: 'Change colour',
      onclick: () => { s.color = c; paper.style.setProperty('--sc', c); applySize(); saveStickies(); } }));
    // Full screen: move the note to <body> (the canvas is zoomed/transformed), then put it back.
    let home = null;
    const onKey = (e) => { if (!paper.isConnected) return document.removeEventListener('keydown', onKey, true); if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); toggleFull(); } };
    const fullBtn = el('button', { class: 'sticky-full-btn', title: 'Full screen (Esc to exit)', onclick: () => toggleFull() }, '⤢');
    function toggleFull() {
      if (!home) {
        home = { parent: paper.parentNode, next: paper.nextSibling };
        document.body.append(paper);
        paper.classList.add('sticky-full');
        document.addEventListener('keydown', onKey, true);
        ta.focus({ preventScroll: true });
      } else {
        document.removeEventListener('keydown', onKey, true);
        paper.classList.remove('sticky-full');
        if (home.parent?.isConnected) home.parent.insertBefore(paper, home.next); else paper.remove();
        home = null;
      }
      fullBtn.textContent = home ? '⤡ Exit' : '⤢';
      fullBtn.title = home ? 'Exit full screen (Esc)' : 'Full screen (Esc to exit)';
    }
    const grip = el('div', { class: 'sticky-grip', title: 'Drag to resize' });
    grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation(); e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      const start = { x: e.clientX, y: e.clientY, w: paper.offsetWidth, h: paper.offsetHeight };
      const move = (ev) => {
        s.w = Math.round(Math.min(STICKY_MAX, Math.max(STICKY_MIN_W, start.w + (ev.clientX - start.x) / cam.k)));
        s.h = Math.round(Math.min(STICKY_MAX, Math.max(STICKY_MIN_H, start.h + (ev.clientY - start.y) / cam.k)));
        paper.style.width = s.w + 'px'; paper.style.height = s.h + 'px';
        scheduleEdges();
      };
      const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); saveStickies(); };
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    });
    const head = el('div', { class: 'sticky-head', title: 'Drag to move' }, dots, mini, minBtn, fullBtn,
      el('button', { class: 'sticky-x', title: 'Delete this note', onclick: () => {
        if (s.text.trim() && !confirm('Delete this sticky note?')) return;
        paper.remove(); delete stickyEls[s.id];
        stickies[id] = stickies[id].filter((x) => x !== s);
        if (!stickies[id].length) delete stickies[id];
        saveStickies(); refreshTag(id); drawEdges();
      } }, '✕'));
    paper.append(head, tools, ta, grip);
    applySize();
    stickyEls[s.id] = paper;
    nodesHost.append(paper);
    makeDraggable(paper, head, () => ({ x: positions[id].x + s.dx, y: positions[id].y + s.dy }), (x, y, done) => {
      if (paper.classList.contains('sticky-full')) return;
      if (done) return saveStickies();
      s.dx = x - positions[id].x; s.dy = y - positions[id].y;
      placeAttachments(id); scheduleEdges();
    });
  }
  /** If the new note landed off-screen, glide the camera so the box and its note are both in view. */
  function revealSticky(id, s) {
    const p = positions[id], vw = viewport.clientWidth, vh = viewport.clientHeight;
    const sx = cam.x + (p.x + s.dx) * cam.k, sy = cam.y + (p.y + s.dy) * cam.k;
    if (sx >= 0 && sy >= 0 && sx + STICKY_W * cam.k <= vw && sy + 120 * cam.k <= vh) return;
    const mx = (p.x + NODE_W / 2 + p.x + s.dx + STICKY_W / 2) / 2, my = (p.y + NODE_H / 2 + p.y + s.dy + 60) / 2;
    animateCam({ x: vw / 2 - mx * cam.k, y: vh / 2 - my * cam.k, k: cam.k });
  }
  function addSticky(id) {
    const list = (stickies[id] = stickies[id] || []);
    const i = list.length;
    // Put the note where it covers the least: try right, below, left and above the box, and pick the emptiest spot.
    const H = 120, me = positions[id];
    const rects = [];
    for (const t of topics) rects.push({ x: positions[t.id].x, y: positions[t.id].y, w: NODE_W, h: NODE_H });
    for (const [oid, l] of Object.entries(stickies)) for (const o of l) if (positions[oid]) rects.push({ x: positions[oid].x + o.dx, y: positions[oid].y + o.dy, w: STICKY_W, h: H });
    const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const spots = [[NODE_W + 40, -10], [20, NODE_H + 40], [-STICKY_W - 40, -10], [20, -H - 30]];
    let best = spots[0], bestScore = Infinity;
    for (const [dx, dy] of spots) {
      const r = { x: me.x + dx, y: me.y + dy, w: STICKY_W, h: H };
      const score = rects.reduce((sum, o) => sum + (o.x === me.x && o.y === me.y && o.w === NODE_W ? 0 : overlap(r, o)), 0);
      if (score < bestScore) { bestScore = score; best = [dx, dy]; }
    }
    const s = { id: `${id}~${Date.now().toString(36)}${i}`, dx: best[0], dy: best[1], text: '', color: COLORS[i % COLORS.length] };
    list.push(s);
    renderSticky(id, s);
    placeAttachments(id); refreshTag(id); saveStickies(); drawEdges();
    revealSticky(id, s);
    stickyEls[s.id].querySelector('.sticky-text').focus({ preventScroll: true });
  }

  topics.forEach((t, i) => {
    const node = renderNode(t, i);
    nodeEls[t.id] = node;
    nodesHost.append(node);
    const place = () => {
      node.style.left = positions[t.id].x + 'px';
      node.style.top = positions[t.id].y + 'px';
      placeAttachments(t.id);
    };
    place();
    const tag = {
      add: el('button', { class: 'nt-add', title: 'Pin a sticky note to this box with a string', onclick: () => addSticky(t.id) }, '＋ note'),
      count: el('span', { class: 'nt-count' }),
    };
    tag.root = el('div', { class: 'note-tag', style: `width:${NODE_W}px` }, tag.add, tag.count);
    tagEls[t.id] = tag;
    nodesHost.append(tag.root);
    (stickies[t.id] || []).forEach((s) => renderSticky(t.id, s));
    refreshTag(t.id);
    placeAttachments(t.id);
    makeDraggable(node, node, () => positions[t.id], (x, y, done) => {
      if (done) return store.set(K('positions_v2'), positions);
      positions[t.id] = { x, y };
      place();
      scheduleEdges();
    }, (target) => clickNode(t.id, target));
    node.addEventListener('keydown', (e) => { if (e.key === 'Enter') clickNode(t.id, node); });
  });

  function clickNode(id, target) {
    if (onNodeClick) onNodeClick(id, target);
    else toggleCard(id);
  }

  function refreshDone() {
    const progress = store.get(progressKey, {});
    for (const t of topics) {
      nodeEls[t.id].classList.toggle('done', isDone(t.id));
      const solved = progress[t.id]?.solved?.length || 0;
      const badge = nodeEls[t.id].querySelector('.node-solved');
      if (!badge) continue;
      badge.textContent = `🎯 ${solved}/${t.challenges.length} solved`;
      badge.classList.toggle('all', solved === t.challenges.length && solved > 0);
    }
  }

  // ---------- cards ----------
  function toggleCard(id) {
    if (cards[id]) return focusCard(id);
    const p = positions[id];
    const saved = cardPositions[id];
    const x = saved ? saved.x : p.x + NODE_W + 40;
    const y = saved ? saved.y : p.y - 40;
    const cardEl = openCard(id, () => closeCard(id));
    cardEl.style.left = x + 'px';
    cardEl.style.top = y + 'px';
    cardEl.style.zIndex = ++zTop;
    if (saved?.w) { cardEl.style.width = saved.w + 'px'; cardEl.style.height = saved.h + 'px'; }
    nodesHost.append(cardEl);
    cards[id] = { el: cardEl, x, y };
    nodeEls[id].classList.add('open');
    const header = cardEl.querySelector('.card-head');
    makeDraggable(cardEl, header, () => cards[id], (nx, ny, done) => {
      if (cardEl.classList.contains('card-full')) return;   // no moving while full screen
      if (done) return saveCard(id);
      cards[id].x = nx;
      cards[id].y = ny;
      cardEl.style.left = nx + 'px';
      cardEl.style.top = ny + 'px';
      scheduleEdges();
    });
    cardEl.addEventListener('pointerdown', () => { cardEl.style.zIndex = ++zTop; });
    new ResizeObserver(() => saveCardSoon(id)).observe(cardEl);
    drawEdges();
    focusCard(id);
  }

  // Esc closes the front-most open card on this page (when you are not typing in an editor or input).
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || viewport.offsetParent === null || e.target.closest?.('input, textarea, [contenteditable], .cm-editor')) return;
    const open = Object.entries(cards).sort((a, b) => Number(b[1].el.style.zIndex) - Number(a[1].el.style.zIndex))[0];
    if (open) closeCard(open[0]);
  });

  let cardSaveTimer;
  function saveCardSoon(id) {
    clearTimeout(cardSaveTimer);
    cardSaveTimer = setTimeout(() => cards[id] && saveCard(id), 300);
  }
  function saveCard(id) {
    const c = cards[id];
    if (c.el.classList.contains('card-full')) return;
    cardPositions[id] = { x: c.x, y: c.y, w: c.el.offsetWidth, h: c.el.offsetHeight };
    store.set(K('cardPositions'), cardPositions);
  }

  function closeCard(id) {
    const c = cards[id];
    if (!c) return;
    c.el.remove();
    delete cards[id];
    nodeEls[id].classList.remove('open');
    drawEdges();
  }

  /** Smoothly move the camera so the card (and its node) is comfortably visible. */
  function focusCard(id) {
    const c = cards[id];
    c.el.style.zIndex = ++zTop;
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    const w = c.el.offsetWidth;
    const h = c.el.offsetHeight;
    // Readable zoom: 100% when the card fits, otherwise shrink just enough to fit it.
    const k = clampK(Math.min(1, (vw - 40) / (w || 1), (vh - 30) / (h || 1)));
    // Show the node too if there is room, otherwise put the card at the left edge.
    const span = (c.x + w - positions[id].x) * k;
    const leftWorld = span + 40 <= vw ? positions[id].x : c.x;
    animateCam({ x: 20 - leftWorld * k, y: 15 - Math.min(c.y, positions[id].y) * k, k });
  }

  function clampK(k) {
    return isFinite(k) ? Math.min(2, Math.max(0.2, k)) : 1;
  }
  function animateCam(to, dur = 380) {
    to = { ...to, k: clampK(to.k) };
    if (!isFinite(to.x) || !isFinite(to.y)) return;
    const from = { ...cam };
    const start = performance.now();
    function step(now) {
      const t = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - t, 3);
      cam.x = from.x + (to.x - from.x) * e;
      cam.y = from.y + (to.y - from.y) * e;
      cam.k = from.k + (to.k - from.k) * e;
      applyCam();
      if (t < 1) requestAnimationFrame(step);
      else saveCam();
    }
    requestAnimationFrame(step);
  }

  function fit() {
    const xs = Object.values(positions).map((p) => p.x);
    const ys = Object.values(positions).map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs) + NODE_W;
    const minY = Math.min(...ys), maxY = Math.max(...ys) + NODE_H;
    const vw = viewport.clientWidth, vh = viewport.clientHeight - 50;
    const fitK = Math.min((vw - 80) / (maxX - minX), (vh - 80) / (maxY - minY));
    const MIN_READABLE = 0.5; // below this the box text becomes hard to read
    if (fitK >= MIN_READABLE) {
      const k = Math.min(1.2, fitK);
      animateCam({ x: (vw - (maxX - minX) * k) / 2 - minX * k, y: (vh - (maxY - minY) * k) / 2 - minY * k + 10, k });
    } else {
      // Too big to fit legibly: show the start of the road at a readable size instead.
      animateCam({ x: 40 - minX * MIN_READABLE, y: 70 - minY * MIN_READABLE, k: MIN_READABLE });
    }
  }

  function resetLayout() {
    positions = { ...defaultPositions };
    store.set(K('positions_v2'), {});
    for (const id of Object.keys(cardPositions)) delete cardPositions[id];
    store.set(K('cardPositions'), {});
    for (const id of Object.keys(cards)) closeCard(id);
    for (const t of topics) {
      nodeEls[t.id].style.left = positions[t.id].x + 'px';
      nodeEls[t.id].style.top = positions[t.id].y + 'px';
      placeAttachments(t.id);
    }
    drawEdges();
    fit();
  }

  function highlight(query) {
    const q = query.trim().toLowerCase();
    for (const t of topics) {
      const hit = q && (t.title + ' ' + t.summary + ' ' + (t.keywords || '')).toLowerCase().includes(q);
      nodeEls[t.id].classList.toggle('hit', !!hit);
      nodeEls[t.id].classList.toggle('dim', !!q && !hit);
    }
  }

  function goTo(id, k = 1) {
    const p = positions[id];
    const vw = viewport.clientWidth, vh = viewport.clientHeight;
    animateCam({ x: vw / 2 - (p.x + NODE_W / 2) * k, y: vh / 2 - (p.y + NODE_H / 2) * k, k });
  }

  applyCam();
  drawEdges();
  refreshDone();
  let fittedOnce = !!store.get(K('camera'), null);

  return {
    fit,
    resetLayout,
    refreshDone,
    highlight,
    goTo,
    /** Call when the page becomes visible: the first time, fit the roadmap to the screen. */
    shown() {
      if (!fittedOnce && viewport.clientWidth > 0) { fittedOnce = true; fit(); }
    },
    openTopic: (id) => { if (!openCard) return; if (cards[id]) focusCard(id); else toggleCard(id); },
    nodeEl: (id) => nodeEls[id],
    zoomIn: () => zoomAt(1.2, viewport.clientWidth / 2, viewport.clientHeight / 2),
    zoomOut: () => zoomAt(1 / 1.2, viewport.clientWidth / 2, viewport.clientHeight / 2),
  };
}
