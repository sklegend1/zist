import assert from 'node:assert/strict';
import test from 'node:test';
import { duet, DUETS, schedule } from '../public/poses.js';
import { World } from '../src/world.js';
import { act } from './helpers.js';

test('both sides of every gesture move, with sane numbers, and stand still again at the end', () => {
  for (const [kind, d] of Object.entries(DUETS)) {
    assert.ok(d.hit > 0 && d.hit < d.len && Math.abs(d.share[0] + d.share[1] - 1) < 1e-9, kind);
    const sides = [['from', false], ['to', false], ['from', true], ['to', true]].filter(([s, beast]) => d[beast ? (s === 'from' ? 'beastFrom' : 'beastTo') : s]);
    assert.ok(sides.some(([s]) => s === 'from') && sides.some(([s]) => s === 'to'), `${kind} has two sides`);
    for (const [s, beast] of sides) {
      const at = (t) => duet(kind, s, beast, t);
      for (let t = 0; t <= d.len; t += 0.02) for (const [k, v] of Object.entries(at(t))) if (typeof v === 'number') assert.ok(Number.isFinite(v) && Math.abs(v) < 4, `${kind}.${s}.${k} = ${v}`);
      assert.notDeepEqual(at(d.hit + 0.1), at(0), `${kind}.${s} does something`);
      assert.equal(at(d.hit).near, 1, 'they have met when it lands');
      assert.equal(at(d.len).near, 0);
    }
  }
});

test('a blow and the flinch from it come at the same moment, and so do letting go and taking', () => {
  const { hit } = DUETS.strike;
  assert.equal(duet('strike', 'to', false, hit - 0.01).back, 0);
  assert.ok(duet('strike', 'to', false, hit + 0.02).back > 0.15);
  for (const kind of ['give', 'snatch']) for (let t = 0; t < DUETS[kind].len; t += 0.05) assert.notEqual(duet(kind, 'from', false, t).hold, duet(kind, 'to', false, t).hold, `one item, one holder: ${kind} at ${t}`);
});

test('nobody does two things at once; separate pairs do not wait for each other', () => {
  const b = (being) => ({ being }), { list, wait } = schedule([{ kind: 'hug', from: b(0), to: b(1) }, { kind: 'strike', from: b(2), to: { beast: 7 } }, { kind: 'bite', from: { beast: 7 }, to: b(1) }]);
  assert.deepEqual(list.map((d) => d.start), [0, 0, DUETS.hug.len]);
  assert.equal(wait, DUETS.hug.len + DUETS.bite.len);
  assert.equal(schedule([{ kind: 'bite', from: { beast: 1 }, to: { beast: 2 } }]).wait, 0, 'a hunt far away does not stop the world');
});

test('the world names both sides of what happened, for that tick only', () => {
  const w = new World(2, 0, 10, 2), [a, b] = w.beings;
  Object.assign(b, { x: a.x, z: a.z });
  a.held = [3];
  const seen = [];
  for (const [re, kind] of [[/^hug/, 'hug'], [/^give a /, 'give'], [/^strike the other/, 'strike']]) {
    w.as(a);
    const run = w.act(w.options().find((o) => re.test(o.label)));
    run.next();
    const d = w.duets.at(-1);
    assert.deepEqual([d.kind, d.from, d.to], [kind, { being: 0 }, { being: 1 }]);
    seen.push(d);
    w.advance();
    assert.ok(w.duets.includes(d), 'still there for the picture of this tick');
    w.advance();
    assert.ok(!w.duets.includes(d));
    while (!run.next().done);
  }
  assert.equal(seen[1].item, 3);
});
