import assert from 'node:assert/strict';
import test from 'node:test';
import { generation, keep } from '../src/life.js';
import { Mind } from '../src/mind.js';
import { World } from '../src/world.js';
import { act } from './helpers.js';

// Two creatures side by side.
function pair() {
  const w = new World(2, 0, 10, 2);
  const [a, b] = w.beings;
  Object.assign(b, { x: a.x, z: a.z });
  return { w, a, b };
}

test('birthplaces are random yet fair: fresh water near and nearer than the sea, others out of sight', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const places = [new Set(), new Set()];
    for (let luck = 1; luck <= 8; luck++) {
      const w = new World(seed, 0, 10, 2, luck * 7919), [a, b] = w.beings;
      const to = (c, kind) => { let d = 99; w.tiles.forEach((row, z) => row.forEach((t, x) => { if (t === kind) d = Math.min(d, Math.max(Math.abs(x - c.x), Math.abs(z - c.z))); })); return d; };
      for (const c of [a, b]) {
        assert.ok(w.walkable(c.x, c.z));
        assert.ok(to(c, 'pool') >= 4 && to(c, 'pool') <= 9 && to(c, 'sea') > to(c, 'pool'), `seed ${seed}`);
        places[c.i].add(`${c.x},${c.z}`);
      }
      assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) >= 10, `seed ${seed}`);
      assert.ok(w.search(a, b), 'they can reach each other');
    }
    assert.ok(places[0].size >= 6 && places[1].size >= 6, `seed ${seed}: ${places.map((p) => p.size)}`);
  }
});

test('striking can kill, is remembered by the victim, and names the killer', () => {
  const { w, a, b } = pair();
  act(w, a, /^strike the other creature/);
  assert.match(b.inbox[0], /The other creature struck you/);
  assert.ok(b.startled && b.health < 100);
  for (let i = 0; i < 12 && !b.dead; i++) act(w, a, /^strike the other creature/);
  assert.equal(b.dead, 'killed by Ash');
  assert.ok(!w.dead, 'the killer lives on');
  b.sticks = 2;
  act(w, a, /^search the dead other creature/);
  assert.equal(a.sticks, 2);
});

test('giving and snatching move food and tell the other', () => {
  const { w, a, b } = pair();
  a.held = [3];
  act(w, a, /^give a /);
  assert.deepEqual([a.held, b.held], [[], [3]]);
  assert.match(b.inbox.at(-1), /The other creature gave you/);
  act(w, a, /^snatch food/);
  assert.deepEqual([a.held, b.held], [[3], []]);
  assert.match(b.inbox.at(-1), /snatched/);
});

test('a voice carries only so far', () => {
  const { w, a, b } = pair();
  assert.deepEqual(w.say(a, 'hello'), ['Reed']);
  assert.match(b.inbox[0], /The other creature said: "hello"/);
  b.x = a.x > 18 ? 2 : 33;
  assert.deepEqual(w.say(a, 'hello'), []);
});

test('a seed becomes a plant that gives three fruits, then the ground must rest', () => {
  const { w, a } = pair();
  const good = w.species.find((s) => s.effect.kind === 'food');
  a.held = [good.id];
  a.energy = 10;
  act(w, a, /you carry$/);
  assert.deepEqual(a.seeds, [good.id]);
  act(w, a, /^plant a seed/);
  const crop = w.things.at(-1);
  assert.equal(crop.planter, 0);
  const before = crop.ready;
  act(w, a, /^tend the unripe/);
  assert.ok(crop.ready < before);
  w.tick = crop.ready;
  const w1 = w.as(w.beings[1]);
  assert.ok(w1.options().some((o) => / the other creature planted$/.test(o.label)), 'one who watched can tell whose crop it is');
  for (let i = 0; i < 2; i++) act(w, a, /^pick .* you planted/);
  assert.match(act(w, a, /^pick .* you planted/), /withered, and the ground around it turned grey/);
  assert.equal(a.held.length, 3);
  assert.ok(!w.things.includes(crop));
  // Not here again for days, nor right beside it, but a short walk away it works at once.
  a.seeds = [good.id];
  Object.assign(a, { x: crop.x, z: crop.z });
  assert.equal(w.as(a).soil(true), null);
  assert.ok(!w.options().some((o) => o.type === 'plant'));
  assert.match(new Mind({ model: 'm' }).prompt(w, w.options(), { felt: {}, recent: [], views: {}, seen: {}, told: [], tales: [], words: '', instincts: [] }), /ground here is grey and hard/);
  w.tick += 96 * 4 + 1;
  assert.ok(w.soil(true));
});

