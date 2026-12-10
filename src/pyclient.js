// Main-thread side of the Python worker. Python is only downloaded the first time it is needed.
let worker = null;
let nextId = 1;
const pending = new Map();
const statusListeners = new Set();
let lastStatus = 'not loaded';

function start() {
  worker = new Worker(new URL('./py.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.status) {
      lastStatus = data.status;
      statusListeners.forEach((fn) => fn(data.status));
      return;
    }
    const p = pending.get(data.id);
    if (!p) return;
    pending.delete(data.id);
    if (data.error) p.reject(new Error(data.error.message));
    else p.resolve(data.result);
  };
}

function call(op, ...args) {
  if (!worker) start();
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, op, args });
  });
}

export const pyc = {
  init: () => call('init'),
  /** Run code in the Lab's persistent session (variables survive between runs). */
  lab: (code) => call('lab', code),
  /** Run code in a fresh, throwaway namespace, then an optional check snippet. */
  isolated: (code, check) => call('isolated', code, check),
  reset: () => call('reset'),
  /** Kill a stuck program (e.g. an endless loop) by restarting the worker. */
  stop() {
    if (worker) worker.terminate();
    worker = null;
    for (const p of pending.values()) p.reject(new Error('Stopped. Python was restarted, so Lab variables were cleared.'));
    pending.clear();
    lastStatus = 'not loaded';
    statusListeners.forEach((fn) => fn('stopped'));
  },
  onStatus(fn) {
    statusListeners.add(fn);
    fn(lastStatus);
    return () => statusListeners.delete(fn);
  },
};
