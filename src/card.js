// Detail card for one topic: tabs for learning, examples, practice, quiz, mistakes, and study.
// The same card works for SQL, Python and the other roadmap pages; an "engine" decides how code runs.
import { marked } from 'marked';
import { el, store, escapeHtml } from './ui.js';
import { createEditor } from './editor.js';
import { orderWidgetFor } from './execorder.js';

const LEVEL_LABEL = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', expert: 'Expert', tool: 'Library / Tool' };

const SQL_KW = new Set(`select from where and or not in is null as on join inner left right full outer cross natural using group by having order asc desc limit offset fetch first next rows row only distinct
insert into values update set delete returning create table drop alter add column constraint primary key foreign references unique check default index view materialized
case when then else end union all intersect except with recursive over partition window begin commit rollback savepoint release transaction exists any some between like ilike
true false if cascade restrict function returns language return declare trigger for each execute procedure new old type serial integer int bigint smallint numeric decimal text varchar char
boolean date timestamp timestamptz interval jsonb json uuid real double precision explain analyze lateral filter nulls coalesce nullif cast refresh concurrently replace temp temporary
sequence rename to of do nothing conflict generated always identity isolation level read committed serializable repeatable buffers costs format vacuum lock share mode plpgsql`.split(/\s+/));

const PY_KW = new Set(`False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case self`.split(/\s+/));
const PY_BUILTIN = new Set(`print len range int float str bool list dict set tuple type isinstance sum min max sorted enumerate zip map filter open abs round any all reversed super repr input iter next hasattr getattr setattr object Exception ValueError TypeError KeyError IndexError ZeroDivisionError FileNotFoundError`.split(/\s+/));

/** Tiny SQL syntax highlighter for static code blocks. */
export function highlightSql(code) {
  const re = /(--[^\n]*)|('(?:[^']|'')*')|(\$\$[\s\S]*?\$\$)|("(?:[^"])*")|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|([\s\S])/g;
  let out = '';
  let m;
  while ((m = re.exec(code))) {
    if (m[1]) out += `<span class="tk-com">${escapeHtml(m[1])}</span>`;
    else if (m[2]) out += `<span class="tk-str">${escapeHtml(m[2])}</span>`;
    else if (m[3]) out += `<span class="tk-body">${escapeHtml(m[3])}</span>`;
    else if (m[4]) out += `<span class="tk-id">${escapeHtml(m[4])}</span>`;
    else if (m[5]) out += `<span class="tk-num">${m[5]}</span>`;
    else if (m[6]) out += SQL_KW.has(m[6].toLowerCase()) ? `<span class="tk-kw">${m[6]}</span>` : escapeHtml(m[6]);
    else out += escapeHtml(m[7]);
  }
  return out;
}

