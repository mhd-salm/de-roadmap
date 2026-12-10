// Parses a topic file (a simple markdown-based format) into a topic object.
//
// Header lines (key: value) until the first "## " section, then sections:
//   ## explain | analogy | realWorld        -> markdown
//   ## syntax                                -> first ```sql block
//   ## takeaways | study                     -> "- " bullet list
//   ## example: Title                        -> ```sql block + markdown explanation
//   ## challenge: easy|medium|hard [ordered] -> prompt, then ### hint / ### solution / ### check / ### explain / ### starter
//   ## quiz                                  -> ### question, "- [ ]"/"- [x]" options, "> " explanation
//   ## mistake: Title                        -> markdown
//   ## resources                             -> "- [label](url) — note"

function firstSql(text) {
  const m = text.match(/```(?:sql|python)\s*\n([\s\S]*?)```/);
  return m ? m[1].trim() : '';
}
function withoutSql(text) {
  return text.replace(/```(?:sql|python)\s*\n[\s\S]*?```/, '').trim();
}
function bullets(text) {
  const items = [];
  for (const line of text.split('\n')) {
    if (/^\s*- /.test(line)) items.push(line.replace(/^\s*- /, '').trim());
    else if (line.trim() && items.length) items[items.length - 1] += ' ' + line.trim();
  }
  return items;
}
function subsections(text) {
  const out = { _: '' };
  let key = '_';
  for (const line of text.split('\n')) {
    const m = line.match(/^### (.+)$/);
    if (m) { key = m[1].trim(); out[key] = ''; continue; }
    out[key] += line + '\n';
  }
  for (const k of Object.keys(out)) out[k] = out[k].trim();
  return out;
}

export function parseTopic(src, file = '') {
  const text = src.replace(/\r\n/g, '\n');
  const firstSection = text.search(/^## /m);
  const head = firstSection === -1 ? text : text.slice(0, firstSection);
  const t = {
    examples: [], challenges: [], quiz: [], mistakes: [], study: [], resources: [], takeaways: [], prereqs: [],
  };
  for (const line of head.split('\n')) {
    const m = line.match(/^(\w+):\s*(.*)$/);
    if (!m) continue;
    const [, k, v] = m;
    if (k === 'prereqs') t.prereqs = v.split(',').map((s) => s.trim()).filter(Boolean);
    else if (k === 'order') t.order = Number(v);
    else t[k] = v.trim();
  }
  const sections = text.slice(firstSection).split(/^## /m).filter((s) => s.trim());
  for (const sec of sections) {
    const nl = sec.indexOf('\n');
    const title = (nl === -1 ? sec : sec.slice(0, nl)).trim();
    const body = (nl === -1 ? '' : sec.slice(nl + 1)).trim();
    const [kind, ...restParts] = title.split(':');
    const rest = restParts.join(':').trim();
    switch (kind.trim()) {
      case 'explain': t.explain = body; break;
      case 'analogy': t.analogy = body; break;
      case 'realWorld': t.realWorld = body; break;
      case 'syntax': t.syntax = firstSql(body); break;
      case 'takeaways': t.takeaways = bullets(body); break;
      case 'study': t.study = bullets(body); break;
      case 'example':
        t.examples.push({ title: rest, sql: firstSql(body), explain: withoutSql(body) });
        break;
      case 'challenge': {
        const flags = rest.toLowerCase();
        const s = subsections(body);
        t.challenges.push({
          prompt: s._,
          difficulty: flags.includes('hard') ? 3 : flags.includes('medium') ? 2 : 1,
          ordered: flags.includes('ordered'),
          hint: s.hint || 'Re-read the Learn tab and the examples.',
          solution: firstSql(s.solution || ''),
          check: s.check ? firstSql(s.check) : undefined,
          starter: s.starter ? firstSql(s.starter) : undefined,
          explain: s.explain || '',
        });
        break;
      }
      case 'quiz': {
        const parts = body.split(/^### /m).filter((p) => p.trim());
        for (const p of parts) {
          const lines = p.split('\n');
          const q = { q: lines[0].trim(), options: [], answer: -1, why: '' };
          let extraQ = [];
          for (const line of lines.slice(1)) {
            const o = line.match(/^- \[( |x)\] (.*)$/);
            if (o) {
              if (o[1] === 'x') q.answer = q.options.length;
              q.options.push(o[2].trim());
            } else if (line.startsWith('>')) q.why += line.replace(/^>\s?/, '') + ' ';
            else if (!q.options.length && line.trim()) extraQ.push(line);
          }
          if (extraQ.length) q.q += '\n\n' + extraQ.join('\n');
          q.why = q.why.trim();
          t.quiz.push(q);
        }
        break;
      }
      case 'mistake': t.mistakes.push({ title: rest, body }); break;
      case 'resources':
        for (const b of bullets(body)) {
          const m = b.match(/^\[(.+?)\]\((.+?)\)\s*(?:—|-)?\s*(.*)$/);
          if (m) t.resources.push({ label: m[1], url: m[2], note: m[3] });
        }
        break;
      default:
        throw new Error(`${file}: unknown section "${kind}"`);
    }
  }
  for (const req of ['id', 'title', 'level', 'summary', 'explain']) {
    if (!t[req]) throw new Error(`${file}: missing "${req}"`);
  }
  t.quiz.forEach((q, i) => { if (q.answer < 0) throw new Error(`${file}: quiz ${i + 1} has no [x] answer`); });
  t.challenges.forEach((c, i) => { if (!c.solution) throw new Error(`${file}: challenge ${i + 1} has no solution`); });
  return t;
}