test('two creatures racing for one fruit: only one gets it', () => {
  const { w, a, b } = pair();
  const t = w.things.find((x) => x.kind === 'plant');
  for (const c of [a, b]) Object.assign(c, { x: t.x + 1, z: t.z });
  const runs = [a, b].map((c) => w.as(c).act(w.options().find((o) => o.type === 'pick' && o.arg.thing === t)));
  const texts = [a, b].map((c, i) => { let s; do { w.as(c); s = runs[i].next(); } while (!s.done); return s.value.text; });
  assert.equal(a.held.length + b.held.length, 1);
  assert.match(texts[1], /It was gone/);
});

test('both bodies age at the same rate', async () => {
  const mind = () => ({ decide: async (w, o) => ({ thought: '', option: o.find((x) => x.type === 'rest') }) });
  const lives = await generation({ seed: 4, minds: [mind(), mind()], hooks: { born: (w) => { w.beasts.list = []; Object.assign(w.beings[1], { x: w.beings[0].x, z: w.beings[0].z }); } } });
  assert.equal(lives[0].days, lives[1].days);
});

test('others see what an experience did, from the outside and only within sight', async () => {
  const pick = (re) => ({ decide: async (w, o) => ({ thought: '', option: o.find((x) => re.test(x.label)) || o.find((x) => x.type === 'rest') }) });
  const place = (d) => ({ born: (w) => {
    const [a, b] = w.beings;
    const z = w.tiles.findIndex((row) => row.includes('pool')), x = w.tiles[z].indexOf('pool');
    Object.assign(a, { x: x - 1, z });
    Object.assign(b, { x: x - 1 - d, z });
  } });
  const { pool } = new World(2).hollows, key = `drinking from the ${pool}`;
  const run = (d) => generation({ seed: 2, minds: [pick(new RegExp(`^drink from the ${pool}`)), pick(/^rest/)], maxDays: 0.3, hooks: place(d) });
  const near = (await run(3))[1], far = (await run(12))[1];
  assert.deepEqual(near.seen[key], { key, felt: 'The other creature looked refreshed afterwards.', from: 'the other creature' });
  assert.ok(near.recent.some((t) => t.startsWith('You saw the other creature drinking')) && !near.felt[key]);
  assert.equal(far.seen[key], undefined);
});

test('told things must name something real, and near repeats replace each other', () => {
  const w = new World(2);
  const say = (text, from = 'Reed') => ({ from, text });
  let told = keep([], say('Strength is here and worth taking.'), w);
  assert.deepEqual(told, []);
  told = keep(told, say('Food is warmth, fire is life.'), w);
  told = keep(told, say('Food is warmth, fire is life but dangerous.'), w);
  assert.deepEqual(told, [say('Food is warmth, fire is life but dangerous.')]);
  told = keep(told, say('The still pool has clear water.'), w);
  told = keep(told, say('The still pool has clear water.', 'Wren'), w);
  assert.equal(told.length, 3);
});

