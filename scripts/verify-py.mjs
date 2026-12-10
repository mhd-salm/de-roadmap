// Runs every Python example and challenge solution with a local Python (same pandas version as Pyodide)
// and reports problems. Usage: PYTHON=path/to/python node scripts/verify-py.mjs
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseTopic } from '../src/parse.js';
import { CSV_FILES } from '../src/sample_data.js';
import { loadStageLessons } from './lessons.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '../src/content/python');
const files = readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
const topics = files.map((f) => parseTopic(readFileSync(join(dir, f), 'utf8'), f));
const stageLessons = loadStageLessons('python');
const only = process.argv[2];
const tmp = mkdtempSync(join(tmpdir(), 'pyverify-'));
const dataDir = join(tmp, 'data');
mkdirSync(dataDir);
for (const [n, csv] of Object.entries(CSV_FILES)) writeFileSync(join(dataDir, n + '.csv'), csv);

const ids = new Set(topics.map((t) => t.id));
const orders = new Set();
let problems = 0;
const jobs = [];
for (const t of topics) {
  if (orders.has(t.order)) { console.log(`✗ duplicate order ${t.order} (${t.id})`); problems++; }
  orders.add(t.order);
  for (const p of t.prereqs) if (!ids.has(p)) { console.log(`✗ ${t.id}: unknown prereq ${p}`); problems++; }
  if (only && t.id !== only) continue;
  t.examples.forEach((ex, i) => jobs.push({ key: `${t.id} example ${i + 1} "${ex.title}"`, code: ex.sql, expect_error: /\bfails\b/i.test(ex.explain) }));
  t.challenges.forEach((c, i) => jobs.push({ key: `${t.id} challenge ${i + 1}`, code: c.solution, check: c.check || null }));
}
for (const l of stageLessons) {
  const t = l.topic;
  for (const pr of l.problems) { console.log(`✗ ${l.file}: ${pr}`); problems++; }
  if (!t || (only && t.id !== only && l.stage !== only)) continue;
  t.examples.forEach((ex, i) => jobs.push({ key: `${l.file} example ${i + 1} "${ex.title}"`, code: ex.sql, expect_error: /fails/i.test(ex.explain) }));
  t.challenges.forEach((c, i) => jobs.push({ key: `${l.file} challenge ${i + 1}`, code: c.solution, check: c.check || null }));
}
const specPath = join(tmp, 'jobs.json');
writeFileSync(specPath, JSON.stringify({ data_dir: dataDir.split(String.fromCharCode(92)).join('/'), jobs }));
const out = execFileSync(process.env.PYTHON || 'python', [join(here, 'pyrun.py'), specPath], { encoding: 'utf8', maxBuffer: 64 << 20 });
for (const r of JSON.parse(out)) {
  if (r.error && !r.expect_error) { console.log(`✗ ${r.key}: ${r.error}`); problems++; }
  else if (!r.error && r.expect_error) { console.log(`✗ ${r.key}: expected an error but it ran fine`); problems++; }
  else if (!r.deterministic) { console.log(`✗ ${r.key}: output differs between runs`); problems++; }
  if (process.env.SHOW) console.log(`--- ${r.key}\n${r.stdout}${r.text ? '=> ' + r.text + '\n' : ''}${r.check != null ? '[check] ' + r.check : ''}${r.error ? '[error] ' + r.error + '\n' : ''}`);
}
console.log(`\n${topics.length} Python topics + ${stageLessons.length} stage lessons, ${jobs.length} snippets checked, ${problems} problem(s).`);
process.exit(problems ? 1 : 0);
