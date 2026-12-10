// Shared by the verify scripts: finds the hands-on lessons for the roadmap stages (src/content/stages/<stage>/*.md).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTopic } from '../src/parse.js';
import { STAGE_LAB } from '../src/stagelabs.js';
import { stageById } from '../src/tracks.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '../src/content/stages');

/** All stage lessons written for the given lab ('sql' or 'python'): [{ stage, file, topic, problems }] */
export function loadStageLessons(lab) {
  const out = [];
  if (!existsSync(root)) return out;
  for (const stage of readdirSync(root).sort()) {
    const problems = [];
    if (!stageById[stage]) { out.push({ stage, file: stage, topic: null, problems: [`unknown stage folder "${stage}"`] }); continue; }
    if (STAGE_LAB[stage] !== lab) continue;
    for (const file of readdirSync(join(root, stage)).filter((f) => f.endsWith('.md')).sort()) {
      const topic = parseTopic(readFileSync(join(root, stage, file), 'utf8'), `${stage}/${file}`);
      const p = [];
      if (!stageById[stage].items.some((it) => it.id === topic.id)) p.push(`id "${topic.id}" is not an item of stage "${stage}"`);
      out.push({ stage, file: `${stage}/${file}`, topic, problems: p });
    }
  }
  return out;
}