test('a walk to a goal survives thirst and voices, but not a blow', () => {
  const walk = (during) => {
    const { w, a, b } = pair();
    const goal = w.options().find((o) => o.type === 'go' && w.search(a, o.arg)?.length >= 4);
    a.water = 26; // the body will cry out on the way
    const run = w.act(goal);
    let step = run.next();
    during(w, a, b);
    while (!(step = w.as(a) && run.next()).done) w.advance();
    return step.value.text;
  };
  assert.match(walk((w, a, b) => { a.water = 10; w.say(b, 'hello'); }), /^You arrived/);
  assert.match(walk((w, a, b) => { Object.assign(b, { x: a.x, z: a.z }); act(w, b, /^strike the other creature/); }), /^You were stopped/);
});

test('nobody knows of the other, or its name, until they meet', async () => {
  const life = (name) => ({ name, felt: {}, recent: [], views: {}, seen: {}, told: [], tales: [], heardFrom: null, words: '', instincts: [] });
  for (let seed = 1; seed <= 6; seed++) {
    const w = new World(seed, 0, 10, 2), [a, b] = w.beings;
    const sent = [];
    const mind = new Mind({ model: 'm', askWith: async (m, system, user) => { sent.push(system + user); return { will_do: 1, say: 'hello?' }; } });
    const read = async (c) => { w.as(c); const out = await mind.decide(w, w.options(), life(c.name)); return [sent.at(-1), out]; };
      // Things the other made while unseen carry no trace of a maker.
      Object.assign(b, { seeds: [0], sticks: 6 });
      act(w, b, /^plant a seed/);
      act(w, b, /^build a shelter/);
      const [alone, out] = await read(a);
      assert.ok(!/Reed|creature,|another|other|someone|anyone|"say"|"view"/i.test(alone.replace('a living creature on', '')), alone);
      assert.equal(out.say, '');
      const home = { x: a.x, z: a.z };
      Object.assign(a, { x: b.x, z: b.z });
      const [met] = await read(a);
      assert.match(met, /- another living creature, male, looks healthy/);
      assert.match(met, /walk up to the other creature|strike the other creature/);
      assert.ok(/"say"/.test(met) && !/Reed/.test(met));
      assert.ok(!/other creature (planted|built)/.test(met), 'it did not see who made these');
      Object.assign(a, home);
  }
});

test('people watching still see names', () => {
  const { w, a, b } = pair();
  assert.equal(w.named('strike the other creature', a), 'strike Reed');
  assert.equal(w.named('The other creature now has it.', b), 'Ash now has it.');
  assert.equal(w.named('search the dead other creature', a), 'search the body of Reed');
  const three = new World(2, 0, 10, 3);
  assert.equal(three.named('give a stick to the pink creature', three.me), 'give a stick to Wren');
});

test('neither water gives itself away before it is tasted', () => {
  const draws = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const w = new World(seed), me = w.me, { pool, sea } = w.hollows;
    draws.add(`${pool}/${sea}`);
    assert.match(pool, /^\w+ hollow$/);
    assert.match(sea, /^\w+ hollow$/);
    assert.notEqual(pool, sea);
    // Stand where both can be seen, or beside each in turn, and read everything on offer.
    const text = [];
    w.tiles.forEach((row, z) => row.forEach((t, x) => { if ((t === 'pool' || t === 'sea') && w.walkable(x - 1, z) && text.length < 60) { Object.assign(me, { x: x - 1, z }); text.push(new Mind({ model: 'm' }).prompt(w, w.options(), { felt: {}, recent: [], views: {}, seen: {}, told: [], tales: [], words: '', instincts: [] })); } }));
    assert.ok(text.some((t) => t.includes(`drink from the ${sea}`)));
    assert.ok(!/water|pool|sea\b|lake|salt|bitter|clear/i.test(text.join()), `seed ${seed}`);
  }
  assert.ok(draws.size > 4);
});

