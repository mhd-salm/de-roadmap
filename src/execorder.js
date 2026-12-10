// "Which runs first?" visual: the order you WRITE code vs the order it actually RUNS.
// One widget, many configs: the SQL query order, and a few Python lessons where run order surprises people.
import { el } from './ui.js';

// A config is { note, leftHead, rightHead, foot, extraIcon, steps:[{name, tag, what, extra}], lines:[[code, stepNumbers]] }.
// In `lines`, a line can run in several steps (for example a for-loop header), so the second item is an array.

const SQL = {
  note: 'You write SELECT first, but the database runs it fifth. Click any line or step, or press Play.',
  leftHead: '✍️ How you write it', rightHead: '⚙️ How the database runs it',
  foot: 'Row counts are example numbers for this sample query.',
  extraIcon: '🏷',
  steps: [
    { name: 'FROM / JOIN', tag: '100 rows', what: 'Pick the table (and join others). Everything starts here as the full set of rows.', extra: 'Table aliases are created here, so every later step can use them.' },
    { name: 'WHERE', tag: '60 rows', what: 'Throw away single rows that fail the condition, before anything is grouped.', extra: 'Cannot use SELECT aliases or aggregates like COUNT(*): they do not exist yet.' },
    { name: 'GROUP BY', tag: '6 groups', what: 'Put the surviving rows into buckets, one bucket per value (per category here).', extra: 'Cannot use SELECT aliases by rule, though PostgreSQL lets you write one as a shortcut.' },
    { name: 'HAVING', tag: '3 groups', what: 'Throw away whole groups that fail the test.', extra: 'Aggregates like COUNT(*) are allowed. SELECT aliases still are not.' },
    { name: 'SELECT', tag: '3 rows', what: 'Only now are the output columns worked out and given their aliases.', extra: 'Aliases are born here, so only steps 7 and 8 can see them.' },
    { name: 'DISTINCT', tag: 'optional', skip: true, what: 'Remove duplicate output rows. This sample query does not use it, but it sits right after SELECT.', extra: 'Works on the finished output columns.' },
    { name: 'ORDER BY', tag: '3 rows', what: 'Sort the result.', extra: 'Runs after SELECT, so it can use aliases such as n.' },
    { name: 'LIMIT / OFFSET', tag: '3 rows', what: 'Keep only the first rows of the sorted result.', extra: 'Last, so it cuts the already sorted rows.' },
  ],
  lines: [
    ['SELECT category, COUNT(*) AS n', [5]], ['FROM products', [1]], ['WHERE price > 10', [2]], ['GROUP BY category', [3]],
    ['HAVING COUNT(*) > 2', [4]], ['ORDER BY n DESC', [7]], ['LIMIT 3;', [8]],
  ],
};

