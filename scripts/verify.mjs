// Runs every example and every challenge solution against the sample database and reports problems.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTopic } from '../src/parse.js';
import { loadStageLessons } from './lessons.mjs';
import { runIsolated, compareResults, getTemplate } from '../src/db.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../src/content');
const files = readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
let problems = 0;
let checked = 0;
const ids = new Set();
const topics = files.map((f) => parseTopic(readFileSync(join(dir, f), 'utf8'), f));
topics.forEach((t) => ids.add(t.id));
for (const l of loadStageLessons('sql')) {
  for (const pr of l.problems) { console.log(`✗ ${l.file}: ${pr}`); problems++; }
  if (l.topic) { l.topic.id = l.file.replace('.md', ''); topics.push(l.topic); }
}

const only = process.argv[2];
for (const t of topics) {
  if (only && !t.id.includes(only)) continue;
  for (const p of t.prereqs) if (!ids.has(p)) { console.log(`✗ ${t.id}: unknown prereq ${p}`); problems++; }
  for (const [i, ex] of t.examples.entries()) {
    checked++;
    const expectFail = /\bfails\b/i.test(ex.explain);
    try {
      const set = await runIsolated(ex.sql);
      if (expectFail) { console.log(`✗ ${t.id} example ${i + 1} "${ex.title}" was expected to fail but succeeded`); problems++; }
      else if (set.fields.length && set.rows.length === 0) console.log(`  (note) ${t.id} example ${i + 1} "${ex.title}" returned 0 rows`);
    } catch (e) {
      if (!expectFail) { console.log(`✗ ${t.id} example ${i + 1} "${ex.title}": ${e.message}`); problems++; }
    }
  }
  for (const [i, c] of t.challenges.entries()) {
    checked++;
    try {
      const a = await runIsolated(c.solution, c.check);
      const b = await runIsolated(c.solution, c.check);
      const cmp = compareResults(a, b, c.ordered);
      if (!cmp.ok) { console.log(`✗ ${t.id} challenge ${i + 1}: solution not deterministic: ${cmp.message}`); problems++; }
      if (a.rows.length === 0) console.log(`  (note) ${t.id} challenge ${i + 1} expected result has 0 rows`);
      if (process.env.SHOW) console.log(`  ${t.id} ch${i + 1}:`, a.fields.join('|'), JSON.stringify(a.rows.slice(0, 4)));
    } catch (e) {
      console.log(`✗ ${t.id} challenge ${i + 1}: ${e.message}`);
      problems++;
    }
  }
}
console.log(`\n${topics.length} topics, ${checked} SQL snippets checked, ${problems} problem(s).`);
(await getTemplate()).close();
process.exit(problems ? 1 : 0);