test("another's fire shows from afar as smoke or a glow, one's own does not", () => {
  const w = new World(3, 0, 10, 2, 5), [a, b] = w.beings;
  b.sticks = 3;
  act(w, b, /^make a fire/);
  const labels = (c) => w.as(c).options().map((o) => o.label);
  assert.ok(labels(a).includes('go to the thin smoke'));
  const text = new Mind({ model: 'm' }).prompt(w.as(a), w.options(), { felt: {}, recent: [], views: {}, seen: {}, told: [], tales: [], words: '', instincts: [] });
  assert.match(text, /- thin smoke, .* to the /);
  assert.ok(!/creature,|other creature|Reed|someone/.test(text.replace('a living creature on', '')));
  const before = Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
  act(w, a, /^go to the thin smoke/);
  assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) < before);
  Object.assign(b, { x: b.x > 25 ? b.x - 15 : b.x + 15 });
  assert.ok(!labels(b).some((l) => /smoke|glow/.test(l)));
  const far = new World(3, 0, 10, 2, 5), [c, d] = far.beings;
  far.tick = 70;
  d.sticks = 3;
  act(far, d, /^make a fire/);
  assert.ok(far.as(c).options().some((o) => o.label === 'go to the faint glow'));
});

test('plants are few and scattered: no kind clusters, none stand in a clump', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const p = new World(seed).things.filter((t) => t.kind === 'plant' && t.species < 6);
    assert.ok(p.length >= 63 && p.length <= 66);
    const d = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
    for (const a of p) for (const b of p) if (a !== b) assert.ok(d(a, b) >= (a.species === b.species ? 6 : 2), `seed ${seed}`);
  }
});

test('dopamine rewards what is new or needed, and tires of repetition', () => {
  const w = new World(2), me = w.me, good = w.species.find((s) => s.effect.kind === 'food').id, bad = w.species.find((s) => s.effect.kind === 'poison').id;
  const gain = (id) => { me.held = [id]; me.energy = 40; me.dopamine = 40; act(w, me, /you carry$/); return me.dopamine - 40; };
  const first = gain(good), second = gain(good), third = gain(good);
  assert.ok(first > second && second > third && third > 0, `${first} ${second} ${third}`);
  w.tick += 96 * 3;
  assert.ok(gain(good) > second, 'long missed, it is a pleasure again');
  assert.ok(gain(bad) < 0);
  assert.ok(Math.abs(gain(6)) < 1, 'the mushroom leaves it alone');
});

test('moods are felt but never named, and solitude gives no hint of others', () => {
  const blank = { felt: {}, recent: [], views: {}, seen: {}, told: [], tales: [], words: '', instincts: [] };
  const w = new World(2, 0, 10, 2), me = w.me, read = () => new Mind({ model: 'm' }).prompt(w.as(me), w.options(), blank);
  for (const [d, o] of [[5, 5], [25, 0], [90, 90]]) {
    Object.assign(me, { dopamine: d, oxytocin: o, bonded: false });
    assert.ok(!/dopamine|oxytocin|hormone|lonely|chest/i.test(read()));
    me.bonded = true;
    assert.match(read(), /chest/);
  }
  assert.match(read(), /keen and alive/);
});

test('staying put grows dull, new ground wakes, and only then is exploring remembered', () => {
  const w = new World(3, 0, 10, 1, 5), me = w.me;
  w.beasts.list = []; // a new sort of beast would be news
  const words = () => new Mind({ model: 'm' }).prompt(w.as(me), w.options(), { felt: {}, recent: [], views: {}, seen: {}, told: [], tales: [], words: '', instincts: [] });
  const idle = (n) => { for (let i = 0; i < n; i++) { w.advance(); w.pass(false); Object.assign(me, { energy: 80, water: 80, warmth: 100 }); } };
  idle(20);
  assert.ok(!/dull|flat and grey/.test(words()));
  idle(60);
  assert.match(words(), /You feel dull/);
  idle(70);
  assert.match(words(), /flat and grey/);
  const low = me.dopamine;
  let lesson;
  for (let i = 0; i < 12 && !lesson; i++) {
    const o = w.as(me).options().filter((x) => x.type === 'explore')[i % 2], run = w.act(o);
    assert.equal(o.key, 'exploring');
    let s;
    while (!(s = run.next()).done) { w.advance(); Object.assign(me, { energy: 80, water: 80, warmth: 100 }); }
    lesson = s.value.lesson;
    if (!lesson) assert.ok(!/awake/.test(s.value.text));
  }
  assert.equal(lesson.key, 'exploring');
  assert.ok(me.dopamine > low + 5);
  const text = new Mind({ model: 'm' }).prompt(w, w.options(), { felt: { exploring: lesson }, recent: [], views: {}, seen: {}, told: [], tales: [], words: '', instincts: [] });
  assert.match(text, /explore to the \w+ \(you remember: New ground\. You felt awake\.\)/);
});

