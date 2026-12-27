// Reads the record. See README for usage. The database is opened read-only here.
import { DatabaseSync } from 'node:sqlite';
import { home } from './paths.js';
import { DAY } from './world.js';

const db = new DatabaseSync(process.env.ZIST_DB || home('data/zist.db'), { readOnly: true });
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
const day = (t) => `d${(t / DAY + 1).toFixed(2)}`;
const short = (m) => m.split('/').pop();

if (args[0] === 'sql') console.table(db.prepare(args[1]).all());
else if (args[0] === 'turn') {
  const t = db.prepare('SELECT * FROM turns WHERE id = ?').get(Number(args[1]));
  if (!t) console.log('No such turn.');
  else console.log(`${t.who} ${day(t.tick)} chose "${t.action}" in ${t.ms} ms${t.failed ? ' (reply not understood)' : ''}\n\n=== PROMPT\n${t.prompt ?? '(trimmed)'}\n\n=== RAW REPLY\n${t.reply ?? '(none)'}\n\n=== RESULT\n${t.result}`);
} else if (args[0]) {
  const gen = Number(args[0]), who = flag('who'), find = flag('find')?.toLowerCase();
  const rows = [
    ...db.prepare('SELECT * FROM turns WHERE gen = ?').all(gen).map((t) => ({ ...t, line: `#${t.id} e${t.energy | 0} w${t.water | 0} t${t.warmth | 0} h${t.health | 0}${t.dopamine == null ? '' : ` D${t.dopamine | 0} O${t.oxytocin | 0}`}${t.haze ? ` DREAMING ${Math.round(t.haze * 100)}%` : ''} | ${t.thought}${JSON.parse(t.heard).length ? ` | SAYS "${t.say}"` : ''}${t.learned ? ` | KEEPS "${JSON.parse(t.learned).text}"` : ''} => ${t.action} | ${t.result ?? '(unfinished)'}` })),
    ...db.prepare('SELECT * FROM events WHERE gen = ?').all(gen).map((e) => ({ ...e, line: `* ${e.kind}: ${e.text}${e.detail ? ` | ${e.detail}` : ''}` })),
  ].sort((a, b) => a.tick - b.tick); // stable, so equal ticks keep insertion order
  for (const r of rows) if ((!who || r.who === who) && (!find || r.line.toLowerCase().includes(find))) console.log(day(r.tick), r.who, r.line);
  for (const l of db.prepare('SELECT * FROM lives WHERE gen = ?').all(gen)) console.log(`\n${l.who} (${short(l.mind)}): ${l.days.toFixed(2)} days, ${l.cause}. Left behind: ${l.left_behind}`);
} else {
  console.table(db.prepare(`SELECT g.id, g.started, g.seed world, g.number gen, g.source,
    (SELECT count(*) FROM turns t WHERE t.gen = g.id) turns, (SELECT count(*) FROM events e WHERE e.gen = g.id) events,
    CASE WHEN g.ended IS NULL THEN 'unfinished' ELSE (SELECT group_concat(who || ' ' || round(days, 1) || 'd ' || cause, ', ') FROM lives l WHERE l.gen = g.id) END ending
    FROM generations g ORDER BY g.id`).all());
}
