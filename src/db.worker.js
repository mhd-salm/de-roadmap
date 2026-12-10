// All PostgreSQL work runs here, in a Web Worker, so the page never freezes while SQL runs.
import { PGlite } from '@electric-sql/pglite';
import { SEED_SQL } from './seed.js';
import { runSql, runIsolated, getTemplate } from './db.js';

let lab = null; // the persistent Lab database (IndexedDB)

const ops = {
  async open(name, seedIfNew) {
    if (lab) await lab.close().catch(() => {});
    lab = null;
    const db = await PGlite.create(`idb://sqlmap-${name}`);
    if (seedIfNew) await db.exec(SEED_SQL);
    lab = db;
    return true;
  },
  async close() {
    if (lab) await lab.close().catch(() => {});
    lab = null;
    return true;
  },
  async exec(sql) {
    if (!lab) throw new Error('Database is not open yet.');
    return runSql(lab, sql);
  },
  async query(sql) {
    if (!lab) throw new Error('Database is not open yet.');
    return (await lab.query(sql)).rows;
  },
  async rollback() {
    if (lab) await lab.exec('ROLLBACK').catch(() => {});
    return true;
  },
  isolated: (sql, check) => runIsolated(sql, check),
  warm: async () => { await getTemplate(); return true; },
};

self.onmessage = async ({ data: { id, op, args } }) => {
  try {
    const result = await ops[op](...args);
    self.postMessage({ id, result });
  } catch (e) {
    self.postMessage({
      id,
      error: { message: e.message, position: e.position, hint: e.hint, detail: e.detail, code: e.code },
    });
  }
};