test('there are things to do for no reason, and they please less when repeated', () => {
  const w = new World(2), me = w.me, labels = w.options().map((o) => o.label);
  for (const l of ['lie back and watch the sky', 'hum a tune', 'play with a pebble', 'dance about']) assert.ok(labels.includes(l));
  const gain = () => { me.dopamine = 40; me.fresh = w.tick; act(w, me, /^play with a pebble/); return me.dopamine; };
  const first = gain();
  assert.ok(first > gain());
});

test('nothing in the prompt tells a creature to survive or what its duties are', () => {
  const { w, a } = pair();
  let system;
  return new Mind({ model: 'm', askWith: async (m, s) => { system = s; return { will_do: 1 }; } }).decide(w.as(a), w.options(), { name: 'Ash', felt: {}, recent: [], views: {}, seen: {}, told: [], tales: [], heardFrom: null, words: '', instincts: [] }).then(() => {
    assert.match(system, /^You are Ash, a living creature on wild land, female\. You have a body\./);
    assert.ok(!/surviv|alive|death|die|must|need|matters|should|shelter|fire/i.test(system), system);
  });
});

test('sex can be chosen for each creature and shows as one word', () => {
  const w = new World(2, 0, 10, 2, 5, ['male', 'female']);
  assert.deepEqual(w.beings.map((x) => x.sex), ['male', 'female']);
});

test('a name told by its owner is used from then on, by that listener only', async () => {
  const w = new World(2, 0, 10, 3, 5, undefined, ['Mina', 'Arash', 'Wren']), [a, b, c] = w.beings;
  Object.assign(b, { x: a.x, z: a.z });
  assert.equal(a.name, 'Mina');
  w.say(b, 'I like this place.');
  w.as(a);
  assert.ok(w.options().some((o) => o.label === 'hug the blue creature'));
  b.name = 'Ash';
  w.say(b, 'Your mouth tastes of ash and sweetness.'); // a word, not a name
  assert.ok(w.options().some((o) => o.label === 'hug the blue creature'));
  b.name = 'Arash';
  w.say(b, 'Call me Arash.');
  assert.match(a.inbox.at(-1), /^The blue creature said: "Call me Arash\."/);
  assert.ok(w.options().some((o) => o.label === 'hug Arash'));
  const blank = { felt: {}, recent: [], views: {}, seen: {}, told: [], tales: [], words: '', instincts: [] };
  assert.match(new Mind({ model: 'm' }).prompt(w, w.options(), blank), /- Arash, male, looks healthy/);
  act(w, b, /^strike/);
  assert.match(a.inbox.at(-1), /^Arash struck you/);
  Object.assign(c, { x: a.x, z: a.z });
  assert.ok(w.as(c).options().some((o) => o.label === 'hug the blue creature'), 'who did not hear it does not know it');
  w.as(b);
  assert.ok(w.options().some((o) => o.label === 'hug the sandy creature'), 'telling a name does not reveal the listener');
  b.health = 5;
  act(w, a, /^strike Arash/);
  assert.ok(w.as(a).options().some((o) => /body of Arash/.test(o.label)) || a.known['body of Arash']);
});