const PY = {
  'py-basics': {
    note: 'The right-hand side of = runs first. The name only gets attached at the very end. Click a step or press Play.',
    steps: [
      { name: 'b * 2', tag: 'first', what: 'Multiplication binds tighter than +, so it is worked out before the addition.', extra: 'With a = 1 and b = 5 this gives 10.' },
      { name: 'a + (that result)', tag: 'second', what: 'The addition uses the result of step 1.', extra: 'Now the value is 11.' },
      { name: 'x = …', tag: 'last', what: 'Only now is the name x attached to the finished value 11.', extra: 'If the right side raises an error, x is never created or changed.' },
    ],
    lines: [['x = a + b * 2', [1, 2, 3]]],
  },
  'py-control': {
    note: 'A for loop does its setup once, then repeats the body. The else block belongs to the loop, not to the if.',
    steps: [
      { name: 'Evaluate the sequence', tag: 'once', what: 'nums is looked at once, before the first pass.', extra: 'Changing the list size while looping can skip items.' },
      { name: 'Take the next item', tag: 'each pass', what: 'n is set to the next value from nums.', extra: 'When nothing is left, the loop ends and jumps to the else block (step 5).' },
      { name: 'Run the body', tag: 'each pass', what: 'The indented lines run. Here: test n > 3 and break if true.', extra: 'break leaves the loop at once and skips else.' },
      { name: 'Go back to step 2', tag: 'repeat', what: 'The loop jumps back for the next item.', extra: 'continue also jumps straight here.' },
      { name: 'else block', tag: 'no break only', what: 'Runs only when the loop finished all its items without hitting break.', extra: 'Useful for "search and report if not found".' },
    ],
    lines: [['for n in nums:', [1, 2, 4]], ['    if n > 3:', [3]], ['        break', [3]], ['else:', [5]], ['    print("none over 3")', [5]]],
  },
  'py-functions': {
    note: 'Defining a function and calling it are two different moments. Click a step or press Play.',
    steps: [
      { name: 'def runs', tag: 'once', what: 'Python evaluates the default 1 + 1 right now, once, and stores the function. The body does NOT run yet.', extra: 'That is why a default like [] is shared between calls.' },
      { name: 'Call: evaluate arguments', tag: 'each call', what: 'The name add is looked up, then the arguments are evaluated left to right: 2, then 3 + 4 = 7.', extra: 'Arguments are fully worked out before the function starts.' },
      { name: 'Bind parameters', tag: 'each call', what: 'A fresh local scope is made and a = 2, b = 7.', extra: 'Missing arguments fall back to the stored defaults.' },
      { name: 'Run the body', tag: 'each call', what: 'total = a + b gives 9.', extra: 'Names created here are local to this call.' },
      { name: 'return', tag: 'each call', what: 'The value 9 is handed back and the local scope disappears.', extra: 'No return means None is handed back.' },
      { name: 'Assign result', tag: 'last', what: 'Now result = 9 happens.', extra: 'The assignment is the last thing on that line.' },
    ],
    lines: [['def add(a, b=1 + 1):', [1]], ['    total = a + b', [4]], ['    return total', [5]], ['result = add(2, 3 + 4)', [2, 3, 6]]],
  },
  'py-comprehensions': {
    note: 'Like SELECT in SQL, the expression is written first but runs later. Click a step or press Play.',
    steps: [
      { name: 'Evaluate nums', tag: 'once', what: 'The thing after "in" is evaluated once and an iterator is made from it.', extra: 'The loop variable x lives only inside the comprehension.' },
      { name: 'Take the next x', tag: 'each item', what: 'x is set to the next value from nums.', extra: 'Repeats until nums is exhausted.' },
      { name: 'Test the if', tag: 'each item', what: 'x > 1 is tested. If false, this item is skipped and we go back to step 2.', extra: 'The filter runs before the expression.' },
      { name: 'Evaluate x * 2', tag: 'kept items', what: 'The expression at the front runs only for items that passed.', extra: 'So an expensive expression is skipped for rejected items.' },
      { name: 'Collect', tag: 'each kept item', what: 'The value is added to the new list (a generator expression would hand it out lazily instead).', extra: 'With ( ) instead of [ ], nothing runs until you ask for the next value.' },
    ],
    lines: [['[x * 2', [4, 5]], ['  for x in nums', [1, 2]], ['  if x > 1]', [3]]],
  },
  'py-errors': {
    note: 'Which blocks run depends on whether an error happens. The finally block always runs, and always last.',
    steps: [
      { name: 'try block', tag: 'always starts', what: 'Lines run one by one. At the first error the rest of the try block is skipped.', extra: 'No error means we skip to else (step 3).' },
      { name: 'except block', tag: 'on a matching error', what: 'Python looks for an except that matches the error and runs it.', extra: 'If nothing matches, the error keeps travelling up after finally runs.' },
      { name: 'else block', tag: 'no error only', what: 'Runs only if the try block finished without an error.', extra: 'Errors raised in else are NOT caught by the except above.' },
      { name: 'finally block', tag: 'always, last', what: 'Runs no matter what: success, caught error, uncaught error or even a return.', extra: 'The right place to close or clean up.' },
    ],
    lines: [['try:', [1]], ['    n = int(text)', [1]], ['except ValueError:', [2]], ['    n = 0', [2]], ['else:', [3]], ['    print("ok")', [3]], ['finally:', [4]], ['    print("done")', [4]]],
  },
  'py-files': {
    note: 'A with block guarantees cleanup. The close happens at the end even if the body fails.',
    steps: [
      { name: 'open(path)', tag: 'first', what: 'The file is opened and the result is kept ready.', extra: 'FileNotFoundError is raised here if the path is wrong, and the body never runs.' },
      { name: 'Enter: bind f', tag: 'second', what: 'The with block starts and f is set to the open file.', extra: 'f exists after the block too, but it is closed.' },
      { name: 'Run the body', tag: 'third', what: 'Your indented lines run, for example reading all the lines.', extra: 'If one raises an error, we still go to step 4.' },
      { name: 'Exit: close the file', tag: 'always, last', what: 'The file is closed automatically, on success or on error.', extra: 'No need to write f.close() yourself.' },
    ],
    lines: [['with open(path) as f:', [1, 2]], ['    rows = f.readlines()', [3]], ['# the file closes here', [4]]],
  },
  'py-modules': {
    note: 'The first import runs the module file once. After that, Python reuses the saved copy.',
    steps: [
      { name: 'Look in the cache', tag: 'each import', what: 'Python checks sys.modules to see if helpers was already imported.', extra: 'If it was, it skips straight to step 4.' },
      { name: 'Find and run the file', tag: 'first import only', what: 'helpers.py is found on sys.path and its top-level code runs once, top to bottom.', extra: 'A print at the top of helpers.py shows up exactly once.' },
      { name: 'Save in the cache', tag: 'first import only', what: 'The finished module object is stored in sys.modules.', extra: 'Importing it again anywhere gives the same object.' },
      { name: 'Bind the name', tag: 'each import', what: 'The name helpers in your file now points at the module.', extra: 'import helpers as h would bind h instead.' },
      { name: 'Use it', tag: 'later', what: 'helpers.greet() looks greet up inside the module and calls it.', extra: 'The module code does not run again.' },
    ],
    lines: [['import helpers', [1, 2, 3, 4]], ['helpers.greet()', [5]]],
  },
  'py-oop': {
    note: 'Defining a class and creating an object happen at different times. Click a step or press Play.',
    steps: [
      { name: 'class body runs', tag: 'once', what: 'When Python reaches class Point, it runs the body once and builds the class, including the method definitions.', extra: 'The methods are only defined here, not called.' },
      { name: 'Point(1, 2) is called', tag: 'each object', what: 'Python creates a new empty object first.', extra: 'You almost never write this step yourself (it is __new__).' },
      { name: '__init__ runs', tag: 'each object', what: 'The empty object is passed in as self together with 1 and 2, and sets self.x and self.y.', extra: 'A dataclass writes this __init__ for you.' },
      { name: 'Assign p', tag: 'last', what: 'The finished object is handed back and the name p is attached to it.', extra: 'p = Point(1, 2) is the last thing on that line.' },
    ],
    lines: [['class Point:', [1]], ['    def __init__(self, x, y):', [3]], ['        self.x = x', [3]], ['p = Point(1, 2)', [2, 4]]],
  },
};

