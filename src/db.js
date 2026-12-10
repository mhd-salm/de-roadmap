// Database engine helpers. No DOM code here so the verify script can reuse it in Node.
import { PGlite } from '@electric-sql/pglite';
import { SEED_SQL } from './seed.js';

/** Run one or more SQL statements and return normalized result sets. */
export async function runSql(db, sql) {
  const started = performance.now();
  const results = await db.exec(sql, { rowMode: 'array' });
  const ms = performance.now() - started;
  return {
    ms,
    sets: results.map((r) => ({
      fields: r.fields.map((f) => f.name),
      rows: r.rows,
    })),
  };
}

/** The result set a learner "sees": the last statement that returned columns, else the last one. */
export function lastSet(sets) {
  for (let i = sets.length - 1; i >= 0; i--) if (sets[i].fields.length) return sets[i];
  return sets[sets.length - 1] || { fields: [], rows: [] };
}

// ---------- isolated sandbox for challenges ----------
let templatePromise = null;

/** A seeded in-memory database that is never modified; challenges run on clones of it. */
export function getTemplate() {
  if (!templatePromise) {
    templatePromise = (async () => {
      const db = await PGlite.create();
      await db.exec(SEED_SQL);
      return db;
    })();
  }
  return templatePromise;
}

/** Run SQL on a fresh copy of the sample database, optionally followed by a check query. */
export async function runIsolated(sql, checkSql) {
  const template = await getTemplate();
  const db = await template.clone();
  try {
    const { sets } = await runSql(db, sql);
    if (checkSql) {
      const check = await runSql(db, checkSql);
      return lastSet(check.sets);
    }
    return lastSet(sets);
  } finally {
    await db.close().catch(() => {});
  }
}

// ---------- comparing results ----------
function normValue(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'bigint') return Number(v).toFixed(4);
  if (typeof v === 'number') return v.toFixed(4);
  if (v instanceof Date) return isNaN(v) ? 'Invalid' : v.toISOString();
  if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v).toFixed(4);
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function normRows(rows, ordered) {
  const out = rows.map((r) => JSON.stringify(r.map(normValue)));
  return ordered ? out : out.sort();
}

/** Compare a learner's result to the expected result. Returns { ok, message }. */
export function compareResults(got, expected, ordered = false) {
  if (got.fields.length !== expected.fields.length) {
    return {
      ok: false,
      message: `Your result has ${got.fields.length} column(s) but ${expected.fields.length} were expected (${expected.fields.join(', ')}).`,
    };
  }
  if (got.rows.length !== expected.rows.length) {
    return {
      ok: false,
      message: `Your result has ${got.rows.length} row(s) but ${expected.rows.length} were expected.`,
    };
  }
  const a = normRows(got.rows, ordered);
  const b = normRows(expected.rows, ordered);
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      if (ordered && normRows(got.rows, false).join() === normRows(expected.rows, false).join()) {
        return { ok: false, message: 'You have the right rows, but in the wrong order. Check your ORDER BY.' };
      }
      return { ok: false, message: `Row values differ from the expected answer (first difference at row ${i + 1}).` };
    }
  }
  return { ok: true, message: 'Correct! Your result matches the expected answer.' };
}

export function formatValue(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) {
    if (isNaN(v)) return 'Invalid date';
    const iso = v.toISOString();
    return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso.replace('T', ' ').replace('.000Z', 'Z');
  }
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}