test('what was thought of a stranger follows it to its name', async () => {
  let n = 0;
  const minds = ['x', 'y'].map((model, i) => new Mind({ model, askWith: async () => ({ thought: '', say: i ? (n++ > 1 ? 'I am Reed.' : 'hm') : '', view: 'kind', will_do: 1 }) }));
  for (const m of minds) { const real = m.decide.bind(m); m.decide = async (w, o, l) => { const c = await real(w, o, l); c.option = o.find((x) => x.type === 'rest'); return c; }; }
  const [ash] = await generation({ seed: 2, minds, maxDays: 0.5, hooks: { born: (w) => Object.assign(w.beings[1], { x: w.beings[0].x, z: w.beings[0].z }) } });
  assert.deepEqual(Object.keys(ash.views), ['Reed']);
});

test('with three thinking at once, nobody files a view under itself or the wrong one', async () => {
  const says = { Ash: 'Blue is kind.', Reed: 'warm company', Wren: 'Sandy and blue are friends.' };
  const minds = ['a', 'b', 'c'].map((model) => {
    const m = new Mind({ model, askWith: async (x, system) => { await new Promise((r) => setTimeout(r, 1)); return { thought: '', say: '', view: says[system.match(/^You are (\w+)/)[1]], will_do: 1 }; } });
    const real = m.decide.bind(m);
    m.decide = async (w, o, l) => { const c = await real(w, o, l); c.option = o.find((x) => x.type === 'rest'); return c; };
    return m;
  });
  const lives = await generation({ seed: 2, minds, maxDays: 0.2, hooks: { born: (w) => { const [a, b, c] = w.beings; Object.assign(b, { x: a.x, z: a.z }); Object.assign(c, { x: a.x, z: a.z }); } } });
  assert.deepEqual(lives.map((l) => Object.keys(l.views).sort()), [['the blue creature'], ['the sandy creature'], ['the blue creature', 'the sandy creature']]);
});

test('a voice does not turn a wanderer back', () => {
  const { w, a, b } = pair();
  const open = w.tiles.flatMap((row, z) => row.map((t, x) => ({ x, z }))).find((p) => [0, 1, 2, 3, 4, 5].every((k) => w.walkable(p.x + k, p.z)));
  w.beasts.list = [];
  Object.assign(a, { energy: 90, water: 90, ...open });
  Object.assign(b, open);
  const o = w.as(a).options().find((x) => x.type === 'explore' && w.walkable(a.x + x.arg.dx * 4, a.z + x.arg.dz * 4) && w.walkable(a.x + x.arg.dx * 3, a.z + x.arg.dz * 3) && w.walkable(a.x + x.arg.dx * 2, a.z + x.arg.dz * 2));
  const run = w.act(o), from = { x: a.x, z: a.z };
  run.next();
  w.say(b, 'Stay close!');
  let step;
  while (!(step = w.as(a) && run.next()).done) w.advance();
  assert.match(step.value.text, /^You walked a while/);
  assert.ok(Math.max(Math.abs(a.x - from.x), Math.abs(a.z - from.z)) >= 4);
});

test('from the shore the other land shows as shapes by day and lights by night, and draws nobody inland', () => {
  const w = new World(3), me = w.me, { a, z } = w.bridge, see = () => w.options().map((o) => o.label);
  Object.assign(me, { x: a, z });
  assert.ok(see().includes('go to the dark shapes in the distance'));
  const from = me.x;
  act(w, me, /^go to the dark shapes/);
  assert.ok(me.x > from + 4, 'the way there leads over the bridge');
  Object.assign(me, { x: a, z });
  w.tick = 75;
  assert.ok(see().includes('go to the pale lights in the distance'));
  Object.assign(me, { x: 25, z: 25 });
  assert.ok(!see().some((l) => /in the distance/.test(l)));
});