/** The "which runs first?" panel for a lesson id, or null. `lang` is 'sql' or 'python'. */
export function orderWidgetFor(id, lang) {
  if (lang === 'sql') {
    const start = { select: 1, where: 2, 'group-by': 3, 'order-limit': 7 }[id];
    return start ? orderWidget(SQL, start) : null;
  }
  return PY[id] ? orderWidget({ leftHead: '✍️ How you write it', rightHead: '⚙️ How Python runs it', extraIcon: '💡', foot: '', ...PY[id] }, 1) : null;
}

function orderWidget(cfg, start = 1) {
  let sel = start, timer = null;
  const steps = cfg.steps;
  const last = steps.length;

  const writtenRows = cfg.lines.map(([text, ns], i) => {
    const m = /^(\s*)(\S+)(.*)$/s.exec(text);
    const row = el('button', { class: 'eo-line', title: 'Click to see when this runs', onclick: () => { stop(); pick(ns[0]); } },
      el('span', { class: 'eo-pos' }, String(i + 1)),
      el('code', {}, m[1], el('b', {}, m[2]), m[3]),
      el('span', { class: 'eo-run' }, `runs #${ns.join(', ')}`));
    row._ns = ns;
    return row;
  });
  const runRows = steps.map((s, i) => {
    const r = el('button', { class: 'eo-step' + (s.skip ? ' skip' : ''), onclick: () => { stop(); pick(i + 1); } },
      el('span', { class: 'eo-n' }, String(i + 1)), el('span', { class: 'eo-name' }, s.name), el('span', { class: 'eo-rows' }, s.tag || ''));
    r._ns = [i + 1];
    return r;
  });
  const title = el('b', {});
  const what = el('div', { class: 'eo-what' });
  const extra = el('div', { class: 'eo-alias' });
  const detail = el('div', { class: 'eo-detail' }, title, what, extra);
  const playBtn = el('button', { class: 'small', onclick: () => (timer ? stop() : play()) }, '▶ Play the order');

  function pick(n) {
    sel = n;
    const s = steps[n - 1];
    for (const b of [...writtenRows, ...runRows]) b.classList.toggle('on', b._ns.includes(n));
    title.textContent = `${n}. ${s.name}`;
    what.textContent = s.what;
    extra.textContent = `${cfg.extraIcon} ${s.extra}`;
  }
  function stop() { clearInterval(timer); timer = null; playBtn.textContent = '▶ Play the order'; }
  function play() {
    stop();
    pick(1);
    playBtn.textContent = '⏸ Stop';
    timer = setInterval(() => { if (!root.isConnected || sel >= last) return stop(); pick(sel + 1); }, 1500);
  }

  const root = el('div', { class: 'eo' },
    el('div', { class: 'eo-head' }, el('b', {}, '⏱ Which part runs first?'), playBtn),
    el('p', { class: 'muted eo-note' }, cfg.note),
    el('div', { class: 'eo-cols' },
      el('div', { class: 'eo-col' }, el('div', { class: 'eo-h' }, cfg.leftHead), ...writtenRows),
      el('div', { class: 'eo-col' }, el('div', { class: 'eo-h' }, cfg.rightHead), ...runRows)),
    detail,
    cfg.foot ? el('div', { class: 'muted eo-foot' }, cfg.foot) : null);
  pick(start);
  return root;
}
