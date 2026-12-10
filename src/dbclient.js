// Main-thread side of the database worker: every call returns a promise.
const worker = new Worker(new URL('./db.worker.js', import.meta.url), { type: 'module' });
let nextId = 1;
const pending = new Map();

worker.onmessage = ({ data: { id, result, error } }) => {
  const p = pending.get(id);
  if (!p) return;
  pending.delete(id);
  if (error) p.reject(Object.assign(new Error(error.message), error));
  else p.resolve(result);
};

function call(op, ...args) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, op, args });
  });
}

export const dbc = {
  open: (name, seedIfNew) => call('open', name, seedIfNew),
  close: () => call('close'),
  exec: (sql) => call('exec', sql),
  query: (sql) => call('query', sql),
  rollback: () => call('rollback'),
  /** Run SQL on a throwaway copy of the sample database (used by examples and practice checks). */
  isolated: (sql, check) => call('isolated', sql, check),
  warm: () => call('warm'),
};
