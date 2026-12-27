import assert from 'node:assert/strict';
import test from 'node:test';
import { parse } from '../src/llm.js';
import { Mind } from '../src/mind.js';
import { World } from '../src/world.js';

const life = () => ({ name: 'Ash', felt: {}, recent: [], views: {}, seen: {}, told: [], tales: [], heardFrom: null, words: '', instincts: [{ about: 'drinking from the endless water', urge: 'avoid' }] });
const options = [{ label: 'drink from the endless water', type: 'drink', arg: 'sea', key: 'drinking from the endless water' }, { label: 'rest here', type: 'rest' }];

test('the prompt never tells the creature what it is made of or shows its body in numbers', () => {
  const w = new World(2, 0, 10, 2);
  const text = new Mind({ model: 'm' }).prompt(w, w.options(), life());
  assert.ok(!/\b(AI|LLM|model|game|simulation|poison)\b/i.test(text));
  assert.ok(!/\d+ ?(%|energy|health)/.test(text));
});

test('each memory mode sees only what it should', () => {
  const w = new World(2), l = life();
  l.felt.x = { key: 'eating the x', felt: 'FELT' };
  const see = (memory) => new Mind({ model: 'm', memory }).prompt(w, options, l);
  assert.ok(see('lineage').includes('dread') && see('lineage').includes('FELT'));
  assert.ok(!see('life').includes('dread') && see('life').includes('FELT'));
  assert.ok(!see('none').includes('dread') && !see('none').includes('FELT'));
});

test('replies wrapped in prose or fences are understood', () => {
  assert.deepEqual(parse('Sure! ```json\n{"will_do": 2}\n```'), { will_do: 2 });
  assert.deepEqual(parse('{"judged": {"1": "good"}, "words": "x"} done'), { judged: { 1: 'good' }, words: 'x' });
  assert.equal(parse('no idea'), null);
});

test('a reply becomes a choice, speech and a view; nonsense is counted as a failure', async () => {
  const w = new World(2, 0, 10, 2);
  Object.assign(w.beings[1], { x: w.me.x, z: w.me.z });
  const mind = (out) => new Mind({ model: 'm', askWith: async (m, s, u) => ({ ...out, will_do: out.will_do ?? u.match(/(\d+)\. drink from the endless/)[1] }) });
  const c = await mind({ thought: 't', say: ' hi ', view: 'friendly' }).decide(w, options, life());
  assert.equal(c.option, options[0]);
  assert.deepEqual([c.say, c.views], ['hi', { 'the other creature': 'friendly' }]);
  const m = mind({ will_do: 99 });
  assert.equal((await m.decide(w, options, life())).option.type, 'rest');
  assert.equal(m.failures, 1);
});

test('inheritance: judgements reach the right things, unjudged ones are counted', async () => {
  const l = { ...life(), days: 1, cause: 'thirst', felt: Object.fromEntries(['a', 'b', 'c'].map((k) => [k, { key: k, felt: k }])) };
  const m = new Mind({ model: 'm', askWith: async () => ({ judged: { 1: 'good', 2: 'bad' }, words: ' Stay near water. ' }) });
  const out = await m.bequeath(l);
  assert.deepEqual(out.instincts, [...l.instincts, { about: 'a', urge: 'seek' }, { about: 'b', urge: 'avoid' }]);
  assert.equal(out.words, 'Stay near water.');
  assert.equal(m.failures, 1);
});

test('what was seen fills gaps but never overrules own or ancestral experience', async () => {
  const saw = (key) => [key, { key, felt: 'Reed looked refreshed afterwards.', from: 'Reed' }];
  const l = { ...life(), days: 1, cause: 'thirst', felt: { a: { key: 'a', felt: 'pain' } }, seen: Object.fromEntries([saw('a'), saw('b'), saw('drinking from the endless water'), saw('how Reed died')]), told: [{ from: 'Reed', text: 'the pool is good' }] };
  const asked = [];
  const m = new Mind({ model: 'ollama/m', askWith: async (_, s, u) => { asked.push(u); return { verdict: u.includes('pain') ? 'bad' : 'good' }; } });
  const out = await m.bequeath(l);
  assert.deepEqual(out.instincts, [...l.instincts, { about: 'a', urge: 'avoid' }, { about: 'b', urge: 'seek', seen: true }]);
  assert.deepEqual(out.tales, l.told);
  assert.equal(asked.length, 6, 'two equal votes settle each of three things');
});

test('a wavering judgement goes to the majority, and no majority changes nothing', async () => {
  const judge = (votes) => new Mind({ model: 'ollama/m', askWith: async () => ({ verdict: votes.shift() }) }).judge({ key: 'x', felt: 'y' });
  assert.equal(await judge(['bad', 'good', 'good']), 'good');
  assert.equal(await judge(['bad', 'good', 'nothing']), 'unsure');
});

test('it may keep what it was told, and only then is it asked to', async () => {
  const w = new World(2, 0, 10, 2), l = life();
  const mind = new Mind({ model: 'm', askWith: async () => ({ will_do: 1, learned: 'pool water is good' }) });
  assert.equal((await mind.decide(w, options, l)).learned, null);
  l.heardFrom = 'Reed';
  assert.deepEqual((await mind.decide(w, options, l)).learned, { from: 'Reed', text: 'pool water is good' });
  l.told = [{ from: 'Reed', text: 'TOLD' }];
  l.seen.k = { key: 'drinking', felt: 'SEEN', from: 'Reed' };
  assert.ok(/TOLD/.test(mind.prompt(w, options, l)) && /SEEN/.test(mind.prompt(w, options, l)));
  assert.ok(!/TOLD|SEEN/.test(new Mind({ model: 'm', memory: 'none' }).prompt(w, options, l)));
});

test('the order of choices is shuffled, so no action owns the first place', async () => {
  const w = new World(2, 0, 10, 2);
  const m = new Mind({ model: 'm', askWith: async () => ({ will_do: 1 }) });
  const firsts = new Set();
  for (let i = 0; i < 12; i++) {
    const all = w.options(), c = await m.decide(w, all, life());
    assert.equal(c.option.label, c.offered[0]);
    assert.deepEqual([...c.offered].sort(), all.map((o) => o.label).sort());
    firsts.add(c.offered[0]);
  }
  assert.ok(firsts.size > 4);
});
