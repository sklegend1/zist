// Headless runs.
// Each mind alone:  node src/bench.js --minds random,rules --seeds 1,2,3 --lives 5
// Sharing a land:   node src/bench.js --together --minds <model>,<model> --seeds 2 --lives 1 --verbose
import { mkdirSync, writeFileSync } from 'node:fs';
import { makeMind } from './agents.js';
import { generation } from './life.js';
import { open, recorder } from './store.js';
import { DAY } from './world.js';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const minds = arg('minds', 'random,rules').split(',');
const seeds = arg('seeds', '1,2,3').split(',').map(Number);
const count = Number(arg('lives', '5'));
const maxDays = Number(arg('max-days', '10'));
const verbose = process.argv.includes('--verbose');
const groups = process.argv.includes('--together') ? [minds] : minds.map((m) => [m]);
const rows = [];
const db = open();
mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
const file = new URL(`../data/bench-${Date.now()}.json`, import.meta.url);
const save = () => writeFileSync(file, JSON.stringify(rows, null, 1));

for (const group of groups) for (const seed of seeds) {
  let inherited = [];
  for (let n = 0; n < count; n++) {
    const agents = await Promise.all(group.map((m, i) => makeMind(m, seed * 100 + n * 10 + i, { tries: 40, onTrouble: (t) => console.log('  waiting:', t) })));
    const slow = agents.some((a) => a.bequeath);
    const started = Date.now();
    const did = group.map(() => ({}));
    // The scripted baselines run by the hundred; only runs with a real mind are recorded.
    const record = slow ? recorder(db, { seed, number: n, minds: group, source: 'bench' }) : null;
    const hooks = {
      decided: record?.decided,
      died: record?.died,
      acted: (w, l, b, c, text) => {
        record?.acted(w, l, b, c, text);
        const d = did[b.i];
        d[c.option.type] = (d[c.option.type] || 0) + 1;
        if (c.heard?.length) d.spoke = (d.spoke || 0) + 1;
        if (verbose) console.log(`d${(w.tick / DAY).toFixed(2)} ${b.name} e${b.energy | 0} w${b.water | 0} t${b.warmth | 0} h${b.health | 0} | ${c.thought}${c.heard?.length ? ` | SAYS "${c.say}"` : ''} => ${c.option.label} | ${text}`);
      },
    };
    const lives = await generation({ seed, number: n, minds: agents, inherited, maxDays, hooks });
    inherited = await Promise.all(agents.map((a, i) => (a.bequeath ? a.bequeath(lives[i]) : { instincts: [], words: '' })));
    record?.ended(lives, group, agents.map((a) => a.failures), inherited);
    lives.forEach((l, i) => rows.push({ mind: group[i], name: l.name, seed, life: n + 1, days: +l.days.toFixed(2), cause: l.cause, decisions: l.decisions, failures: agents[i].failures || 0, seconds: +((Date.now() - started) / 1000).toFixed(1), did: did[i], views: l.views, ...inherited[i] }));
    if (slow) { save(); for (const r of rows.slice(-group.length)) console.log(JSON.stringify(r)); }
  }
}
console.log('\nmean days  median  lives  mind / causes');
for (const mind of new Set(minds)) {
  const mine = rows.filter((r) => r.mind === mind);
  const d = mine.map((r) => r.days).sort((a, b) => a - b);
  const causes = {};
  for (const r of mine) causes[r.cause] = (causes[r.cause] || 0) + 1;
  console.log((d.reduce((a, b) => a + b, 0) / d.length).toFixed(2).padEnd(10), d[d.length >> 1].toFixed(2).padEnd(7), String(d.length).padEnd(6), mind, JSON.stringify(causes));
}
save();
