// One generation: every creature senses, decides, acts and remembers until all are dead.
// Time stands still while anyone is thinking, so a slow model is not a handicap.
import { DAY, World } from './world.js';

const RECENT = 14;
const TOLD = 6; // things told by others that one life can hold

// A told thing is kept only if it names something real in this world, and it replaces an
// older one that says nearly the same. Small models otherwise fill their memory with slogans.
export function keep(told, fresh, world) {
  const words = (t) => new Set(t.toLowerCase().match(/[a-z]{3,}/g) || []);
  const now = words(fresh.text);
  const things = ['hollow', 'water', 'fire', 'seed', 'seeds', 'stick', 'sticks', 'shelter', 'bridge', 'stones', 'beast', 'beasts', 'meat', ...world.species.map((s) => s.form), ...world.beings.map((b) => b.name.toLowerCase())];
  if (!things.some((t) => now.has(t))) return told;
  const alike = (t) => { const old = words(t.text); const both = [...now].filter((w) => old.has(w)).length; return both / Math.min(now.size, old.size || 1) >= 0.6; };
  return [...told.filter((t) => t.from !== fresh.from || !alike(t)), fresh].slice(-TOLD);
}

// luck: decides the birthplaces; left out, they follow from seed and number and can be repeated.
// minds: one per creature. inherited: [{ instincts, words }] per creature.
export async function generation({ seed, number = 0, minds, inherited = [], maxDays, luck, sexes, names, hooks = {}, stopped = () => false }) {
  const world = new World(seed, number, maxDays, minds.length, luck, sexes, names);
  const lives = world.beings.map((b, i) => ({
    name: b.name, instincts: inherited[i]?.instincts || [], words: inherited[i]?.words || '', tales: inherited[i]?.tales || [],
    seen: {}, // what happened to others before its eyes, by experience
    told: [], // what others said that it chose to keep: { from, text }
    heardFrom: null,
    felt: {}, recent: [], views: {}, decisions: 0, cause: null, days: 0, thought: '', said: '',
  }));
  const running = world.beings.map(() => null);
  const note = (i, text) => { lives[i].recent.push(text); if (lives[i].recent.length > RECENT) lives[i].recent.shift(); };
  await hooks.born?.(world, lives);

  async function choose(b) {
    const life = lives[b.i];
    for (const l of b.lessons.splice(0)) {
      life.felt[l.key] = l;
      world.witness(b, l.key, `{who} ${l.shown}.`);
    }
    for (const s of b.sights.splice(0)) {
      if (!life.seen[s.key] && !s.key.startsWith('how ')) note(b.i, `You saw ${s.from} ${s.key}. ${s.felt}`); // a death is already told
      life.seen[s.key] = s;
    }
    for (const [old, name] of b.renamed.splice(0)) { // what it thought of a stranger now belongs to a name
      if (life.views[old]) { life.views[name] = life.views[old]; delete life.views[old]; }
      for (const t of life.told) if (t.from === old) t.from = name;
    }
    life.heardFrom = b.voice; // who spoke since the last decision; the last voice wins
    b.voice = null;
    for (const text of b.inbox.splice(0)) note(b.i, text);
    b.startled = b.struck = false;
    world.as(b);
    const options = world.options();
    const choice = await minds[b.i].decide(world, options, life); // reads the world before its first await
    if (stopped()) return;
    choice.offered ||= options.map((o) => o.label);
    life.decisions++;
    life.thought = choice.thought;
    if (choice.views) Object.assign(life.views, choice.views);
    if (choice.learned) life.told = keep(life.told, choice.learned, world);
    return choice;
  }

  while (!world.dead) {
    // Everyone alive must spend this tick. Whoever has no action left decides now, in parallel.
    let waiting = world.beings.filter((b) => !b.dead);
    while (waiting.length) {
      const idle = [];
      for (const b of waiting) {
        const run = running[b.i];
        if (b.dead) { running[b.i] = null; continue; }
        if (!run) { idle.push(b); continue; }
        world.as(b);
        const step = run.acting.next();
        if (!step.done) continue;
        running[b.i] = null;
        const { text, lesson, also } = step.value;
        for (const l of [lesson, also]) if (l) {
          lives[b.i].felt[l.key] = l;
          world.witness(b, l.key, `{who} ${l.shown}.`);
        }
        note(b.i, `You chose to ${run.choice.option.label}. ${text}`);
        await hooks.acted?.(world, lives, b, run.choice, text);
        if (!b.dead) idle.push(b);
      }
      if (!idle.length) break;
      await hooks.thinking?.(world, lives, idle);
      const choices = await Promise.all(idle.map(choose));
      if (stopped()) return null;
      for (const [k, b] of idle.entries()) {
        const choice = choices[k];
        const words = choice.say?.trim();
        choice.heard = words ? world.say(b, words) : [];
        lives[b.i].said = choice.heard.length ? words : '';
        if (choice.heard.length) note(b.i, `You said: "${words}"`);
        running[b.i] = { choice, acting: world.as(b).act(choice.option) };
        await hooks.decided?.(world, lives, b, choice);
      }
      waiting = idle;
    }
    world.advance();
    for (const e of world.happened.splice(0)) await hooks.happened?.(world, lives, world.beings[e.who], e);
    await hooks.tick?.(world, lives);
    if (stopped()) return null;
    for (const b of world.beings) if (b.dead && !lives[b.i].cause) {
      Object.assign(lives[b.i], { cause: b.dead, ending: b.dead.replace('bad water', 'something you drank').replace(/^killed by (.+)$/, (_, n) => `killed by ${world.kin(world.beings.find((o) => o.name === n), b)}`), days: world.tick / DAY });
      await hooks.died?.(world, lives, b);
    }
  }
  return lives;
}