/** Tiny Python syntax highlighter for static code blocks. */
export function highlightPy(code) {
  const re = /(#[^\n]*)|([rbfRBF]{0,2}"""[\s\S]*?"""|[rbfRBF]{0,2}'''[\s\S]*?'''|[rbfRBF]{0,2}"(?:\\.|[^"\\\n])*"|[rbfRBF]{0,2}'(?:\\.|[^'\\\n])*')|(@[A-Za-z_][\w.]*)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)|([\s\S])/g;
  let out = '';
  let m;
  while ((m = re.exec(code))) {
    if (m[1]) out += `<span class="tk-com">${escapeHtml(m[1])}</span>`;
    else if (m[2]) out += `<span class="tk-str">${escapeHtml(m[2])}</span>`;
    else if (m[3]) out += `<span class="tk-id">${escapeHtml(m[3])}</span>`;
    else if (m[4]) out += `<span class="tk-num">${m[4]}</span>`;
    else if (m[5]) out += PY_KW.has(m[5]) ? `<span class="tk-kw">${m[5]}</span>` : PY_BUILTIN.has(m[5]) ? `<span class="tk-id">${m[5]}</span>` : escapeHtml(m[5]);
    else out += escapeHtml(m[6]);
  }
  return out;
}

export function highlight(code, lang) {
  if (lang === 'python' || lang === 'py') return highlightPy(code);
  if (!lang || lang === 'sql') return highlightSql(code);
  return escapeHtml(code);
}

const renderer = new marked.Renderer();
renderer.code = ({ text, lang }) => `<pre class="code">${highlight(text, lang)}</pre>`;
renderer.link = ({ href, text }) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
marked.setOptions({ renderer });
export const md = (s) => marked.parse(s || '');
const mdInline = (s) => md(s).replace(/^<p>|<\/p>\s*$/g, '');

/**
 * engine: {
 *   lang: 'sql' | 'python',
 *   exampleNote, practiceNote: strings shown at the top of those tabs,
 *   runExample(code) -> Promise<Element>,
 *   check(userCode, challenge, cache) -> Promise<{ ok, message, el }>,
 *   openInLab(code, { runNow }),
 * }
 */
export function createCardFactory({ topics, engine, onProgress, progressKey = 'progress', notesPrefix = 'notes.', draftPrefix = 'draft.' }) {
  const byId = Object.fromEntries(topics.map((t) => [t.id, t]));
  const progress = () => store.get(progressKey, {});

  function isDone(id) {
    return !!progress()[id]?.done;
  }

  function setProgress(id, patch) {
    const p = progress();
    p[id] = { ...(p[id] || {}), ...patch };
    store.set(progressKey, p);
    onProgress();
  }

  function codeBlock(code) {
    return el('pre', { class: 'code', html: highlight(code, engine?.lang) });
  }

  function openCard(id, close, gotoTopic) {
    const t = byId[id];
    const body = el('div', { class: 'card-body' });
    const tabs = [
      ['learn', '📖 Learn', () => learnTab(t)],
      t.examples.length && engine ? ['examples', `🧪 Examples (${t.examples.length})`, () => examplesTab(t)] : null,
      t.challenges.length && engine ? ['practice', `🎯 Practice (${t.challenges.length})`, () => practiceTab(t)] : null,
      t.quiz.length ? ['quiz', `🧠 Quiz (${t.quiz.length})`, () => quizTab(t)] : null,
      t.mistakes.length ? ['mistakes', '⚠️ Mistakes', () => mistakesTab(t)] : null,
      ['study', '📚 How to study', () => studyTab(t)],
    ].filter(Boolean);
    const built = {};
    const tabBar = el('div', { class: 'card-tabs' });
    // Remember the tab and scroll position of every tab, even after the card is closed.
    const viewKey = `${draftPrefix}view.${id}`;
    const view = store.get(viewKey, {});
    const scrollAt = { ...(view.scroll || {}) };   // tab key -> scrollTop
    let current = null, viewTimer;
    const saveView = () => { if (current) scrollAt[current] = body.scrollTop; store.set(viewKey, { tab: current, scroll: scrollAt }); };
    body.addEventListener('scroll', () => { clearTimeout(viewTimer); viewTimer = setTimeout(saveView, 250); });
    function restoreScroll(y) {
      let tries = 0;   // a new card is not in the page yet, so wait until it has a height
      const tick = () => { if (body.isConnected && body.clientHeight > 0) body.scrollTop = y; else if (tries++ < 40) requestAnimationFrame(tick); };
      tick();
    }
    function show(key) {
      if (current) scrollAt[current] = body.scrollTop;
      current = key;
      tabBar.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.k === key));
      body.innerHTML = '';
      if (!built[key]) built[key] = tabs.find((x) => x[0] === key)[2]();
      body.append(built[key]);
      restoreScroll(scrollAt[key] || 0);
      store.set(viewKey, { tab: current, scroll: scrollAt });
    }
    for (const [k, label] of tabs) tabBar.append(el('button', { 'data-k': k, onclick: () => show(k) }, label));

    const doneBtn = el('button', { class: 'done-btn' });
    const renderDone = () => {
      doneBtn.textContent = isDone(id) ? '✓ Completed' : 'Mark as complete';
      doneBtn.classList.toggle('is-done', isDone(id));
    };
    doneBtn.addEventListener('click', () => { setProgress(id, { done: !isDone(id) }); renderDone(); });
    renderDone();

    // Full screen: the card sits inside the zoomed canvas, so move it to <body> while it is full, then put it back.
    // In full screen the lesson text is the main column. If the lesson has visual material (tables, diagrams, the
    // syntax box, the "which runs first" widget) it is lifted into a side panel on the right, and put back on exit.
    let home = null, split = null, lifted = [];
    const onKey = (e) => { if (!card.isConnected) return document.removeEventListener('keydown', onKey, true); if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); toggleFull(); } };
    function enterSplit() {
      if (window.innerWidth < 900) return;   // too narrow for two columns
      if (!built.learn) built.learn = tabs.find((x) => x[0] === 'learn')[2]();
      const found = [];
      const syn = [...built.learn.querySelectorAll('h3')].find((h) => h.textContent.trim() === 'Syntax');
      if (syn) found.push(['Syntax', syn.parentElement]);
      built.learn.querySelectorAll('.eo').forEach((n) => found.push(['Interactive', n]));
      built.learn.querySelectorAll('.md table').forEach((n) => found.push(['Table', n]));
      built.learn.querySelectorAll('.md img, .md svg').forEach((n) => found.push(['Diagram', n]));
      if (!found.length) return;             // nothing visual: the text gets the full width
      const side = el('div', { class: 'side-pane' }, el('div', { class: 'pane-label' }, '🧩 Diagrams & reference'));
      for (const [label, node] of found) {
        const ph = document.createComment('lifted');
        node.replaceWith(ph);
        lifted.push([ph, node]);
        side.append(el('div', { class: 'side-item' }, el('div', { class: 'side-cap' }, label), node.tagName === 'TABLE' ? el('div', { class: 'side-scroll' }, node) : node));
      }
      const bar = el('div', { class: 'split-bar', title: 'Drag to resize' });
      split = el('div', { class: 'card-split-wrap' });
      const main = el('div', { class: 'split-main' });
      split.append(main, bar, side);
      split.style.setProperty('--side-width', store.get('cardSide', 38) + '%');
      bar.addEventListener('pointerdown', (e) => {
        bar.setPointerCapture(e.pointerId);
        const move = (ev) => {
          const r = split.getBoundingClientRect();
          const pct = Math.min(60, Math.max(22, ((r.right - ev.clientX) / r.width) * 100));
          split.style.setProperty('--side-width', pct + '%'); store.set('cardSide', Math.round(pct));
        };
        const up = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); };
        bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up);
      });
      card.insertBefore(split, body);
      main.append(tabBar, body);
      card.classList.add('card-split');
    }
    function leaveSplit() {
      if (!split) return;
      card.insertBefore(tabBar, split); card.insertBefore(body, split);
      for (const [ph, node] of lifted) ph.replaceWith(node);
      lifted = [];
      split.remove(); split = null;
      card.classList.remove('card-split');
    }
    function toggleFull() {
      if (!home) {
        home = { parent: card.parentNode, next: card.nextSibling };
        document.body.append(card);
        card.classList.add('card-full');
        document.addEventListener('keydown', onKey, true);
        enterSplit();
      } else {
        document.removeEventListener('keydown', onKey, true);
        leaveSplit();
        card.classList.remove('card-full');
        if (home.parent?.isConnected) home.parent.insertBefore(card, home.next); else card.remove();
        home = null;
      }
      fullBtn.textContent = home ? '⤡ Exit full screen' : '⤢ Full screen';
    }
    const fullBtn = el('button', { class: 'full-btn', title: 'Full screen (Esc to exit)', onclick: toggleFull }, '⤢ Full screen');

    const idx = topics.indexOf(t);
    const next = topics[idx + 1];
    const card = el('div', { class: `card ${t.level}` },
      el('div', { class: 'card-head', title: 'Drag to move this card' },
        // Close button first (left), so it stays reachable even when the card is wider than the visible canvas.
        el('button', { class: 'icon card-close', title: 'Close (Esc)', onclick: close }, '✕'),
        el('div', { class: 'card-head-title' },
          el('div', { class: 'card-level' }, `${String(idx + 1).padStart(2, '0')} · ${t.group || LEVEL_LABEL[t.level] || ''}`),
          el('h2', {}, (t.icon ? t.icon + ' ' : '') + t.title)),
        el('div', { class: 'card-head-actions' }, fullBtn, doneBtn)),
      tabBar,
      body,
      el('div', { class: 'card-foot' },
        t.prereqs?.length ? el('span', {}, 'Builds on: ', t.prereqs.filter((p) => byId[p]).map((p) => el('a', { href: '#', onclick: (e) => { e.preventDefault(); gotoTopic(p); } }, byId[p].title))) : el('span', {}, idx === 0 ? 'Start here!' : ''),
        next ? el('a', { href: '#', class: 'next', onclick: (e) => { e.preventDefault(); gotoTopic(next.id); } }, `Next: ${next.title} →`) : el('span', {}, '🏁 Last topic on this page')),
    );
    show(tabs.some((x) => x[0] === view.tab) ? view.tab : 'learn');
    return card;
  }

  // ---------- tabs ----------
  function learnTab(t) {
    return el('div', { class: 'tab learn' },
      el('p', { class: 'lead' }, t.summary),
      el('div', { class: 'md', html: md(t.explain) }),
      engine ? orderWidgetFor(t.id, engine.lang) : null,
      t.analogy ? el('div', { class: 'callout analogy' }, el('b', {}, '💡 Think of it like this'), el('div', { class: 'md', html: md(t.analogy) })) : null,
      t.syntax ? el('div', {}, el('h3', {}, 'Syntax'), codeBlock(t.syntax)) : null,
      t.realWorld ? el('div', { class: 'callout world' }, el('b', {}, '🌍 Where you use this as a data engineer'), el('div', { class: 'md', html: md(t.realWorld) })) : null,
      t.takeaways?.length ? el('div', { class: 'callout keys' }, el('b', {}, t.takeawaysTitle || '🔑 Key takeaways'), el('ul', {}, t.takeaways.map((k) => el('li', { html: mdInline(k) })))) : null,
    );
  }

  function examplesTab(t) {
    return el('div', { class: 'tab' },
      el('p', { class: 'muted' }, engine.exampleNote),
      t.examples.map((ex, i) => {
        const out = el('div', { class: 'inline-result' });
        return el('div', { class: 'example' },
          el('h3', {}, `${i + 1}. ${ex.title}`),
          codeBlock(ex.sql),
          el('div', { class: 'ex-actions' },
            el('button', { class: 'primary small', onclick: async () => {
              out.innerHTML = '<div class="muted">Running…</div>';
              try {
                const node = await engine.runExample(ex.sql);
                out.innerHTML = '';
                out.append(node);
              } catch (e) {
                out.innerHTML = '';
                out.append(el('div', { class: 'res-error' }, 'ERROR: ' + e.message));
              }
            } }, '▶ Run here'),
            el('button', { class: 'small', onclick: () => engine.openInLab(ex.sql) }, '↗ Open in Lab')),
          out,
          el('div', { class: 'md explain', html: md(ex.explain) }));
      }),
    );
  }

  function practiceTab(t) {
    const solved = () => progress()[t.id]?.solved || [];
    const counter = el('div', { class: 'practice-count' });
    const renderCount = () => { counter.textContent = `Solved ${solved().length} / ${t.challenges.length}`; };
    renderCount();
    const cache = {};
    return el('div', { class: 'tab' },
      el('p', { class: 'muted' }, engine.practiceNote),
      counter,
      t.challenges.map((c, i) => {
        const fb = el('div', { class: 'feedback' });
        const out = el('div', { class: 'inline-result' });
        const extra = el('div');
        const host = el('div', { class: 'ch-editor' });
        const key = `${draftPrefix}${t.id}.${i}`;
        const editor = createEditor(host, store.get(key, c.starter || ''), { onRun: () => check(), minHeight: '70px', language: engine.lang });
        let saveTimer;
        editor.view.dom.addEventListener('keyup', () => {
          clearTimeout(saveTimer);
          saveTimer = setTimeout(() => store.set(key, editor.get()), 400);
        });
        const box = el('div', { class: 'challenge' + (solved().includes(i) ? ' solved' : '') },
          el('h3', {}, `Task ${i + 1}`, el('span', { class: `diff d${c.difficulty || 1}` }, ['', 'Easy', 'Medium', 'Hard'][c.difficulty || 1])),
          el('div', { class: 'md', html: md(c.prompt) }),
          host,
          el('div', { class: 'ex-actions' },
            el('button', { class: 'primary small', onclick: () => check() }, '✓ Check (Ctrl+Enter)'),
            el('button', { class: 'small', onclick: () => { extra.innerHTML = ''; extra.append(el('div', { class: 'callout hint' }, el('b', {}, 'Hint: '), el('span', { html: mdInline(c.hint) }))); } }, '💡 Hint'),
            el('button', { class: 'small', onclick: () => { extra.innerHTML = ''; extra.append(el('div', { class: 'callout' }, el('b', {}, 'One correct answer:'), codeBlock(c.solution), c.explain ? el('div', { class: 'md', html: md(c.explain) }) : null)); } }, '👁 Show solution'),
            el('button', { class: 'small', onclick: () => engine.openInLab(editor.get() || c.solution, { runNow: false }) }, '↗ Open in Lab')),
          fb, extra, out);

        async function check() {
          const code = editor.get();
          if (!code.trim()) { fb.className = 'feedback bad'; fb.textContent = 'Write your answer first.'; return; }
          fb.className = 'feedback'; fb.textContent = 'Checking…';
          out.innerHTML = '';
          try {
            const res = await engine.check(code, c, cache, i);
            fb.className = 'feedback ' + (res.ok ? 'good' : 'bad');
            fb.textContent = (res.ok ? '🎉 ' : '✗ ') + res.message;
            if (res.el) out.append(res.el);
            if (res.ok) {
              box.classList.add('solved');
              const s = new Set(solved()); s.add(i);
              setProgress(t.id, { solved: [...s] });
              renderCount();
            }
          } catch (e) {
            fb.className = 'feedback bad';
            fb.textContent = '✗ ERROR: ' + e.message + (e.hint ? '  (Hint: ' + e.hint + ')' : '');
          }
        }
        return box;
      }),
    );
  }

  function quizTab(t) {
    let score = 0, answered = 0;
    const scoreEl = el('div', { class: 'practice-count' }, `Score: 0 / ${t.quiz.length}`);
    return el('div', { class: 'tab' }, scoreEl,
      t.quiz.map((q, qi) => {
        const why = el('div', { class: 'quiz-why' });
        const opts = el('div', { class: 'quiz-opts' });
        let done = false;
        q.options.forEach((o, oi) => {
          opts.append(el('button', { class: 'quiz-opt', html: mdInline(o), onclick: (e) => {
            if (done) return;
            done = true; answered++;
            const right = oi === q.answer;
            if (right) score++;
            opts.children[q.answer].classList.add('right');
            if (!right) e.currentTarget.classList.add('wrong');
            why.innerHTML = `<b>${right ? '✓ Correct.' : '✗ Not quite.'}</b> ` + mdInline(q.why);
            scoreEl.textContent = `Score: ${score} / ${t.quiz.length}` + (answered === t.quiz.length ? (score === t.quiz.length ? '  🏆 Perfect!' : '  (reopen the card to retry)') : '');
          } }));
        });
        return el('div', { class: 'quiz-q' }, el('div', { class: 'md q', html: md(`**Q${qi + 1}.** ` + q.q) }), opts, why);
      }),
    );
  }

  function mistakesTab(t) {
    return el('div', { class: 'tab' },
      t.mistakes.map((m) => el('div', { class: 'mistake' }, el('h3', {}, '⚠️ ' + m.title), el('div', { class: 'md', html: md(m.body) }))),
    );
  }

  function studyTab(t) {
    return el('div', { class: 'tab' },
      t.study?.length ? el('div', {}, el('h3', {}, 'A study plan for this topic'),
        el('ol', { class: 'study-steps' }, t.study.map((s) => el('li', { html: mdInline(s) })))) : null,
      el('h3', {}, 'Different ways to learn it'),
      el('div', { class: 'ways' },
        way('👀 Read', 'Read the Learn tab, then the official docs linked below. Write a 3-line summary in your own words on a sticky note.'),
        way('🔮 Predict, then run', 'Before running an example, write down what you think it will output. Then run it. Every surprise teaches you something.'),
        way('🛠 Break it', 'Change one thing in an example and explain why the output changed (or why it now fails).'),
        way('🗣 Teach it', 'Explain the topic out loud as if to a friend, without notes. Wherever you get stuck is a gap to fill.'),
        way('🎯 Drill', 'Solve the practice tasks without hints. Come back in 2 days and solve them again from a blank editor.'),
        way('🏗 Build', 'Use it in a small project of your own, e.g. a mini pipeline on the sample data or on a dataset you care about.'),
      ),
      t.resources?.length ? el('div', {}, el('h3', {}, 'Go deeper: trusted resources'),
        el('ul', { class: 'resources' }, t.resources.map((r) => el('li', {}, el('a', { href: r.url, target: '_blank', rel: 'noopener' }, r.label), r.note ? el('span', { class: 'muted' }, ' · ' + r.note) : null)))) : null,
    );
  }

  function way(title, text) {
    return el('div', { class: 'way' }, el('b', {}, title), el('p', {}, text));
  }

  return { openCard, isDone };
}
