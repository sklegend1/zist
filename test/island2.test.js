import assert from 'node:assert/strict';
import test from 'node:test';
import { heat } from '../src/llm.js';
import { Mind } from '../src/mind.js';
import { DAY, World } from '../src/world.js';
import { act } from './helpers.js';

const life = () => ({ name: 'Ash', felt: {}, recent: [], views: {}, seen: {}, told: [], tales: [], words: '', instincts: [] });
const night = (w) => { w.tick = Math.floor(DAY * 0.7); };

test('six sticks make a shelter that keeps out the cold of the night', () => {
  const sleep = (house) => {
    const w = new World(2), me = w.me;
    if (house) { me.sticks = 6; act(w, me, /^build a shelter/); assert.equal(me.sticks, 0); }
    night(w);
    me.warmth = 60;
    act(w, me, house ? /^rest in the shelter/ : /^rest here/);
    return me.warmth;
  };
  assert.ok(sleep(false) < 45);
  assert.ok(sleep(true) >= 60);
});

test('five sticks are not enough, a shelter falls apart in time, and mending delays it', () => {
  const w = new World(2), me = w.me;
  me.sticks = 5;
  assert.ok(!w.options().some((o) => o.type === 'shelter'));
  me.sticks = 8;
  act(w, me, /^build a shelter/);
  const s = w.shelters[0];
  w.tick = s.until - 5;
  const before = s.until;
  act(w, me, /^mend the shelter you built/);
  assert.ok(s.until > before);
  w.tick = s.until;
  w.advance();
  assert.equal(w.shelters.length, 0);
});

test('others can see and use a shelter and know who built it', () => {
  const w = new World(2, 0, 10, 2), [a, b] = w.beings;
  a.sticks = 6;
  act(w, a, /^build a shelter/);
  Object.assign(b, { x: a.x, z: a.z });
  const labels = w.as(b).options().map((o) => o.label);
  assert.ok(labels.includes('rest in the shelter'));
  assert.match(new Mind({ model: 'm' }).prompt(w, w.options(), life()), /- shelter, beside you/);
});

test('a mushroom raises the temperature for half a day, and no prompt gives it away', () => {
  const w = new World(2, 0, 10, 2), [a, b] = w.beings;
  const m = new Mind({ model: 'm' }), see = (c) => { w.as(c); return m.prompt(w, w.options(), life()); };
  Object.assign(b, { x: a.x, z: a.z });
  // On the body it does nothing beyond the time it takes, which costs any creature the same.
  const vitals = (c) => [c.energy, c.water, c.warmth, c.health];
  a.held = [6];
  Object.assign(a, { energy: 50, water: 50, warmth: 50, health: 50 });
  Object.assign(b, { energy: 50, water: 50, warmth: 50, health: 50 });
  act(w, a, / bud you carry$/);
  w.as(b).pass(false);
  assert.deepEqual(vitals(a), vitals(b));
  assert.deepEqual(a.seeds, []);
  assert.ok(!/mushroom|dream|magic|trip/i.test(w.species[6].name));
  assert.equal(w.haze(a), 1);
  // The same moment, with and without the effect, reads exactly the same to both of them.
  const hot = [see(a), see(b)];
  const until = a.trip;
  a.trip = 0;
  assert.deepEqual(hot, [see(a), see(b)]);
  a.trip = until;
  const heard = a.inbox.length;
  w.as(a);
  for (let i = 0; i < 48; i++) { w.advance(); w.pass(false); }
  assert.equal(w.haze(a), 0);
  assert.equal(a.inbox.length, heard, 'its end is not announced either');
});

test('the dose sets only the temperature of the model', async () => {
  assert.equal(heat(0, 0.7), 0.7);
  assert.equal(heat(1, 0.7), 1.5);
  assert.ok(heat(0.3, 0.7) > 0.7 && heat(0.3, 0.7) < 1.5);
  const w = new World(2), got = [];
  const m = new Mind({ model: 'm', askWith: async (model, system, user, o) => { got.push([o.haze, system]); return { will_do: 1 }; } });
  await m.decide(w, w.options(), life());
  w.me.trip = w.tick + 48;
  await m.decide(w, w.options(), life());
  assert.deepEqual(got.map((g) => g[0]), [0, 1]);
  assert.equal(got[0][1], got[1][1]);
});
